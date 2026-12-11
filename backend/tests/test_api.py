from app.extensions import db
from app.models import User, StudentProfile, PerformanceRecord


def add_user(email, public_id, role, name, password="Password123!"):
    user = User(email=email, public_id=public_id, role=role, full_name=name, department="CSE")
    user.set_password(password)
    db.session.add(user)
    db.session.flush()
    return user


def test_login_and_role_protected_students_endpoint(client, app):
    with app.app_context():
        add_user("admin@example.edu", "ADM", "admin", "Admin")
        mentor = add_user("mentor@example.edu", "M01", "mentor", "Mentor")
        student_user = add_user("student@example.edu", "S001", "student", "Student")
        profile = StudentProfile(user_id=student_user.id, year=2, section="A", backlogs=0, mentor_id=mentor.id)
        db.session.add(profile); db.session.flush()
        db.session.add_all([
            PerformanceRecord(student_id=profile.id, period="previous", attendance=90, marks=80, placement=70),
            PerformanceRecord(student_id=profile.id, period="current", attendance=60, marks=55, placement=65),
        ])
        db.session.commit()

    login = client.post("/api/auth/login", json={"email": "admin@example.edu", "password": "Password123!", "role": "admin"})
    assert login.status_code == 200
    token = login.get_json()["access_token"]
    response = client.get("/api/students", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    assert response.get_json()["students"][0]["id"] == "S001"


def test_student_cannot_read_another_student(client, app):
    with app.app_context():
        mentor = add_user("mentor@example.edu", "M01", "mentor", "Mentor")
        student_user = add_user("student@example.edu", "S001", "student", "Student")
        other_user = add_user("other@example.edu", "S002", "student", "Other")
        profile = StudentProfile(user_id=student_user.id, year=2, section="A", backlogs=0, mentor_id=mentor.id)
        other_profile = StudentProfile(user_id=other_user.id, year=2, section="A", backlogs=0, mentor_id=mentor.id)
        db.session.add_all([profile, other_profile]); db.session.flush()
        for p in (profile, other_profile):
            db.session.add_all([
                PerformanceRecord(student_id=p.id, period="previous", attendance=90, marks=80, placement=70),
                PerformanceRecord(student_id=p.id, period="current", attendance=90, marks=80, placement=70),
            ])
        db.session.commit()
    login = client.post("/api/auth/login", json={"email": "student@example.edu", "password": "Password123!", "role": "student"})
    token = login.get_json()["access_token"]
    response = client.get("/api/students/S002", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 404
