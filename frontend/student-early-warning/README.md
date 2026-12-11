# Student Early Warning & Mentorship System — integrated frontend

This is the team's finalized HTML/CSS/JavaScript frontend with the Flask API adapter connected. The visual design and dashboard layout are retained. The sign-in form now uses institutional email/password credentials, and all application reads/writes go through the Flask API rather than browser demo data.

## Run with the backend

1. Start the backend at `http://127.0.0.1:5000` (see the backend README).
2. Open this folder in VS Code and start Live Server, or run `python -m http.server 8000` from this folder.
3. Visit the frontend URL and sign in using a demo account listed in the backend README.
4. If the backend is hosted elsewhere, change `window.SEWS_API_BASE` near the top of `js/services/api.js` to the correct `/api` URL and add the frontend origin to backend `CORS_ORIGINS`.

## Important integration notes

- `js/services/api.js` is now the only application data gateway and calls Flask with a JWT bearer token.
- `js/services/store.js` stores only the per-tab authentication session; it does not persist business records.
- Server-side access checks are authoritative. Students can only access their own records; mentors can access assigned students; administrators can manage all student records.
- The backend stores previous/current aggregate attendance, internal marks and placement engagement. The supplied project data does not include daily attendance, subject-wise marks, monthly time series or training/mock/application counts. Those UI breakdowns are explicitly marked unavailable rather than filled with invented values.
- Notifications are in-app only. No email or SMS is sent by this project yet.
- The `js/data/sample-data.js` file remains in the project for reference but is not used as the live data source by the connected API adapter.

## Frontend files changed for integration

- `js/services/api.js` — Flask requests, JWT header, response mapping.
- `js/services/store.js` — token-backed session only.
- `js/pages/login.js` — secure email/password sign-in.
- `js/views/dialogs.js` — email and initial password fields for new student/mentor accounts.
- `js/views/parts.js`, `js/views/modules.js`, `js/pages/student.js` — display unavailable granular metrics honestly when the database has no source records.
- `js/components/shell.js` — removes browser-only sample-data reset control.
