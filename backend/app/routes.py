from datetime import datetime, date, timezone
from functools import wraps
from uuid import uuid4
import re

from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token, get_jwt_identity, get_jwt, jwt_required
from sqlalchemy import or_, func, text

from .extensions import db
from .models import (User, StudentProfile, PerformanceRecord, Alert, AlertHistory,
    MentorNote, ContactLog, SupportRequest, Exam, ExamSupport,
    SuggestionCompletion, Notification, AuditLog, RevokedToken, utcnow)

api = Blueprint("api", __name__)
ALERT_STATUSES = {"New", "Under Review", "Contacted", "Follow-up Scheduled", "Resolved"}
REQUEST_STATUSES = {"Open", "In Progress", "Closed"}


def err(message, status=400):
    return jsonify({"error": message}), status


def public_id(prefix):
    return f"{prefix}-{uuid4().hex[:12].upper()}"


def iso(value):
    return value.isoformat() if value else None


def current_user():
    identity = get_jwt_identity()
    return User.query.filter_by(public_id=identity, is_active=True).first() if identity else None


def roles_required(*roles):
    def decorator(fn):
        @wraps(fn)
        @jwt_required()
        def wrapped(*args, **kwargs):
            user = current_user()
            if not user:
                return err("Account is unavailable.", 401)
            if user.role not in roles:
                return err("You do not have permission to perform this action.", 403)
            return fn(*args, **kwargs)
        return wrapped
    return decorator


def accessible_student(user, student_id):
    student = StudentProfile.query.join(User, StudentProfile.user_id == User.id).filter(User.public_id == student_id).first()
    if not student:
        return None
    if user.role == "admin":
        return student
    if user.role == "mentor" and student.mentor_id == user.id:
        return student
    if user.role == "student" and student.user_id == user.id:
        return student
    return None


def student_user(student):
    return student.user


def records_for(student):
    rows = {r.period: r for r in PerformanceRecord.query.filter_by(student_id=student.id).all()}
    return rows.get("previous"), rows.get("current")


def evaluate(previous, current):
    metrics = [
        ("attendance", "Attendance", 75, "medium"),
        ("marks", "Marks", 50, "medium"),
        ("placement", "Placement engagement", 40, "low"),
    ]
    ranks = {"none": 0, "low": 1, "medium": 2, "high": 3}
    checks = []
    for key, label, minimum, below_level in metrics:
        before, after = previous[key], current[key]
        change, drop = after - before, before - after
        below = after < minimum
        severity = "high" if drop >= 20 else "medium" if drop >= 10 else "low" if drop >= 5 else "none"
        if below and ranks[below_level] > ranks[severity]:
            severity = below_level
        reason = ""
        if drop >= 5:
            reason = f"{label} fell {drop:g} points, from {before:g}% to {after:g}%"
            if below:
                reason += f", below the {minimum}% minimum"
        elif below:
            reason = f"{label} is {after:g}%, below the {minimum}% minimum"
        checks.append({"key": key, "label": label, "minimum": minimum, "previous": before,
                       "current": after, "change": change, "drop": drop, "below": below,
                       "severity": severity, "reason": reason})
    signals = sorted([c for c in checks if c["severity"] != "none"], key=lambda c: ranks[c["severity"]], reverse=True)
    mediums = sum(c["severity"] == "medium" for c in signals)
    priority = None if not signals else "high" if mediums >= 2 else signals[0]["severity"]
    return {"priority": priority, "checks": checks, "signals": signals,
            "sudden": any(c["drop"] >= 20 for c in checks)}


def student_payload(student):
    previous_row, current_row = records_for(student)
    if not previous_row or not current_row:
        return None
    previous = {"attendance": previous_row.attendance, "marks": previous_row.marks, "placement": previous_row.placement}
    current = {"attendance": current_row.attendance, "marks": current_row.marks, "placement": current_row.placement}
    evaluation = evaluate(previous, current)
    # The supplied frontend has visual slots for granular trends. The source project
    # only supplies aggregate previous/current measurements, so no fabricated
    # weekday or subject-level observations are returned.
    return {
        "id": student.user.public_id, "name": student.user.full_name,
        "email": student.user.email, "department": student.user.department or "CSE",
        "year": student.year, "section": student.section, "mentorId": student.mentor.public_id,
        "mentorName": student.mentor.full_name, "backlogs": student.backlogs,
        "previous": previous, "current": current, "evaluation": evaluation,
        "attendanceTrend": [{"label": "Previous", "value": previous["attendance"]}, {"label": "Current", "value": current["attendance"]}],
        "weekdayAttendance": [], "subjects": [],
        "classesNeeded": 0 if current["attendance"] >= 75 else None,
        "placementDetail": {"training": [0, 0], "mockTests": [0, 0], "applications": [0, 0]},
    }


def can_access_or_404(user, student_id):
    return accessible_student(user, student_id)


def audit(user, action, entity_type="", entity_id=None):
    db.session.add(AuditLog(actor_id=user.id, action=action, entity_type=entity_type, entity_id=str(entity_id) if entity_id is not None else None))


def notify(user_id, title, text, link="#/overview"):
    if user_id:
        db.session.add(Notification(public_id=public_id("N"), user_id=user_id, title=title, text=text, link=link))


def alert_json(alert):
    student = alert.student
    p = student_payload(student)
    return {
        "id": alert.public_id, "studentId": student.user.public_id,
        "studentName": student.user.full_name, "department": student.user.department,
        "mentorId": student.mentor.public_id, "mentorName": student.mentor.full_name,
        "previous": alert.previous, "current": alert.current, "priority": alert.priority,
        "reasons": alert.reasons, "status": alert.status,
        "createdAt": iso(alert.created_at), "followUpDate": iso(alert.follow_up_date),
        "resolvedAt": iso(alert.resolved_at),
        "history": [{"at": iso(h.created_at), "by": h.actor_label, "status": h.status, "note": h.note} for h in alert.history],
    }


def visible_students(user):
    q = StudentProfile.query.join(User, StudentProfile.user_id == User.id)
    if user.role == "mentor":
        q = q.filter(StudentProfile.mentor_id == user.id)
    elif user.role == "student":
        q = q.filter(StudentProfile.user_id == user.id)
    return q.order_by(User.full_name).all()


def maybe_create_or_update_alert(student, actor_label="System"):
    previous_row, current_row = records_for(student)
    if not previous_row or not current_row:
        return
    previous = {"attendance": previous_row.attendance, "marks": previous_row.marks, "placement": previous_row.placement}
    current = {"attendance": current_row.attendance, "marks": current_row.marks, "placement": current_row.placement}
    result = evaluate(previous, current)
    active = Alert.query.filter_by(student_id=student.id).filter(Alert.status != "Resolved").order_by(Alert.created_at.desc()).first()
    if not result["priority"]:
        if active:
            active.status = "Resolved"
            active.resolved_at = utcnow()
            db.session.add(AlertHistory(alert=active, actor_label=actor_label, status="Resolved", note="Latest records no longer meet warning thresholds."))
        return
    reasons = [s["reason"] for s in result["signals"]]
    if active:
        active.previous, active.current = previous, current
        active.priority, active.reasons = result["priority"], reasons
        db.session.add(AlertHistory(alert=active, actor_label=actor_label, status=active.status, note="Alert refreshed after a student record update."))
    else:
        active = Alert(public_id=public_id("AL"), student_id=student.id, priority=result["priority"],
                       reasons=reasons, previous=previous, current=current, status="New")
        db.session.add(active)
        db.session.flush()
        db.session.add(AlertHistory(alert=active, actor_label=actor_label, status="New", note="Warning generated from the latest student records."))
        notify(student.mentor_id, f"{result['priority'].title()} priority alert: {student.user.full_name}", reasons[0], f"#/alerts/{active.public_id}")
        for admin in User.query.filter_by(role="admin", is_active=True).all():
            notify(admin.id, f"{result['priority'].title()} priority alert: {student.user.full_name}", reasons[0], f"#/alerts/{active.public_id}")


def student_summary(student):
    payload = student_payload(student)
    return payload


def parse_date(value, field="date"):
    try:
        return date.fromisoformat(str(value)) if value else None
    except ValueError:
        raise ValueError(f"{field} must use YYYY-MM-DD format")


def validate_percent(value, field):
    try:
        n = float(value)
    except (TypeError, ValueError):
        raise ValueError(f"{field} must be a number from 0 to 100")
    if not 0 <= n <= 100:
        raise ValueError(f"{field} must be from 0 to 100")
    return n


@api.post("/auth/login")
def login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    role = str(data.get("role", ""))
    user = User.query.filter_by(email=email, is_active=True).first()
    if not user or not user.check_password(password) or (role and user.role != role):
        return err("Invalid email or password.", 401)
    token = create_access_token(identity=user.public_id, additional_claims={"role": user.role})
    return jsonify({"access_token": token, "token_type": "Bearer", "user": user.to_dict()})


@api.get("/auth/me")
@jwt_required()
def me():
    user = current_user()
    return jsonify({"user": user.to_dict()}) if user else err("Account is unavailable.", 401)


@api.post("/auth/logout")
@jwt_required()
def logout():
    claims = get_jwt()
    jti = claims.get("jti")
    if jti and not RevokedToken.query.filter_by(jti=jti).first():
        expiry = datetime.fromtimestamp(claims["exp"], tz=timezone.utc)
        db.session.add(RevokedToken(jti=jti, expires_at=expiry))
        db.session.commit()
    return jsonify({"loggedOut": True})


@api.post("/auth/change-password")
@jwt_required()
def change_password():
    user = current_user()
    if not user:
        return err("Account is unavailable.", 401)
    data = request.get_json(silent=True) or {}
    current_password = str(data.get("currentPassword", ""))
    new_password = str(data.get("newPassword", ""))
    if not user.check_password(current_password):
        return err("Current password is incorrect.", 400)
    if len(new_password) < 10:
        return err("New password must contain at least 10 characters.", 400)
    user.set_password(new_password)
    claims = get_jwt()
    if claims.get("jti") and not RevokedToken.query.filter_by(jti=claims["jti"]).first():
        db.session.add(RevokedToken(jti=claims["jti"], expires_at=datetime.fromtimestamp(claims["exp"], tz=timezone.utc)))
    audit(user, "Changed account password", "user", user.public_id)
    db.session.commit()
    return jsonify({"changed": True, "message": "Password changed. This session has been signed out; other sessions expire with their tokens."})


@api.get("/dashboard")
@roles_required("admin", "mentor")
def dashboard():
    user = current_user(); students = visible_students(user); ids = [s.id for s in students]
    alerts = Alert.query.filter(Alert.student_id.in_(ids), Alert.status != "Resolved").all() if ids else []
    return jsonify({"totalStudents": len(students), "studentsRequiringAttention": len({a.student_id for a in alerts}),
                    "highPriorityAlerts": sum(a.priority == "high" for a in alerts), "alerts": [alert_json(a) for a in alerts]})


@api.get("/students")
@roles_required("admin", "mentor")
def list_students():
    user = current_user(); rows = visible_students(user)
    q = request.args.get("q", "").strip().lower()
    if q:
        rows = [s for s in rows if q in s.user.full_name.lower() or q in s.user.public_id.lower() or q in s.user.email.lower()]
    data = [student_payload(s) for s in rows]
    return jsonify({"students": [x for x in data if x], "count": len([x for x in data if x])})


@api.get("/students/<student_id>")
@jwt_required()
def get_student(student_id):
    user = current_user(); student = can_access_or_404(user, student_id) if user else None
    if not student: return err("Student record not found or access denied.", 404)
    data = student_payload(student)
    if not data: return err("Student performance records are incomplete.", 409)
    return jsonify({"student": data})


@api.post("/students")
@roles_required("admin")
def create_student():
    user = current_user(); data = request.get_json(silent=True) or {}
    sid = str(data.get("id", "")).strip().upper(); name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower(); password = str(data.get("password", ""))
    mentor = User.query.filter_by(public_id=data.get("mentorId"), role="mentor", is_active=True).first()
    if not re.fullmatch(r"[A-Z0-9]{4,16}", sid): return err("Student ID must contain 4–16 letters or numbers.")
    if not name or not email or len(password) < 8: return err("Name, email and a password of at least 8 characters are required.")
    if not mentor: return err("Choose a valid mentor.")
    if User.query.filter(or_(User.email == email, User.public_id == sid)).first(): return err("Email or student ID is already in use.", 409)
    try:
        previous, current = data["previous"], data["current"]
        vals = {f"{period}_{key}": validate_percent(data[period][key], f"{period}.{key}") for period in ("previous", "current") for key in ("attendance", "marks", "placement")}
        year = int(data.get("year", 1)); backlogs = int(data.get("backlogs", 0))
        if year not in range(1, 6) or not 0 <= backlogs <= 50: raise ValueError("Year or backlog count is out of range.")
    except (KeyError, TypeError, ValueError) as exc: return err(str(exc))
    account = User(public_id=sid, email=email, role="student", full_name=name, department=str(data.get("department", "CSE")).upper())
    account.set_password(password)
    db.session.add(account); db.session.flush()
    profile = StudentProfile(user_id=account.id, year=year, section=str(data.get("section", "A")), backlogs=backlogs, mentor_id=mentor.id)
    db.session.add(profile); db.session.flush()
    for period in ("previous", "current"):
        db.session.add(PerformanceRecord(student_id=profile.id, period=period, attendance=vals[f"{period}_attendance"], marks=vals[f"{period}_marks"], placement=vals[f"{period}_placement"]))
    maybe_create_or_update_alert(profile); audit(user, "Created student profile", "student", sid); db.session.commit()
    return jsonify({"student": student_payload(profile)}), 201


@api.put("/students/<student_id>")
@roles_required("admin")
def update_student(student_id):
    user = current_user(); student = StudentProfile.query.join(User, StudentProfile.user_id == User.id).filter(User.public_id == student_id).first()
    if not student: return err("Student not found.", 404)
    data = request.get_json(silent=True) or {}
    mentor = User.query.filter_by(public_id=data.get("mentorId"), role="mentor", is_active=True).first()
    if not mentor: return err("Choose a valid mentor.")
    try:
        values = {f"{period}_{key}": validate_percent(data[period][key], f"{period}.{key}") for period in ("previous", "current") for key in ("attendance", "marks", "placement")}
        year = int(data.get("year", student.year)); backlogs = int(data.get("backlogs", student.backlogs))
        if year not in range(1, 6) or not 0 <= backlogs <= 50: raise ValueError("Year or backlog count is out of range.")
    except (KeyError, TypeError, ValueError) as exc: return err(str(exc))
    student.user.full_name = str(data.get("name", student.user.full_name)).strip()[:120]
    student.user.department = str(data.get("department", student.user.department)).upper()
    student.year, student.section, student.backlogs, student.mentor_id = year, str(data.get("section", student.section)), backlogs, mentor.id
    for period in ("previous", "current"):
        row = PerformanceRecord.query.filter_by(student_id=student.id, period=period).first()
        row.attendance, row.marks, row.placement = values[f"{period}_attendance"], values[f"{period}_marks"], values[f"{period}_placement"]
    maybe_create_or_update_alert(student, user.full_name); audit(user, "Updated student profile and performance", "student", student_id); db.session.commit()
    return jsonify({"student": student_payload(student)})


@api.delete("/students/<student_id>")
@roles_required("admin")
def delete_student(student_id):
    user = current_user(); student = StudentProfile.query.join(User, StudentProfile.user_id == User.id).filter(User.public_id == student_id).first()
    if not student: return err("Student not found.", 404)
    audit(user, "Deleted student profile", "student", student_id)
    db.session.delete(student.user); db.session.commit()
    return jsonify({"deleted": True})


@api.get("/mentors")
@roles_required("admin")
def list_mentors():
    mentors = User.query.filter_by(role="mentor", is_active=True).order_by(User.full_name).all()
    out = []
    for m in mentors:
        count = StudentProfile.query.filter_by(mentor_id=m.id).count()
        open_alerts = Alert.query.join(StudentProfile).filter(StudentProfile.mentor_id == m.id, Alert.status != "Resolved").count()
        resolved = Alert.query.join(StudentProfile).filter(StudentProfile.mentor_id == m.id, Alert.status == "Resolved").count()
        out.append({**m.to_dict(), "studentCount": count, "openAlerts": open_alerts, "resolved": resolved})
    return jsonify({"mentors": out})


@api.post("/mentors")
@roles_required("admin")
def create_mentor():
    user = current_user(); data = request.get_json(silent=True) or {}
    name, email, password = str(data.get("name", "")).strip(), str(data.get("email", "")).strip().lower(), str(data.get("password", ""))
    if not name or not email or len(password) < 8: return err("Name, email and a password of at least 8 characters are required.")
    if User.query.filter_by(email=email).first(): return err("Email is already registered.", 409)
    mentor = User(public_id=public_id("M"), email=email, role="mentor", full_name=name, department=str(data.get("department", "CSE")).upper(), designation=str(data.get("designation", "Assistant Professor")))
    mentor.set_password(password); db.session.add(mentor); audit(user, "Created mentor account", "user", mentor.public_id); db.session.commit()
    return jsonify({"mentor": mentor.to_dict()}), 201


@api.patch("/students/<student_id>/mentor")
@roles_required("admin")
def assign_mentor(student_id):
    user = current_user(); student = StudentProfile.query.join(User, StudentProfile.user_id == User.id).filter(User.public_id == student_id).first()
    data = request.get_json(silent=True) or {}; mentor = User.query.filter_by(public_id=data.get("mentorId"), role="mentor", is_active=True).first()
    if not student or not mentor: return err("Student or mentor not found.", 404)
    student.mentor_id = mentor.id
    notify(student.user_id, "Mentor changed", f"{mentor.full_name} is now your mentor.", "#/profile")
    notify(mentor.id, "New student assigned", f"{student.user.full_name} ({student.user.public_id}) is now assigned to you.", f"#/students/{student.user.public_id}")
    audit(user, "Changed student mentor", "student", student_id); db.session.commit()
    return jsonify({"studentId": student.user.public_id, "mentorId": mentor.public_id, "mentorName": mentor.full_name})


@api.get("/alerts")
@roles_required("admin", "mentor")
def list_alerts():
    user = current_user(); ids = [s.id for s in visible_students(user)]
    rows = Alert.query.filter(Alert.student_id.in_(ids)).order_by(Alert.created_at.desc()).all() if ids else []
    return jsonify({"alerts": [alert_json(a) for a in rows]})


@api.get("/alerts/<alert_id>")
@roles_required("admin", "mentor")
def get_alert(alert_id):
    user = current_user(); alert = Alert.query.filter_by(public_id=alert_id).first()
    if not alert or not accessible_student(user, alert.student.user.public_id): return err("Alert not found or access denied.", 404)
    return jsonify({"alert": alert_json(alert)})


@api.patch("/alerts/<alert_id>")
@roles_required("admin", "mentor")
def update_alert(alert_id):
    user = current_user(); alert = Alert.query.filter_by(public_id=alert_id).first()
    if not alert or not accessible_student(user, alert.student.user.public_id): return err("Alert not found or access denied.", 404)
    data = request.get_json(silent=True) or {}; status = data.get("status")
    if status not in ALERT_STATUSES: return err("Invalid alert status.")
    follow = None
    try:
        if status == "Follow-up Scheduled":
            follow = parse_date(data.get("followUpDate"), "followUpDate")
            if not follow: return err("Choose a follow-up date.")
    except ValueError as exc: return err(str(exc))
    alert.status = status; alert.follow_up_date = follow
    alert.resolved_at = utcnow() if status == "Resolved" else None
    note = str(data.get("note", ""))[:2000]
    db.session.add(AlertHistory(alert=alert, actor_id=user.id, actor_label=user.full_name, status=status, note=note))
    audit(user, "Updated early-warning alert", "alert", alert_id); db.session.commit()
    return jsonify({"alert": alert_json(alert)})


@api.get("/notes")
@roles_required("mentor")
def list_notes():
    user = current_user(); q = MentorNote.query.filter_by(mentor_id=user.id)
    sid = request.args.get("studentId")
    if sid:
        student = accessible_student(user, sid)
        if not student: return err("Student not found or access denied.", 404)
        q = q.filter_by(student_id=student.id)
    rows = q.order_by(MentorNote.created_at.desc()).all()
    return jsonify({"notes": [{"id": n.public_id, "mentorId": user.public_id, "studentId": n.student.user.public_id, "studentName": n.student.user.full_name, "department": n.student.user.department, "mentorName": user.full_name, "text": n.text, "createdAt": iso(n.created_at)} for n in rows]})


@api.post("/notes")
@roles_required("mentor")
def create_note():
    user = current_user(); data = request.get_json(silent=True) or {}; student = accessible_student(user, data.get("studentId", ""))
    text = str(data.get("text", "")).strip()
    if not student: return err("Student not found or access denied.", 404)
    if not text: return err("Write a note before saving.")
    note = MentorNote(public_id=public_id("NT"), student_id=student.id, mentor_id=user.id, text=text[:5000])
    db.session.add(note); audit(user, "Added private mentor note", "student", data["studentId"]); db.session.commit()
    return jsonify({"note": {"id": note.public_id, "studentId": data["studentId"], "text": note.text, "createdAt": iso(note.created_at)}}), 201


@api.delete("/notes/<note_id>")
@roles_required("mentor")
def delete_note(note_id):
    user = current_user(); note = MentorNote.query.filter_by(public_id=note_id, mentor_id=user.id).first()
    if not note: return err("Note not found.", 404)
    db.session.delete(note); db.session.commit(); return jsonify({"deleted": True})


@api.get("/contacts")
@roles_required("admin", "mentor")
def list_contacts():
    user = current_user(); q = ContactLog.query.join(StudentProfile)
    if user.role == "mentor": q = q.filter(StudentProfile.mentor_id == user.id)
    sid = request.args.get("studentId")
    if sid: q = q.join(User, StudentProfile.user_id == User.id).filter(User.public_id == sid)
    rows = q.order_by(ContactLog.created_at.desc()).all()
    return jsonify({"contacts": [{"id": c.public_id, "studentId": c.student.user.public_id, "studentName": c.student.user.full_name, "department": c.student.user.department, "mentorId": c.mentor.public_id, "mentorName": c.mentor.full_name, "method": c.method, "subject": c.subject, "message": c.message, "createdAt": iso(c.created_at)} for c in rows]})


@api.post("/contacts")
@roles_required("mentor")
def create_contact():
    user = current_user(); data = request.get_json(silent=True) or {}; student = accessible_student(user, data.get("studentId", ""))
    subject, message = str(data.get("subject", "")).strip(), str(data.get("message", "")).strip()
    if not student: return err("Student not found or access denied.", 404)
    if not subject or not message: return err("Subject and message are required.")
    contact = ContactLog(public_id=public_id("CT"), student_id=student.id, mentor_id=user.id,
                         method=str(data.get("method", "Portal message")), subject=subject[:180], message=message[:5000])
    db.session.add(contact)
    if contact.method != "Phone call": notify(student.user_id, f"Message from {user.full_name}", f"{subject}: {message}", "#/support")
    if data.get("updateAlert"):
        alert = Alert.query.filter_by(student_id=student.id).filter(Alert.status.in_(["New", "Under Review"])).first()
        if alert:
            alert.status = "Contacted"; db.session.add(AlertHistory(alert=alert, actor_id=user.id, actor_label=user.full_name, status="Contacted", note=f"{contact.method}: {subject}"))
    db.session.commit(); return jsonify({"contactId": contact.public_id}), 201


@api.get("/support-requests")
@jwt_required()
def list_support_requests():
    user = current_user()
    if not user:
        return err("Account is unavailable.", 401)
    q = SupportRequest.query.join(StudentProfile)
    if user.role == "student": q = q.filter(StudentProfile.user_id == user.id)
    elif user.role == "mentor": q = q.filter(StudentProfile.mentor_id == user.id)
    rows = q.order_by(SupportRequest.created_at.desc()).all()
    return jsonify({"requests": [{"id": r.public_id, "studentId": r.student.user.public_id, "studentName": r.student.user.full_name, "department": r.student.user.department, "mentorId": r.student.mentor.public_id, "mentorName": r.student.mentor.full_name, "category": r.category, "message": r.message, "preferredTime": r.preferred_time, "status": r.status, "reply": r.reply, "createdAt": iso(r.created_at)} for r in rows]})


@api.post("/support-requests")
@roles_required("student")
def create_support_request():
    user = current_user(); student = StudentProfile.query.filter_by(user_id=user.id).first(); data = request.get_json(silent=True) or {}
    message = str(data.get("message", "")).strip(); category = str(data.get("category", "General help"))
    if not student: return err("Student profile not found.", 404)
    if not message: return err("Describe the help you need.")
    row = SupportRequest(public_id=public_id("SR"), student_id=student.id, category=category[:80], message=message[:5000], preferred_time=str(data.get("preferredTime", ""))[:80])
    db.session.add(row); db.session.flush()
    msg = f"{user.full_name} asked for help: {category}."
    notify(student.mentor_id, "New support request", msg, "#/support")
    for admin in User.query.filter_by(role="admin", is_active=True).all(): notify(admin.id, "New support request", msg, "#/support")
    db.session.commit(); return jsonify({"requestId": row.public_id}), 201


@api.patch("/support-requests/<request_id>")
@roles_required("admin", "mentor")
def respond_support_request(request_id):
    user = current_user(); row = SupportRequest.query.filter_by(public_id=request_id).first()
    if not row or not accessible_student(user, row.student.user.public_id): return err("Support request not found or access denied.", 404)
    data = request.get_json(silent=True) or {}; status = data.get("status", row.status)
    if status not in REQUEST_STATUSES: return err("Invalid support-request status.")
    row.status = status; row.reply = str(data.get("reply", row.reply)).strip()[:5000]
    notify(row.student.user_id, f"Support request: {status}", row.reply or f"Updated by {user.full_name}.", "#/support")
    db.session.commit(); return jsonify({"updated": True})



@api.get("/exams")
@jwt_required()
def list_exams():
    user = current_user()
    if not user:
        return err("Account is unavailable.", 401)

    depts = {s.user.department for s in visible_students(user)}
    rows = Exam.query.filter(Exam.department.in_(depts)).order_by(Exam.date).all() if depts else []

    return jsonify({
        "exams": [
            {
                "id": x.public_id,
                "department": x.department,
                "subject": x.subject,
                "date": iso(x.date),
                "time": x.time,
                "venue": x.venue
            }
            for x in rows
        ]
    })


@api.get("/exam-support")
@jwt_required()
def list_exam_support():
    user = current_user()
    if not user:
        return err("Account is unavailable.", 401)

    q = ExamSupport.query.join(StudentProfile)

    if user.role == "student":
        q = q.filter(StudentProfile.user_id == user.id)
    elif user.role == "mentor":
        q = q.filter(StudentProfile.mentor_id == user.id)

    rows = q.order_by(ExamSupport.date).all()

    return jsonify({
        "support": [
            {
                "id": x.public_id,
                "studentId": x.student.user.public_id,
                "studentName": x.student.user.full_name,
                "department": x.student.user.department,
                "mentorName": x.student.mentor.full_name,
                "subject": x.subject,
                "type": x.support_type,
                "date": iso(x.date),
                "status": x.status
            }
            for x in rows
        ]
    })
    


@api.post("/exam-support")
@roles_required("admin", "mentor")
def create_exam_support():
    user = current_user(); data = request.get_json(silent=True) or {}; student = accessible_student(user, data.get("studentId", ""))
    if not student: return err("Student not found or access denied.", 404)
    try: when = parse_date(data.get("date"))
    except ValueError as exc: return err(str(exc))
    if not when: return err("Choose a date.")
    row = ExamSupport(public_id=public_id("ES"), student_id=student.id, subject=str(data.get("subject", ""))[:120], support_type=str(data.get("type", "Remedial class"))[:80], date=when)
    db.session.add(row); notify(student.user_id, f"{row.support_type} arranged", f"{row.subject} on {row.date.isoformat()}.", "#/exams"); db.session.commit()
    return jsonify({"id": row.public_id}), 201


@api.patch("/exam-support/<support_id>/complete")
@roles_required("admin", "mentor")
def complete_exam_support(support_id):
    user = current_user(); row = ExamSupport.query.filter_by(public_id=support_id).first()
    if not row or not accessible_student(user, row.student.user.public_id): return err("Support session not found or access denied.", 404)
    row.status = "Completed"; db.session.commit(); return jsonify({"completed": True})


@api.get("/suggestions/completed")
@roles_required("student")
def completed_suggestions():
    user = current_user(); rows = SuggestionCompletion.query.filter_by(student_user_id=user.id).all()
    return jsonify({"completed": [r.suggestion_key for r in rows]})


@api.post("/suggestions/completed")
@roles_required("student")
def toggle_suggestion():
    user = current_user(); key = str((request.get_json(silent=True) or {}).get("key", "")).strip()
    if not key: return err("Suggestion key is required.")
    row = SuggestionCompletion.query.filter_by(student_user_id=user.id, suggestion_key=key).first()
    if row: db.session.delete(row); completed = False
    else: db.session.add(SuggestionCompletion(student_user_id=user.id, suggestion_key=key)); completed = True
    db.session.commit(); return jsonify({"completed": completed})



@api.get("/notifications")
@jwt_required()
def list_notifications():
    user = current_user()
    if not user:
        return err("Account is unavailable.", 401)

    rows = Notification.query.filter_by(user_id=user.id).order_by(Notification.created_at.desc()).all()

    return jsonify({
        "notifications": [
            {
                "id": n.public_id,
                "userId": user.public_id,
                "title": n.title,
                "text": n.text,
                "link": n.link,
                "read": n.is_read,
                "createdAt": iso(n.created_at)
            }
            for n in rows
        ]
    })



@api.patch("/notifications/<notification_id>/read")
@jwt_required()
def mark_notification_read(notification_id):
    user = current_user()
    if not user:
        return err("Account is unavailable.", 401)

    row = Notification.query.filter_by(
        public_id=notification_id,
        user_id=user.id
    ).first()

    if not row:
        return err("Notification not found.", 404)

    row.is_read = True
    db.session.commit()
    return jsonify({"read": True})

@api.post("/notifications/read-all")
@jwt_required()
def mark_all_notifications_read():
    user = current_user()
    if not user:
        return err("Account is unavailable.", 401)

    Notification.query.filter_by(
        user_id=user.id,
        is_read=False
    ).update({"is_read": True})

    db.session.commit()
    return jsonify({"readAll": True})

@api.get("/stats/overview")
@roles_required("admin", "mentor")
def stats_overview():
    user = current_user(); students = visible_students(user); ids = [s.id for s in students]
    alerts = Alert.query.filter(Alert.student_id.in_(ids)).all() if ids else []
    active = [a for a in alerts if a.status != "Resolved"]
    return jsonify({"total": len(students), "attention": len({a.student_id for a in active}),
                    "high": sum(a.priority == "high" for a in active),
                    "resolved": sum(a.status == "Resolved" for a in alerts)})


@api.post("/alerts/run")
@roles_required("admin", "mentor")
def run_alert_detection():
    user = current_user(); rows = visible_students(user)
    for student in rows: maybe_create_or_update_alert(student, "System")
    db.session.commit(); return jsonify({"processed": len(rows)})


@api.get("/health")
def health():
    try:
        db.session.execute(text("SELECT 1"))
        return jsonify({"status": "ok", "database": "connected", "service": "student-ews-api"})
    except Exception:
        db.session.rollback()
        return jsonify({"status": "degraded", "database": "unavailable"}), 503
