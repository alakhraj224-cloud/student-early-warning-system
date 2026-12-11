/* Alerts, student details and support requests, shared by admin and mentor. */
(() => {
  const { ui, api, parts, views } = SEWS;
  const { html } = ui;
  const { filters } = parts;

  views.alertTable = (alerts, { id = 'alerts', compact } = {}) => {
    const metric = (key, label) => ({ key, label, sort: (a) => a.current[key] - a.previous[key], render: (a) => ui.change(a.previous[key], a.current[key]) });
    const columns = [
      { key: 'student', label: 'Student', sort: (a) => a.studentName, render: (a) => ui.person(a.studentName, a.studentId, `#/alerts/${a.id}`) },
      metric('attendance', 'Attendance'), metric('marks', 'Marks'), metric('placement', 'Placement'),
      { key: 'priority', label: 'Priority', sort: (a) => SEWS.rules.RANK[a.priority], render: (a) => ui.priorityBadge(a.priority) },
      !compact && { key: 'reason', label: 'Alert reason', render: (a) => html`<span class="reason">${a.reasons[0]}${a.reasons.length > 1 && html` <small>and ${a.reasons.length - 1} more</small>`}</span>` },
      parts.role() === 'admin' && { key: 'mentor', label: 'Assigned mentor', sort: (a) => a.mentorName, render: (a) => a.mentorName },
      { key: 'status', label: 'Status', sort: (a) => a.status, render: (a) => ui.badge(a.status) },
      !compact && { key: 'action', label: 'Action', render: (a) => html`<a class="btn btn-secondary btn-small" href="#/alerts/${a.id}">Review</a>` },
    ].filter(Boolean);
    return ui.table({
      id, rows: alerts, columns, dense: true, sort: 'priority', direction: -1, emptyTitle: 'No alerts to show', emptyText: 'New alerts appear when records change.',
      ...(compact ? {} : {
        search: (a) => `${a.studentName} ${a.studentId} ${a.mentorName} ${a.id}`,
        filters: [filters.priority, filters.department, {
          key: 'status', label: 'Status', choices: [['open', 'All open'], 'New', 'Under Review', 'Contacted', 'Follow-up Scheduled', 'Resolved'],
          match: (a, v) => (v === 'open' ? a.status !== 'Resolved' : a.status === v),
        }],
      }),
    });
  };

  async function alertDetail(id) {
    const alert = await api.alerts.get(id);
    const isMentor = parts.role() === 'mentor';
    const [student, contacts, notes] = await Promise.all([
      api.students.get(alert.studentId), api.contacts.list(alert.studentId), isMentor ? api.notes.list(alert.studentId) : [],
    ]);
    return {
      title: `Alert ${alert.id}`, detail: `Opened ${ui.formatDateTime(alert.createdAt)}`,
      body: html`<p><a href="#/alerts">← All alerts</a></p>
      ${ui.card({ body: html`<div class="stack"><div class="profile-head">${ui.avatar(student.name)}<div><h2>${student.name}</h2><p class="muted">${student.id}, ${student.department}, ${parts.yearLabel(student.year)}, section ${student.section}</p></div>${ui.priorityBadge(alert.priority)}${ui.badge(alert.status)}</div>
          <div class="btn-row">${isMentor && ui.button('Contact student', 'contact-student', { data: { id: student.id }, tone: 'primary', iconName: 'support' })}${ui.button('Update status', 'update-alert', { data: { id }, tone: isMentor ? 'secondary' : 'primary', iconName: 'followup' })}${isMentor && ui.button('Add private note', 'add-note', { data: { id: student.id }, iconName: 'note' })}<a class="btn btn-secondary" href="#/students/${student.id}">Full student details</a></div>
          ${parts.comparison(alert)}
          <div class="callout ${alert.priority === 'high' && 'warning'}"><strong>Why this alert was raised</strong>${parts.reasons(alert.reasons)}</div>
          ${ui.definitionList([['Assigned mentor', alert.mentorName], ['Follow-up date', alert.followUpDate ? ui.formatDate(alert.followUpDate) : 'Not scheduled'], ['Backlogs', student.backlogs], ['Email', student.email]])}</div>` })}
      <div class="columns">${parts.attendanceTrend(student)}${parts.subjectChart(student)}</div>
      <div class="columns">${ui.card({ title: 'Alert history', body: parts.timeline(alert.history) })}
        <div class="stack">${contactCard(contacts)}${isMentor && noteCard(notes, student.id)}</div></div>`,
    };
  }

  views.alerts = async (id) => {
    if (id) return alertDetail(id);
    const alerts = await api.alerts.list();
    const open = alerts.filter((a) => a.status !== 'Resolved');
    const count = (p) => open.filter((a) => a.priority === p).length;
    return {
      title: 'Early Warning Alerts', detail: 'Review students whose records have changed',
      body: html`${ui.stats([
        { label: 'High priority', value: count('high'), iconName: 'alert', tone: 'red', detail: 'Open alerts' },
        { label: 'Medium priority', value: count('medium'), iconName: 'alert', tone: 'amber', detail: 'Open alerts' },
        { label: 'Low priority', value: count('low'), iconName: 'alert', detail: 'Open alerts' },
        { label: 'Resolved', value: alerts.length - open.length, iconName: 'check', tone: 'green', detail: 'Closed cases' },
      ])}${ui.card({ title: 'All alerts', body: views.alertTable(alerts) })}`,
    };
  };

  const contactCard = (contacts) => ui.card({ title: 'Contact history', body: contacts.length
    ? html`<ul class="list">${contacts.map((c) => html`<li><div><strong>${c.subject}</strong><p>${c.message}</p><small>${c.method}, ${ui.formatDateTime(c.createdAt)}</small></div></li>`)}</ul>`
    : ui.empty('No contact recorded', 'Messages, meetings and calls will appear here.') });
  views.noteList = (notes, showStudent) => html`<ul class="list">${notes.map((n) => html`<li><div>${showStudent && html`<a href="#/students/${n.studentId}">${n.studentName}</a>`}<p>${n.text}</p><small>${ui.formatDateTime(n.createdAt)}</small></div>${ui.button('Delete', 'delete-note', { data: { id: n.id }, small: true })}</li>`)}</ul>`;
  const noteCard = (notes, id) => ui.card({ title: 'Private notes', detail: 'Only you can see these', actions: ui.button('Add note', 'add-note', { data: { id }, small: true }), body: notes.length ? views.noteList(notes) : ui.empty('No notes yet') });

  views.studentDetail = async (id) => {
    const isMentor = parts.role() === 'mentor';
    const [student, alerts, contacts, notes, all] = await Promise.all([
      api.students.get(id), api.alerts.list(), api.contacts.list(id), isMentor ? api.notes.list(id) : [], isMentor ? api.students.list() : [],
    ]);
    const own = alerts.filter((a) => a.studentId === id);
    return {
      title: 'Student Details', detail: `${student.name}, ${student.id}`,
      body: html`${isMentor ? parts.studentPicker(all, id, '#/students/') : html`<p><a href="#/students">← All students</a></p>`}
      ${ui.card({ body: html`<div class="stack"><div class="profile-head">${ui.avatar(student.name)}<div><h2>${student.name}</h2><p class="muted">${student.id}</p></div>${ui.priorityBadge(student.evaluation.priority)}</div>
        ${ui.definitionList([['Department', student.department], ['Year and section', `${parts.yearLabel(student.year)}, ${student.section}`], ['Mentor', student.mentorName], ['Backlogs', student.backlogs], ['Email', student.email]])}
        <div class="btn-row">${isMentor
          ? html`${ui.button('Contact student', 'contact-student', { data: { id }, tone: 'primary', iconName: 'support' })}${ui.button('Add private note', 'add-note', { data: { id }, iconName: 'note' })}`
          : html`${ui.button('Edit records', 'edit-student', { data: { id }, tone: 'primary' })}${ui.button('Change mentor', 'assign-mentor', { data: { id } })}`}<a class="btn btn-secondary" href="#/changes/${id}">View change analysis</a></div>
        ${parts.comparison(student)}</div>` })}
      <div class="columns">${parts.attendanceTrend(student)}${parts.weekdayChart(student.weekdayAttendance, `Most absences on ${parts.lowestDay(student.weekdayAttendance).label}`)}</div>
      <div class="columns">${parts.subjectChart(student)}${parts.placementPanel(student)}</div>
      <div class="columns">${ui.card({ title: 'Alerts', body: own.length ? html`<ul class="list">${own.map((a) => html`<li><div><a href="#/alerts/${a.id}">${a.id}</a><p>${a.reasons[0]}</p><small>${ui.formatDate(a.createdAt)}</small></div>${ui.badge(a.status)}</li>`)}</ul>` : ui.empty('No alerts for this student') })}
        <div class="stack">${contactCard(contacts)}${isMentor && noteCard(notes, id)}</div></div>`,
    };
  };

  views.support = async () => {
    const requests = await api.support.list();
    const count = (status) => requests.filter((r) => r.status === status).length;
    return {
      title: 'Student Support Requests', detail: 'Reply to students who have asked for help',
      body: html`${ui.stats([
        { label: 'Open', value: count('Open'), iconName: 'support', detail: 'Waiting for a reply' },
        { label: 'In progress', value: count('In Progress'), iconName: 'followup', tone: 'amber', detail: 'Being handled' },
        { label: 'Closed', value: count('Closed'), iconName: 'check', tone: 'green', detail: 'Completed' },
      ])}${ui.card({ title: 'Requests', body: ui.table({
        id: 'support', rows: requests, search: (r) => `${r.studentName} ${r.studentId} ${r.category} ${r.message}`, placeholder: 'Search requests',
        filters: [{ key: 'status', label: 'Status', choices: ['Open', 'In Progress', 'Closed'], match: (r, v) => r.status === v }],
        emptyTitle: 'No requests to show', emptyText: 'Student requests will appear here.', columns: [
          { key: 'student', label: 'Student', sort: (r) => r.studentName, render: (r) => parts.studentCell(r, r.studentId, r.studentName) },
          { key: 'category', label: 'Help needed', sort: (r) => r.category, render: (r) => html`<span class="reason"><strong>${r.category}</strong><br>${r.message}</span>` },
          { key: 'time', label: 'Preferred time', render: (r) => r.preferredTime || 'Not given' },
          { key: 'date', label: 'Received', sort: (r) => r.createdAt, render: (r) => ui.formatDate(r.createdAt) },
          { key: 'status', label: 'Status', sort: (r) => r.status, render: (r) => ui.badge(r.status) },
          { key: 'action', label: 'Action', render: (r) => ui.button(r.reply ? 'Update reply' : 'Reply', 'respond-request', { data: { id: r.id }, small: true }) },
        ] }) })}`,
    };
  };

  /* Sidebar counters for staff */
  views.staffCounts = async () => {
    const [alerts, requests] = await Promise.all([api.alerts.list(), api.support.list()]);
    const today = SEWS.toDateInput(new Date());
    return {
      alerts: alerts.filter((a) => a.status === 'New').length,
      support: requests.filter((r) => r.status === 'Open').length,
      followups: alerts.filter((a) => a.followUpDate && a.followUpDate <= today).length,
    };
  };
})();
