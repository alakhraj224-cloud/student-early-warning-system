/* Flask API adapter. All application data is fetched from the server; no business
   records are stored in localStorage. Configure SEWS_API_BASE before this file. */
window.SEWS = window.SEWS || {};
SEWS.api = (() => {
  const BASE = (window.SEWS_API_BASE || 'http://127.0.0.1:5000/api').replace(/\/$/, '');
  const session = SEWS.store.session;
  const token = () => session.get()?.token || '';

  async function request(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (token()) headers.Authorization = `Bearer ${token()}`;
    let response;
    try {
      response = await fetch(`${BASE}${path}`, { ...options, headers });
    } catch (_error) {
      throw new Error('Cannot reach the backend. Start Flask and check SEWS_API_BASE and CORS settings.');
    }
    const body = response.status === 204 ? {} : await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && !path.startsWith('/auth/login')) session.clear();
      throw new Error(body.error || `Request failed (${response.status}).`);
    }
    return body;
  }
  const json = (method, body) => ({ method, body: JSON.stringify(body) });
  const query = (value) => value ? `?${new URLSearchParams(value)}` : '';
  const studentBody = (input) => ({ ...input, previous: { attendance: input.previousAttendance, marks: input.previousMarks, placement: input.previousPlacement }, current: { attendance: input.currentAttendance, marks: input.currentMarks, placement: input.currentPlacement } });

  return {
    auth: {
      async login(role, email, password) {
        const result = await request('/auth/login', json('POST', { role, email, password }));
        const user = { ...result.user, token: result.access_token };
        session.set(user);
        return { role: user.role, user };
      },
      async logout() { session.clear(); },
    },
    students: {
      async list() { return (await request('/students')).students; },
      async get(id) { return (await request(`/students/${encodeURIComponent(id)}`)).student; },
      async create(input) { return (await request('/students', json('POST', studentBody(input)))).student; },
      async update(id, input) { return (await request(`/students/${encodeURIComponent(id)}`, json('PUT', studentBody(input)))).student; },
      async remove(id) { return request(`/students/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
    },
    alerts: {
      async list() { return (await request('/alerts')).alerts; },
      async get(id) { return (await request(`/alerts/${encodeURIComponent(id)}`)).alert; },
      async update(id, data) { return (await request(`/alerts/${encodeURIComponent(id)}`, json('PATCH', data))).alert; },
    },
    mentors: {
      async list() { return (await request('/mentors')).mentors; },
      async create(input) { return (await request('/mentors', json('POST', input))).mentor; },
      async assign(studentId, mentorId) { return request(`/students/${encodeURIComponent(studentId)}/mentor`, json('PATCH', { mentorId })); },
    },
    notes: {
      async list(studentId) { return (await request(`/notes${query(studentId ? { studentId } : null)}`)).notes; },
      async create(studentId, text) { return request('/notes', json('POST', { studentId, text })); },
      async remove(id) { return request(`/notes/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
    },
    contacts: {
      async list(studentId) { return (await request(`/contacts${query(studentId ? { studentId } : null)}`)).contacts; },
      async create(data) { return request('/contacts', json('POST', data)); },
    },
    support: {
      async list() { return (await request('/support-requests')).requests; },
      async create(data) { return request('/support-requests', json('POST', data)); },
      async respond(id, data) { return request(`/support-requests/${encodeURIComponent(id)}`, json('PATCH', data)); },
    },
    exams: {
      async list() { return (await request('/exams')).exams; },
      async supportList() { return (await request('/exam-support')).support; },
      async addSupport(data) { return request('/exam-support', json('POST', data)); },
      async completeSupport(id) { return request(`/exam-support/${encodeURIComponent(id)}/complete`, { method: 'PATCH' }); },
    },
    suggestions: {
      async completed() { return (await request('/suggestions/completed')).completed; },
      async toggle(key) { return request('/suggestions/completed', json('POST', { key })); },
    },
    notifications: {
      async list() { return (await request('/notifications')).notifications; },
      async markRead(id) { return id ? request(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }) : request('/notifications/read-all', { method: 'POST' }); },
    },
    stats: { async overview() { return request('/stats/overview'); } },
    system: { async reset() { throw new Error('Sample-data reset is disabled for the database-backed system.'); } },
  };
})();
