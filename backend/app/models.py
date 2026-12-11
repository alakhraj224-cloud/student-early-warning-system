from datetime import datetime, timezone
from werkzeug.security import generate_password_hash, check_password_hash
from .extensions import db


def utcnow():
    return datetime.now(timezone.utc)


class User(db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    public_id = db.Column(db.String(32), unique=True, nullable=False, index=True)
    email = db.Column(db.String(180), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(16), nullable=False, index=True)
    full_name = db.Column(db.String(120), nullable=False)
    department = db.Column(db.String(32))
    designation = db.Column(db.String(120))
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    def set_password(self, raw):
        self.password_hash = generate_password_hash(raw)

    def check_password(self, raw):
        return check_password_hash(self.password_hash, raw)

    def to_dict(self):
        return {"id": self.public_id, "email": self.email, "role": self.role,
                "name": self.full_name, "department": self.department or "",
                "designation": self.designation or ""}


class StudentProfile(db.Model):
    __tablename__ = "student_profiles"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    year = db.Column(db.Integer, nullable=False)
    section = db.Column(db.String(8), nullable=False)
    backlogs = db.Column(db.Integer, nullable=False, default=0)
    mentor_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    phone = db.Column(db.String(32))
    user = db.relationship("User", foreign_keys=[user_id], backref=db.backref("student_profile", uselist=False, cascade="all, delete-orphan"))
    mentor = db.relationship("User", foreign_keys=[mentor_id])


class PerformanceRecord(db.Model):
    __tablename__ = "performance_records"
    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    period = db.Column(db.String(32), nullable=False)  # previous/current
    attendance = db.Column(db.Float, nullable=False)
    marks = db.Column(db.Float, nullable=False)
    placement = db.Column(db.Float, nullable=False)
    recorded_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    __table_args__ = (db.UniqueConstraint("student_id", "period", name="uq_student_performance_period"),)
    student = db.relationship("StudentProfile", backref=db.backref("performance", cascade="all, delete-orphan", lazy="selectin"))


class Alert(db.Model):
    __tablename__ = "alerts"
    id = db.Column(db.Integer, primary_key=True)
    public_id = db.Column(db.String(32), unique=True, nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    priority = db.Column(db.String(12), nullable=False)
    reasons = db.Column(db.JSON, nullable=False, default=list)
    previous = db.Column(db.JSON, nullable=False)
    current = db.Column(db.JSON, nullable=False)
    status = db.Column(db.String(32), nullable=False, default="New", index=True)
    follow_up_date = db.Column(db.Date)
    resolved_at = db.Column(db.DateTime(timezone=True))
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    student = db.relationship("StudentProfile", backref=db.backref("alerts", cascade="all, delete-orphan"))


class AlertHistory(db.Model):
    __tablename__ = "alert_history"
    id = db.Column(db.Integer, primary_key=True)
    alert_id = db.Column(db.Integer, db.ForeignKey("alerts.id", ondelete="CASCADE"), nullable=False, index=True)
    actor_id = db.Column(db.Integer, db.ForeignKey("users.id"))
    actor_label = db.Column(db.String(120), nullable=False)
    status = db.Column(db.String(32), nullable=False)
    note = db.Column(db.Text, nullable=False, default="")
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    alert = db.relationship("Alert", backref=db.backref("history", cascade="all, delete-orphan", order_by="AlertHistory.created_at"))
    actor = db.relationship("User")


class MentorNote(db.Model):
    __tablename__ = "mentor_notes"
    id = db.Column(db.Integer, primary_key=True)
    public_id = db.Column(db.String(40), unique=True, nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    mentor_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    text = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    student = db.relationship("StudentProfile", backref=db.backref("mentor_notes", cascade="all, delete-orphan"))
    mentor = db.relationship("User")


class ContactLog(db.Model):
    __tablename__ = "contact_logs"
    id = db.Column(db.Integer, primary_key=True)
    public_id = db.Column(db.String(40), unique=True, nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    mentor_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    method = db.Column(db.String(40), nullable=False)
    subject = db.Column(db.String(180), nullable=False)
    message = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    student = db.relationship("StudentProfile", backref=db.backref("contact_logs", cascade="all, delete-orphan"))
    mentor = db.relationship("User")


class SupportRequest(db.Model):
    __tablename__ = "support_requests"
    id = db.Column(db.Integer, primary_key=True)
    public_id = db.Column(db.String(40), unique=True, nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    category = db.Column(db.String(80), nullable=False)
    message = db.Column(db.Text, nullable=False)
    preferred_time = db.Column(db.String(80), nullable=False, default="")
    status = db.Column(db.String(24), nullable=False, default="Open", index=True)
    reply = db.Column(db.Text, nullable=False, default="")
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)
    student = db.relationship("StudentProfile", backref=db.backref("support_requests", cascade="all, delete-orphan"))


class Exam(db.Model):
    __tablename__ = "exams"
    id = db.Column(db.Integer, primary_key=True)
    public_id = db.Column(db.String(32), unique=True, nullable=False)
    department = db.Column(db.String(32), nullable=False, index=True)
    subject = db.Column(db.String(120), nullable=False)
    date = db.Column(db.Date, nullable=False)
    time = db.Column(db.String(16), nullable=False)
    venue = db.Column(db.String(120), nullable=False)


class ExamSupport(db.Model):
    __tablename__ = "exam_support"
    id = db.Column(db.Integer, primary_key=True)
    public_id = db.Column(db.String(40), unique=True, nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    subject = db.Column(db.String(120), nullable=False)
    support_type = db.Column(db.String(80), nullable=False)
    date = db.Column(db.Date, nullable=False)
    status = db.Column(db.String(24), nullable=False, default="Planned")
    student = db.relationship("StudentProfile", backref=db.backref("exam_support_records", cascade="all, delete-orphan"))


class SuggestionCompletion(db.Model):
    __tablename__ = "suggestion_completions"
    id = db.Column(db.Integer, primary_key=True)
    student_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    suggestion_key = db.Column(db.String(120), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    __table_args__ = (db.UniqueConstraint("student_user_id", "suggestion_key", name="uq_student_suggestion"),)


class Notification(db.Model):
    __tablename__ = "notifications"
    id = db.Column(db.Integer, primary_key=True)
    public_id = db.Column(db.String(40), unique=True, nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = db.Column(db.String(180), nullable=False)
    text = db.Column(db.Text, nullable=False)
    link = db.Column(db.String(240), nullable=False, default="#/overview")
    is_read = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    user = db.relationship("User", backref=db.backref("notifications", cascade="all, delete-orphan"))


class AuditLog(db.Model):
    __tablename__ = "audit_logs"
    id = db.Column(db.Integer, primary_key=True)
    actor_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    action = db.Column(db.String(240), nullable=False)
    entity_type = db.Column(db.String(60), nullable=False)
    entity_id = db.Column(db.String(60))
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)


class RevokedToken(db.Model):
    __tablename__ = "revoked_tokens"
    id = db.Column(db.Integer, primary_key=True)
    jti = db.Column(db.String(64), unique=True, nullable=False, index=True)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    revoked_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
