# Student Early Warning & Mentorship System

A web-based student early warning and mentorship system that helps administrators and mentors identify students who may need academic support and allows students to request assistance.

## Project Features

- Role-based login for administrators, mentors and students.
- Student academic performance monitoring.
- Rule-based early-warning alerts.
- Mentor assignment and private notes.
- Student support requests and mentor responses.
- Exam schedules and exam support.
- In-app notifications.
- Server-side authentication and authorization.
- SQLite database for local demonstration.

## Technology Stack

### Frontend
- HTML5
- CSS3
- JavaScript

### Backend
- Python
- Flask
- Flask-SQLAlchemy
- Flask-JWT-Extended
- Flask-CORS

### Database
- SQLite for local development and evaluation.
- MySQL support through backend configuration.

## Repository Structure

```text
Student-Early-Warning-System/
├── backend/
│   ├── app/
│   ├── tests/
│   ├── requirements.txt
│   ├── run.py
│   ├── wsgi.py
│   └── .env.example
├── frontend/
│   └── student-early-warning/
├── .gitignore
├── README.md
├── setup.bat
└── start.bat

## Requirements

- Windows 10 or Windows 11.
- Python 3.10 or newer.
- Python Launcher (`py`) available in PATH.

## Installation

1. Download or clone this repository.
2. Open the project folder.
3. Double-click `setup.bat`.
4. Wait for installation and database initialization to complete.

The setup script automatically:

- Creates the backend Python virtual environment.
- Installs the required Python packages.
- Generates a local `.env` file with unique secret keys.
- Initializes the SQLite database.
- Creates fictional demonstration accounts and records.

## Starting the Application

1. Double-click `start.bat`.
2. Keep both terminal windows open.
3. Open the frontend in your browser:

   http://127.0.0.1:8000

Backend address: http://127.0.0.1:5000

Backend health check: http://127.0.0.1:5000/health

To stop the application, close the two terminal windows or press `Ctrl+C` in each.

## Demo Login Accounts

These are fictional demonstration accounts.

| Role | Email | Password |
|---|---|---|
| Administrator | admin@college.example | AdminDemo123! |
| Mentor | kavitha.rao@college.example | MentorDemo123! |
| Mentor | arjun.mehta@college.example | MentorDemo123! |
| Mentor | neha.kulkarni@college.example | MentorDemo123! |
| Mentor | suresh.iyer@college.example | MentorDemo123! |
| Student | 24cse041@college.example | StudentDemo123! |

Other seeded students use their student ID in lowercase followed by `@college.example`, with the same student demo password.

## Running Backend Tests

Open PowerShell in the `backend` directory and run:

```powershell
.\.venv\Scripts\Activate.ps1
python -m pytest -q
```

## Database and Local Configuration

- The SQLite database is created locally under `backend/instance/`.
- The `.env` file contains private local configuration and is excluded from Git.
- `.env.example` provides the configuration template.
- Each fresh installation generates its own secret keys.
- The setup process does not intentionally delete an existing database.

## Security Notes

- Demo credentials are for evaluation only.
- Do not use real student information in the demonstration environment.
- Never commit `.env`, database files, or Python virtual environments.
- Change demo passwords and review security settings before any real deployment.

## Project Limitations

- Early-warning alerts are generated using configured rules, not a trained machine-learning model.
- The demonstration uses fictional seeded data.
- Notifications are in-app notifications; external email or SMS delivery is not included.

## Team Setup

For another Windows computer:

1. Install Python 3.10 or newer.
2. Clone or download the repository.
3. Run `setup.bat` once.
4. Run `start.bat` whenever the application needs to be launched.
5. Open `http://127.0.0.1:8000`.


