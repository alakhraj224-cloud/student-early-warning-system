# Student Early Warning & Mentorship System â€” Flask backend

A clean Flask REST API designed for the team's finalized `student-early-warning-frontend` application. The backend is the source of truth for accounts, student records, alerts, mentor activity, support requests, exams, suggestions and notifications.

## What is included

- Flask application factory and modular SQLAlchemy models.
- SQLite for local development; MySQL via PyMySQL for deployment.
- JWT email/password authentication with hashed passwords and expiry.
- Server-side role and record-level authorization (admin, mentor, student).
- Persistent previous/current attendance, internal marks and placement engagement.
- Server-side early-warning rules aligned with the supplied frontend `rules.js` thresholds.
- Alert lifecycle and append-only alert history.
- Mentor notes, contact logs, student support requests and replies.
- Exams, planned exam support, student improvement-suggestion completion and notifications.
- Audit log entries for important administrative/mentor actions.
- Demo seed command that refuses to overwrite a non-empty database.
- API tests for warning rules, authentication and student record access.

## Requirements

- Python 3.10 or newer (Python 3.11/3.12 recommended).
- MySQL 8+ if using MySQL; SQLite is included with Python for local testing.

## Local setup (Windows PowerShell)

From the `backend` directory:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

Open `.env` and replace both secret values with long, independently generated random strings. For example, generate values with:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Run the command twice and use different values for `SECRET_KEY` and `JWT_SECRET_KEY`.

Create tables and fictional demo records:

```powershell
flask --app run.py init-db
flask --app run.py seed-demo
```

Start the API:

```powershell
python run.py
```

The API listens at `http://127.0.0.1:5000`. Check `http://127.0.0.1:5000/health` and `http://127.0.0.1:5000/api/health`.

## Demo login accounts

All demo accounts are fictional. Use the role, email and password below. Change demo passwords before any shared or deployed use.

| Role | Email | Demo password |
|---|---|---|
| Administrator | `admin@college.example` | `AdminDemo123!` |
| Mentor | `kavitha.rao@college.example` | `MentorDemo123!` |
| Mentor | `arjun.mehta@college.example` | `MentorDemo123!` |
| Mentor | `neha.kulkarni@college.example` | `MentorDemo123!` |
| Mentor | `suresh.iyer@college.example` | `MentorDemo123!` |
| Student Rahul | `24cse041@college.example` | `StudentDemo123!` |

Every other seeded student uses their lowercase student ID plus `@college.example` and the same student demo password. Example: `24cse017@college.example`.

The seed command is intentionally non-destructive: if any user already exists, it skips seeding. To reset a local demo database, stop Flask and remove the SQLite database file in the instance directory, then run `init-db` and `seed-demo` again. Never delete a production database to reset a demo.

## Connect the finalized frontend

1. Use the companion integrated frontend ZIP supplied with this backend, or copy its updated `js/services/api.js`, `js/pages/login.js`, `js/services/store.js`, and listed UI compatibility files into the team's frontend.
2. The API adapter defaults to `http://127.0.0.1:5000/api`. Change `window.SEWS_API_BASE` in the adapter if the API is hosted elsewhere.
3. Run the frontend with VS Code Live Server (usually port 5500), or `python -m http.server 8000` from the frontend folder.
4. If using a different host/port, add that exact origin to `CORS_ORIGINS` in `.env`, then restart Flask.
5. Sign in with email/password. The selected role must match the account's role.

The frontend design is preserved, but the sign-in form now requests an email and password. New student and mentor forms also request institutional email and an initial password.

## MySQL configuration

Create a database and a dedicated database user in MySQL. Then set `DATABASE_URL` in `.env`:

```text
DATABASE_URL=mysql+pymysql://ews_user:YOUR_URL_ENCODED_PASSWORD@127.0.0.1:3306/student_ews?charset=utf8mb4
```

URL-encode special characters in the password. Keep the database user limited to this database; do not use the MySQL root account for the application. Then run `init-db` and `seed-demo` against that database.

For schema evolution after deployment, use Flask-Migrate rather than repeatedly running `init-db`:

```powershell
flask --app run.py db init
flask --app run.py db migrate -m "describe schema change"
flask --app run.py db upgrade
```

Commit the generated migration files to version control. `init-db` is intended for a fresh local database only.

## API overview

All routes below are prefixed with `/api`. Except for login/account discovery and health checks, endpoints require `Authorization: Bearer <JWT>`.

| Area | Routes |
|---|---|
| Authentication | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password` |
| Students | `GET/POST /students`, `GET/PUT/DELETE /students/<student_id>`, `PATCH /students/<student_id>/mentor` |
| Mentors | `GET/POST /mentors` (admin only) |
| Dashboard | `GET /dashboard`, `GET /stats/overview` |
| Alerts | `GET /alerts`, `GET/PATCH /alerts/<alert_id>`, `POST /alerts/run` |
| Mentor notes | `GET/POST /notes`, `DELETE /notes/<note_id>` |
| Contact history | `GET/POST /contacts` |
| Support | `GET/POST /support-requests`, `PATCH /support-requests/<request_id>` |
| Exams | `GET /exams`, `GET/POST /exam-support`, `PATCH /exam-support/<id>/complete` |
| Suggestions | `GET/POST /suggestions/completed` |
| Notifications | `GET /notifications`, `PATCH /notifications/<id>/read`, `POST /notifications/read-all` |
| Health | `GET /health`, `GET /api/health` |

## Early-warning rules

The server uses the same fixed thresholds described in the frontend README:

- A fall of 20 or more percentage points is high, 10 is medium and 5 is low.
- Attendance below 75% or internal marks below 50% is at least medium.
- Placement engagement below 40% is at least low.
- Two medium signals raise the overall priority to high.

This is a deterministic rules engine, not a trained machine-learning model. It should be described as a rule-based early-warning system in project documentation and demonstrations.

## Data limitations that are intentionally visible

The supplied frontend seed data contains only previous/current aggregate percentages for attendance, marks and placement. It does not contain real daily attendance, subject-wise marks, monthly time series, training attendance counts, mock-test counts or application counts. This backend does not invent those measurements. The UI displays those breakdowns as unavailable until the project adds corresponding source records and forms/endpoints.

The frontend's "classes needed" estimate is also not shown as a fabricated number because the total classes held is not currently stored. The backend stores the aggregate percentage and flags below-minimum attendance.

## Security and production checklist

- Use HTTPS and a production WSGI server (for example Gunicorn behind a reverse proxy); do not use Flask's development server in production.
- Set strong unique secrets and restrict `CORS_ORIGINS` to the actual frontend origin(s).
- Change all demo passwords; disable or remove demo accounts before deployment.
- Keep `.env` out of source control and backups shared with the team.
- Back up MySQL and test restoration.
- Add institutional password-reset/onboarding and rate-limiting before public deployment.
- Configure a real email/SMS provider if notifications must leave the application; current notifications are in-app only.
- Review privacy, retention, consent and access policies before storing real student data.

## Tests

```powershell
pytest -q
```

Run tests from the backend directory after installing `requirements.txt`.

