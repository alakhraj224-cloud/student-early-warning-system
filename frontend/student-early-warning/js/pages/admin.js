(() => {
  const { ui, api, charts, parts, views, actions, shell } = SEWS;
  const { html, average } = ui;
  const { columns, filters } = parts;

  const priorityChart = (open) => charts.single('bars', {
    labels: ['High', 'Medium', 'Low'], values: ['high', 'medium', 'low'].map((p) => open.filter((a) => a.priority === p).length),
    name: 'Open alerts', heading: 'Priority', unit: '', label: 'Open alerts by priority',
    max: Math.max(1, ...['high', 'medium', 'low'].map((p) => open.filter((a) => a.priority === p).length)),
    barColors: [charts.COLORS.high, charts.COLORS.medium, charts.COLORS.low],
  });
  const statusChart = (alerts) => {
    const statuses = ['New', 'Under Review', 'Contacted', 'Follow-up Scheduled', 'Resolved'];
    const values = statuses.map((s) => alerts.filter((a) => a.status === s).length);
    return charts.single('bars', { labels: statuses, values, name: 'Alerts', heading: 'Status', unit: '', max: Math.max(1, ...values), label: 'Alerts by status' });
  };
  const summary = (stats) => ui.stats([
    { label: 'Total students', value: stats.total, iconName: 'students', detail: 'Across all departments', href: '#/students' },
    { label: 'Requiring attention', value: stats.attention, iconName: 'change', tone: 'amber', detail: 'With an open alert', href: '#/changes' },
    { label: 'High-priority alerts', value: stats.high, iconName: 'alert', tone: 'red', detail: 'Currently open', href: '#/alerts' },
    { label: 'Resolved cases', value: stats.resolved, iconName: 'check', tone: 'green', detail: 'Closed after support', href: '#/alerts' },
  ]);

  async function overview() {
    const [stats, students, alerts, requests] = await Promise.all([api.stats.overview(), api.students.list(), api.alerts.list(), api.support.list()]);
    const open = alerts.filter((a) => a.status !== 'Resolved');
    const months = students.length ? students[0].attendanceTrend.map((m) => m.label) : [];
    const urgent = [...students].filter((s) => open.some((a) => a.studentId === s.id)).sort(parts.byPriority)[0];
    const urgentAlert = urgent && open.find((a) => a.studentId === urgent.id);
    const waiting = requests.filter((r) => r.status !== 'Closed').slice(0, 4);
    return {
      title: 'Overview Dashboard', detail: new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      body: html`${summary(stats)}
      ${urgent && ui.card({ title: `Most urgent: ${urgent.name}`, detail: `${urgent.id}, ${urgent.department}, mentor ${urgent.mentorName}`,
        actions: html`${ui.priorityBadge(urgentAlert.priority)}${ui.badge(urgentAlert.status)}`,
        body: html`<div class="stack">${parts.comparison(urgentAlert)}<div class="btn-row"><a class="btn btn-primary" href="#/alerts/${urgentAlert.id}">Review alert</a><a class="btn btn-secondary" href="#/changes/${urgent.id}">See what changed</a></div></div>` })}
      <div class="columns wide-left">${ui.card({ title: 'College attendance', detail: 'Monthly average for all students', body: charts.single('line', {
          labels: months, values: months.map((_, i) => average(students.map((s) => s.attendanceTrend[i].value))), name: 'Average attendance', heading: 'Month',
          threshold: { value: 75, label: 'Minimum' }, label: 'Average college attendance by month' }) })}
        ${ui.card({ title: 'Open alerts by priority', body: priorityChart(open) })}</div>
      <div class="columns wide-left">${ui.card({ title: 'Alerts needing action', actions: html`<a class="btn btn-secondary btn-small" href="#/alerts">View all</a>`,
          body: views.alertTable(open.sort((a, b) => SEWS.rules.RANK[b.priority] - SEWS.rules.RANK[a.priority]).slice(0, 5), { id: 'overview-alerts', compact: true }) })}
        ${ui.card({ title: 'Support requests', actions: html`<a class="btn btn-secondary btn-small" href="#/support">View all</a>`, body: waiting.length
          ? html`<ul class="list">${waiting.map((r) => html`<li><div><strong>${r.studentName}</strong><p>${r.category}</p><small>${ui.formatDate(r.createdAt)}</small></div>${ui.badge(r.status)}</li>`)}</ul>` : ui.empty('No requests waiting') })}</div>`,
    };
  }

  async function students(id) {
    if (id) return views.studentDetail(id);
    const rows = await api.students.list();
    return {
      title: 'Student Management', detail: `${rows.length} students`,
      body: ui.card({ body: ui.table({
        id: 'students', rows, search: parts.studentSearch, placeholder: 'Search by name, ID or mentor', sort: 'student',
        filters: [filters.department, { key: 'year', label: 'Year', choices: [1, 2, 3, 4].map((y) => [y, parts.yearLabel(y)]), match: (s, v) => s.year === Number(v) }, filters.priority],
        actions: ui.button('Add student', 'add-student', { tone: 'primary', iconName: 'plus' }), columns: [
          columns.student,
          { key: 'year', label: 'Year', sort: (s) => s.year, render: (s) => `${parts.yearLabel(s.year)}, ${s.section}` },
          { key: 'attendance', label: 'Attendance', sort: (s) => s.current.attendance, render: (s) => `${s.current.attendance}%` },
          { key: 'marks', label: 'Marks', sort: (s) => s.current.marks, render: (s) => `${s.current.marks}%` },
          { key: 'placement', label: 'Placement', sort: (s) => s.current.placement, render: (s) => `${s.current.placement}%` },
          { key: 'mentor', label: 'Mentor', sort: (s) => s.mentorName, render: (s) => s.mentorName }, columns.priority,
          { key: 'action', label: 'Actions', render: (s) => html`<div class="btn-row">${ui.button('Edit', 'edit-student', { data: { id: s.id }, small: true })}${ui.button('Remove', 'remove-student', { data: { id: s.id }, small: true })}</div>` },
        ] }) }),
    };
  }

  async function mentors() {
    const [list, all] = await Promise.all([api.mentors.list(), api.students.list()]);
    return {
      title: 'Mentor Management', detail: 'Balance mentor workload and assign students',
      body: html`${ui.card({ title: 'Mentors', actions: ui.button('Add mentor', 'add-mentor', { tone: 'primary', iconName: 'plus' }), body: ui.table({ id: 'mentors', rows: list, columns: [
          { key: 'name', label: 'Mentor', sort: (m) => m.name, render: (m) => ui.person(m.name, m.designation) },
          { key: 'department', label: 'Department', sort: (m) => m.department, render: (m) => m.department },
          { key: 'students', label: 'Students', sort: (m) => m.studentCount, render: (m) => m.studentCount },
          { key: 'open', label: 'Open alerts', sort: (m) => m.openAlerts, render: (m) => m.openAlerts },
          { key: 'resolved', label: 'Resolved', sort: (m) => m.resolved, render: (m) => m.resolved },
          { key: 'email', label: 'Email', render: (m) => m.email },
        ] }) })}
      ${ui.card({ title: 'Student assignments', body: ui.table({ id: 'assignments', rows: all, search: parts.studentSearch, placeholder: 'Search student or mentor',
        filters: [filters.department, { key: 'mentor', label: 'Mentor', choices: list.map((m) => [m.id, m.name]), match: (s, v) => s.mentorId === v }], columns: [
          columns.student, { key: 'mentor', label: 'Mentor', sort: (s) => s.mentorName, render: (s) => s.mentorName }, columns.priority,
          { key: 'action', label: 'Action', render: (s) => ui.button('Change mentor', 'assign-mentor', { data: { id: s.id }, small: true }) },
        ] }) })}`,
    };
  }

  async function reports() {
    const [stats, all, alerts] = await Promise.all([api.stats.overview(), api.students.list(), api.alerts.list()]);
    const total = stats.resolved + alerts.filter((a) => a.status !== 'Resolved').length;
    const rows = parts.DEPARTMENTS.map((d) => ({ name: d, list: all.filter((s) => s.department === d) })).filter((d) => d.list.length);
    const mean = (list, key) => average(list.map((s) => s.current[key]));
    return {
      title: 'Reports and Analytics', detail: `${total ? Math.round((stats.resolved / total) * 100) : 0}% of all alerts have been resolved`,
      body: html`<div class="btn-row">${ui.button('Download student report (CSV)', 'export-students', { tone: 'primary' })}${ui.button('Download alert report (CSV)', 'export-alerts')}${ui.button('Print', 'print-report')}</div>
      ${summary(stats)}
      <div class="columns">${ui.card({ title: 'Attendance by department', body: parts.departmentChart(all, 'attendance', { value: 75, label: 'Minimum' }) })}${ui.card({ title: 'Marks by department', body: parts.departmentChart(all, 'marks') })}</div>
      <div class="columns">${ui.card({ title: 'Placement engagement by department', body: parts.departmentChart(all, 'placement') })}${ui.card({ title: 'Alerts by status', body: statusChart(alerts) })}</div>
      ${ui.card({ title: 'Department summary', body: ui.table({ id: 'departments', rows, columns: [
        { key: 'name', label: 'Department', sort: (d) => d.name, render: (d) => html`<strong>${d.name}</strong>` },
        { key: 'students', label: 'Students', sort: (d) => d.list.length, render: (d) => d.list.length },
        ...['attendance', 'marks', 'placement'].map((key) => ({ key, label: `Average ${key}`, sort: (d) => mean(d.list, key), render: (d) => `${mean(d.list, key)}%` })),
        { key: 'attention', label: 'With a warning', sort: (d) => d.list.filter((s) => s.evaluation.priority).length, render: (d) => d.list.filter((s) => s.evaluation.priority).length },
      ] }) })}`,
    };
  }

  function downloadCsv(filename, header, rows) {
    // A leading apostrophe stops spreadsheet apps from running typed text as a formula.
    const cell = (v) => { const t = String(v ?? ''); return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`; };
    const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `${filename}-${SEWS.toDateInput(new Date())}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    ui.toast('Report downloaded.');
  }
  const readings = (r) => ['attendance', 'marks', 'placement'].flatMap((k) => [r.previous[k], r.current[k]]);
  const READING_HEADERS = ['Previous attendance', 'Current attendance', 'Previous marks', 'Current marks', 'Previous placement', 'Current placement'];
  actions['export-students'] = async () => downloadCsv('student-report', ['ID', 'Name', 'Department', 'Year', 'Mentor', ...READING_HEADERS, 'Backlogs', 'Priority'],
    (await api.students.list()).map((s) => [s.id, s.name, s.department, s.year, s.mentorName, ...readings(s), s.backlogs, s.evaluation.priority || 'none']));
  actions['export-alerts'] = async () => downloadCsv('alert-report', ['Alert', 'Student ID', 'Name', 'Mentor', ...READING_HEADERS, 'Priority', 'Reasons', 'Status', 'Opened'],
    (await api.alerts.list()).map((a) => [a.id, a.studentId, a.studentName, a.mentorName, ...readings(a), a.priority, a.reasons.join('; '), a.status, ui.formatDate(a.createdAt)]));
  actions['print-report'] = () => window.print();

  shell.start({
    role: 'admin', roleLabel: 'Administrator', home: 'overview', homeLabel: 'Overview Dashboard', counts: views.staffCounts,
    nav: [
      { items: [['overview', 'Overview Dashboard', 'overview'], ['students', 'Student Management', 'students']] },
      { title: 'Monitoring', items: [['attendance', 'Attendance Monitoring', 'calendar'], ['academic', 'Academic Performance', 'book'], ['placement', 'Placement Engagement', 'briefcase'], ['exams', 'Exam & Result Support', 'exam'], ['changes', 'Sudden Change Detector', 'change']] },
      { title: 'Support', items: [['alerts', 'Early Warning Alerts', 'alert'], ['mentors', 'Mentor Management', 'mentor'], ['support', 'Support Requests', 'support'], ['reports', 'Reports and Analytics', 'reports']] },
    ],
    views: { overview, students, attendance: views.attendance, academic: views.academic, placement: views.placement, exams: views.exams, changes: views.changes, alerts: views.alerts, mentors, support: views.support, reports },
  });
})();
