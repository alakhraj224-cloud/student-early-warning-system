from datetime import date, timedelta
from .extensions import db
from .models import User, StudentProfile, PerformanceRecord, Exam, SupportRequest, Alert, AlertHistory, Notification
from .routes import maybe_create_or_update_alert, public_id

# Fictional demonstration records based on the team's finalized frontend data.
MENTORS = [
    ("M01", "Dr. Kavitha Rao", "kavitha.rao@college.example", "CSE", "Associate Professor"),
    ("M02", "Prof. Arjun Mehta", "arjun.mehta@college.example", "ECE", "Assistant Professor"),
    ("M03", "Dr. Neha Kulkarni", "neha.kulkarni@college.example", "IT", "Associate Professor"),
    ("M04", "Prof. Suresh Iyer", "suresh.iyer@college.example", "MECH", "Professor"),
]
STUDENTS = [
("24CSE041","Rahul","CSE",3,"A","M01",1,90,62,85,55,78,42),
("24CSE017","Ananya Sharma","CSE",3,"A","M01",0,94,95,88,91,82,88),
("24CSE029","Karthik Reddy","CSE",3,"B","M01",0,84,76,72,64,66,58),
("25CSE008","Meera Nair","CSE",2,"A","M01",0,91,90,79,82,55,61),
("24CSE052","Vikram Singh","CSE",3,"B","M01",1,82,73,68,63,60,54),
("24ECE011","Sneha Patil","ECE",3,"A","M02",0,88,86,74,76,70,72),
("24ECE034","Imran Khan","ECE",3,"B","M02",0,86,74,70,66,64,60),
("25ECE019","Divya Menon","ECE",2,"A","M02",0,92,93,83,80,50,57),
("24ECE046","Rohan Das","ECE",3,"A","M02",2,79,58,61,44,52,30),
("24IT005","Priya Verma","IT",3,"A","M03",0,93,91,86,84,76,80),
("24IT023","Aditya Joshi","IT",3,"A","M03",0,87,83,77,62,73,69),
("25IT014","Fatima Begum","IT",2,"B","M03",0,89,90,75,78,48,56),
("24IT038","Nikhil Gupta","IT",3,"B","M03",0,85,80,69,66,71,45),
("24MEC009","Harsha Vardhan","MECH",3,"A","M04",0,83,85,66,70,58,63),
("24MEC021","Pooja Yadav","MECH",3,"A","M04",0,90,84,73,71,62,60),
("25MEC012","Manoj Pillai","MECH",2,"A","M04",1,81,82,64,47,45,44),
]


def seed_demo():
    if User.query.first():
        return {"seeded": False, "message": "Database already contains users; no data was changed."}
    admin = User(public_id="ADM01", email="admin@college.example", role="admin", full_name="Dr. Lakshmi Narayan", designation="Dean, Student Affairs")
    admin.set_password("AdminDemo123!")
    db.session.add(admin)
    mentor_map = {}
    for pid, name, email, dept, title in MENTORS:
        mentor = User(public_id=pid, email=email, role="mentor", full_name=name, department=dept, designation=title)
        mentor.set_password("MentorDemo123!"); db.session.add(mentor); mentor_map[pid] = mentor
    db.session.flush()

    for sid, name, dept, year, section, mentor_id, backlogs, pa, ca, pm, cm, pp, cp in STUDENTS:
        account = User(public_id=sid, email=f"{sid.lower()}@college.example", role="student", full_name=name, department=dept)
        account.set_password("StudentDemo123!"); db.session.add(account); db.session.flush()
        profile = StudentProfile(user_id=account.id, year=year, section=section, backlogs=backlogs, mentor_id=mentor_map[mentor_id].id)
        db.session.add(profile); db.session.flush()
        db.session.add_all([
            PerformanceRecord(student_id=profile.id, period="previous", attendance=pa, marks=pm, placement=pp),
            PerformanceRecord(student_id=profile.id, period="current", attendance=ca, marks=cm, placement=cp),
        ])

    db.session.flush()
    for student in StudentProfile.query.all():
        maybe_create_or_update_alert(student)

    today = date.today()
    exams = [
        ("CSE","Operating Systems",6,"10:00","Block A, Room 204"),
        ("CSE","Database Systems",9,"10:00","Block A, Room 204"),
        ("CSE","Computer Networks",13,"14:00","Block A, Room 301"),
        ("ECE","Signals and Systems",6,"14:00","Block B, Room 110"),
        ("ECE","Digital Communication",10,"10:00","Block B, Room 110"),
        ("IT","Web Technologies",7,"10:00","Block A, Room 105"),
        ("IT","Software Engineering",11,"14:00","Block A, Room 105"),
        ("MECH","Thermodynamics",8,"10:00","Block C, Room 012"),
        ("MECH","Fluid Mechanics",12,"10:00","Block C, Room 012"),
    ]
    for i, (dept, subject, days, time, venue) in enumerate(exams, 1):
        db.session.add(Exam(public_id=f"EX-{i}", department=dept, subject=subject, date=today+timedelta(days=days), time=time, venue=venue))

    # Seed two example support tickets to make the workflow demonstrable.
    s7 = StudentProfile.query.join(User, StudentProfile.user_id == User.id).filter(User.public_id == "24IT023").first()
    s2 = StudentProfile.query.join(User, StudentProfile.user_id == User.id).filter(User.public_id == "24CSE029").first()
    if s7:
        db.session.add(SupportRequest(public_id="SR-DEMO-1", student_id=s7.id, category="Academic help", message="I am finding Software Engineering difficult and would like extra practice before the exam.", preferred_time="After 4 pm", status="Open"))
    if s2:
        db.session.add(SupportRequest(public_id="SR-DEMO-2", student_id=s2.id, category="Placement guidance", message="Could someone review my resume before the next drive?", preferred_time="Any free period", status="In Progress", reply="Please bring a printed copy to your next mentor meeting."))
    db.session.commit()
    return {"seeded": True, "message": "Fictional demo users, student records, alerts and exam schedule created."}
