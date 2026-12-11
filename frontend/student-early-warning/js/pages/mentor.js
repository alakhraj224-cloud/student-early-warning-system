(() => {
  const { ui, api, charts, parts, views, shell } = SEWS;
  const { html } = ui;
  const { columns, filters } = parts;

  async function assigned() {
    const [stats, students] = await Promise.all([api.stats.overview(), api.students.list()]);
    return {
      title: 'Assigned Students', detail: 'Students you are mentoring this term',
      body: html`${ui.stats([
        { label: 'My students', value: stats.total, iconName: 'students' },
        { label: 'Requiring attention', value: stats.attention, iconName: 'change', tone: 'amber', href: '#/alerts' },
        { label: 'High-priority alerts', value: stats.high, iconName: 'alert', tone: 'red', href: '#/alerts' },
        { label: 'Resolved cases', value: stats.resolved, iconName: 'check', tone: 'green', href: '#/alerts' },
      ])}${ui.card({ title: 'Student list', body: ui.table({ id: 'assigned', rows: students, search: parts.studentSearch, filters: [filters.priority], sort: 'priority', direction: -1, emptyTitle: 'No students to show', emptyText: 'Students appear here once an administrator assigns them.', columns: [
        columns.student, columns.metric('attendance', 'Attendance'), columns.metric('marks', 'Marks'), columns.metric('placement', 'Placement'), columns.priority,
        { key: 'action', label: 'Action', render: (s) => ui.button('Contact', 'contact-student', { data: { id: s.id }, small: true }) },
      ] }) })}`,
    };
  }

  async function performance() {
    const students = await api.students.list();
    const compare = (key, title, threshold) => ui.card({ title, detail: 'Previous compared with current', body: charts.compare({
      labels: students.map((s) => s.name.split(' ')[0]), heading: 'Student', threshold, label: `${title} for each student`,
      previous: students.map((s) => s.previous[key]), current: students.map((s) => s.current[key]) }) });
    return {
      title: 'Student Performance Overview', detail: 'Compare your students across attendance, marks and placement',
      body: students.length ? html`${compare('attendance', 'Attendance', { value: 75, label: 'Minimum' })}<div class="columns">${compare('marks', 'Marks')}${compare('placement', 'Placement engagement')}</div>` : ui.empty('No students assigned'),
    };
  }

  async function studentDetail(id) {
    if (id) return views.studentDetail(id);
    const [first] = (await api.students.list()).sort(parts.byPriority);
    return first ? views.studentDetail(first.id) : { title: 'Student Details', body: ui.empty('No students assigned') };
  }

  async function notes() {
    const list = await api.notes.list();
    return { title: 'Private Mentor Notes', detail: 'Only you can see these notes', body: ui.card({
      title: 'My notes', actions: ui.button('Add note', 'add-note', { tone: 'primary', iconName: 'plus' }),
      body: list.length ? views.noteList(list, true) : ui.empty('No notes yet', 'Add a note to remember what you discussed.') }) };
  }

  async function contact() {
    const [students, contacts] = await Promise.all([api.students.list(), api.contacts.list()]);
    return { title: 'Contact Student', detail: 'Send a message, request a meeting or record a call', body: html`<div class="columns">
      ${ui.card({ title: 'My students', body: students.length ? html`<ul class="list">${students.sort(parts.byPriority).map((s) => html`<li>${parts.studentCell(s)}<div class="btn-row">${ui.priorityBadge(s.evaluation.priority)}${ui.button('Contact', 'contact-student', { data: { id: s.id }, small: true })}</div></li>`)}</ul>` : ui.empty('No students assigned') })}
      ${ui.card({ title: 'Contact history', body: contacts.length ? html`<ul class="list">${contacts.map((c) => html`<li><div><strong>${c.studentName}: ${c.subject}</strong><p>${c.message}</p><small>${c.method}, ${ui.formatDateTime(c.createdAt)}</small></div></li>`)}</ul>` : ui.empty('No contact recorded') })}</div>` };
  }

  async function followups() {
    const alerts = await api.alerts.list();
    const today = SEWS.toDateInput(new Date());
    const planned = alerts.filter((a) => a.followUpDate).sort((a, b) => a.followUpDate.localeCompare(b.followUpDate));
    const unplanned = alerts.filter((a) => !a.followUpDate && a.status !== 'Resolved').sort((a, b) => SEWS.rules.RANK[b.priority] - SEWS.rules.RANK[a.priority]);
    const due = (d) => (d < today ? ui.badge('Overdue', 'red') : d === today ? ui.badge('Due today', 'amber') : ui.badge('Upcoming', 'blue'));
    const row = (a, detail, buttons) => html`<li><div>${ui.person(a.studentName, a.studentId, `#/alerts/${a.id}`)}<p class="table-count">${a.reasons[0]}</p></div><div class="btn-row">${detail}${buttons}</div></li>`;
    return { title: 'Follow-up Tracking', detail: 'Keep every open case moving', body: html`${ui.stats([
        { label: 'Overdue', value: planned.filter((a) => a.followUpDate < today).length, iconName: 'alert', tone: 'red' },
        { label: 'Due today', value: planned.filter((a) => a.followUpDate === today).length, iconName: 'followup', tone: 'amber' },
        { label: 'Upcoming', value: planned.filter((a) => a.followUpDate > today).length, iconName: 'calendar' },
        { label: 'Not scheduled', value: unplanned.length, iconName: 'note' },
      ])}
      ${ui.card({ title: 'Scheduled follow-ups', body: planned.length ? html`<ul class="list">${planned.map((a) => row(a, html`${due(a.followUpDate)}<strong>${ui.formatDate(a.followUpDate)}</strong>`,
        html`${ui.button('Complete', 'complete-followup', { data: { id: a.id, name: a.studentName }, small: true, tone: 'primary' })}${ui.button('Reschedule', 'update-alert', { data: { id: a.id }, small: true })}`))}</ul>` : ui.empty('No follow-ups scheduled', 'Choose Update status on a case below to set a date.') })}
      ${ui.card({ title: 'Open cases without a follow-up date', body: unplanned.length ? html`<ul class="list">${unplanned.map((a) => row(a, html`${ui.priorityBadge(a.priority)}${ui.badge(a.status)}`, ui.button('Update status', 'update-alert', { data: { id: a.id }, small: true })))}</ul>` : ui.empty('Every open case has a follow-up date') })}` };
  }

  shell.start({
    role: 'mentor', roleLabel: 'Mentor', home: 'assigned', homeLabel: 'Assigned Students', counts: views.staffCounts,
    nav: [
      { title: 'My students', items: [['assigned', 'Assigned Students', 'students'], ['performance', 'Performance Overview', 'reports'], ['alerts', 'Early Warning Alerts', 'alert'], ['students', 'Student Details', 'mentor']] },
      { title: 'Mentoring', items: [['contact', 'Contact Student', 'bell'], ['followups', 'Follow-up Tracking', 'followup'], ['notes', 'Private Mentor Notes', 'note'], ['support', 'Support Requests', 'support']] },
      { title: 'Monitoring', items: [['attendance', 'Attendance Patterns', 'calendar'], ['academic', 'Academic Performance', 'book'], ['placement', 'Placement Engagement', 'briefcase'], ['exams', 'Exam & Result Support', 'exam'], ['changes', 'Sudden Change Detector', 'change']] },
    ],
    views: { assigned, performance, alerts: views.alerts, students: studentDetail, notes, contact, followups, support: views.support, attendance: views.attendance, academic: views.academic, placement: views.placement, exams: views.exams, changes: views.changes },
  });
})();
