/* The five monitoring modules, shared by the admin and mentor dashboards. */
window.SEWS = window.SEWS || {};
SEWS.views = SEWS.views || {};

(() => {
  const { ui, api, charts, parts, rules } = SEWS;
  const { html, average } = ui;
  const { columns, filters, MINIMUM } = parts;
  const drop = (s, key) => s.previous[key] - s.current[key];
  const standard = { search: parts.studentSearch, filters: [filters.department, filters.priority] };

  /* 1. Attendance Pattern Monitor */
  SEWS.views.attendance = async () => {
    const students = await api.students.list();
    const belowMinimum = students.filter((s) => s.current.attendance < MINIMUM.attendance);
    const days = students.length ? students[0].weekdayAttendance.map((d, i) => ({ label: d.label, value: average(students.map((s) => s.weekdayAttendance[i].value)) })) : [];
    return {
      title: 'Attendance Pattern Monitor', detail: 'Find falling attendance and repeated absences early',
      body: html`${ui.stats([
        { label: 'Average attendance', value: `${average(students.map((s) => s.current.attendance))}%`, iconName: 'calendar', detail: `Previously ${average(students.map((s) => s.previous.attendance))}%` },
        { label: 'Below 75% minimum', value: belowMinimum.length, iconName: 'alert', tone: 'red', detail: `of ${students.length} students` },
        { label: 'Fell 10 points or more', value: students.filter((s) => drop(s, 'attendance') >= 10).length, iconName: 'change', tone: 'amber', detail: 'Since the previous period' },
      ])}
      <div class="columns">${ui.card({ title: 'Average attendance by department', detail: 'Previous period compared with current period', body: parts.departmentChart(students, 'attendance', { value: 75, label: 'Minimum' }) })}
        ${days.length > 0 && parts.weekdayChart(days, `Lowest on ${parts.lowestDay(days).label}`)}</div>
      ${ui.card({ title: 'Student attendance patterns', body: ui.table({
        id: 'attendance', rows: students, ...standard, sort: 'attendance', columns: [
          columns.student, columns.metric('attendance', 'Attendance'),
          { key: 'day', label: 'Most absences on', sort: (s) => parts.lowestDay(s.weekdayAttendance).label, render: (s) => { const d = parts.lowestDay(s.weekdayAttendance); return d.value == null ? 'Not recorded' : `${d.label} (${d.value}%)`; } },
          { key: 'needed', label: 'Classes needed for 75%', sort: (s) => s.classesNeeded ?? 0, render: (s) => s.classesNeeded === null ? 'Requires class-count data' : s.classesNeeded || 'On track' },
          columns.priority,
        ] }) })}`,
    };
  };

  /* 2. Academic Performance Tracker */
  SEWS.views.academic = async () => {
    const students = await api.students.list();
    const weakest = (s) => s.subjects.length ? s.subjects.reduce((a, b) => (b.current < a.current ? b : a)) : null;
    return {
      title: 'Academic Performance Tracker', detail: 'Compare internal marks and find subjects that need attention',
      body: html`${ui.stats([
        { label: 'Average marks', value: `${average(students.map((s) => s.current.marks))}%`, iconName: 'book', detail: `Previously ${average(students.map((s) => s.previous.marks))}%` },
        { label: 'Below 50% overall', value: students.filter((s) => s.current.marks < MINIMUM.marks).length, iconName: 'alert', tone: 'red', detail: `of ${students.length} students` },
        { label: 'Students with backlogs', value: students.filter((s) => s.backlogs).length, iconName: 'exam', tone: 'amber', detail: `${students.reduce((n, s) => n + s.backlogs, 0)} backlogs in total` },
      ])}
      ${ui.card({ title: 'Average marks by department', detail: 'First internal compared with second internal', body: parts.departmentChart(students, 'marks') })}
      ${ui.card({ title: 'Student performance', body: ui.table({
        id: 'academic', rows: students, ...standard, sort: 'marks', columns: [
          columns.student, columns.metric('marks', 'Marks'),
          { key: 'weak', label: 'Weakest subject', sort: (s) => weakest(s)?.current ?? 0, render: (s) => weakest(s) ? `${weakest(s).name} (${weakest(s).current}%)` : 'Not recorded' },
          { key: 'backlogs', label: 'Backlogs', sort: (s) => s.backlogs, render: (s) => s.backlogs },
          columns.priority,
        ] }) })}`,
    };
  };

  /* 3. Placement Engagement Tracker */
  SEWS.views.placement = async () => {
    const students = await api.students.list();
    const count = (key) => ({ key, sort: (s) => s.placementDetail[key][0], render: (s) => s.placementDetail[key][1] ? s.placementDetail[key].join(' of ') : 'Not recorded' });
    return {
      title: 'Placement Engagement Tracker', detail: 'Follow training, mock tests and applications',
      body: html`${ui.stats([
        { label: 'Average engagement', value: `${average(students.map((s) => s.current.placement))}%`, iconName: 'briefcase', detail: `Previously ${average(students.map((s) => s.previous.placement))}%` },
        { label: 'Highly engaged', value: students.filter((s) => s.current.placement >= 70).length, iconName: 'check', tone: 'green', detail: '70% or above' },
        { label: 'Engagement falling', value: students.filter((s) => drop(s, 'placement') >= 5).length, iconName: 'change', tone: 'amber', detail: 'By 5 points or more' },
      ])}
      ${ui.card({ title: 'Average engagement by department', detail: 'Previous period compared with current period', body: parts.departmentChart(students, 'placement') })}
      ${ui.card({ title: 'Student placement activity', body: ui.table({
        id: 'placement', rows: students, ...standard, sort: 'placement', columns: [
          columns.student, columns.metric('placement', 'Engagement'),
          { label: 'Training', ...count('training') }, { label: 'Mock tests', ...count('mockTests') }, { label: 'Applications', ...count('applications') },
          columns.priority,
        ] }) })}`,
    };
  };

  /* 4. Exam & Result Support */
  SEWS.views.exams = async () => {
    const [students, exams, support] = await Promise.all([api.students.list(), api.exams.list(), api.exams.supportList()]);
    const results = students.flatMap((s) => s.subjects.map((x) => ({ ...x, id: s.id, studentName: s.name, department: s.department }))); 
    const weak = results.filter((r) => r.current < 50);
    const today = SEWS.toDateInput(new Date());
    const upcoming = exams.filter((e) => e.date >= today);
    return {
      title: 'Exam & Result Support', detail: 'Plan help for weak subjects before the next exam',
      body: html`${ui.stats([
        { label: 'Upcoming exams', value: upcoming.length, iconName: 'exam', detail: upcoming[0] ? `Next on ${ui.formatDate(upcoming[0].date)}` : 'None scheduled' },
        { label: 'Students needing support', value: new Set(weak.map((r) => r.id)).size, iconName: 'students', tone: 'red', detail: 'A subject below 50%' },
        { label: 'Support sessions planned', value: support.filter((e) => e.status === 'Planned').length, iconName: 'support', tone: 'green', detail: `${support.filter((e) => e.status === 'Completed').length} completed` },
      ])}
      ${ui.card({ title: 'Results below 50%', detail: 'Second internal marks', body: ui.table({
        id: 'results', rows: weak, sort: 'marks', search: (r) => `${r.studentName} ${r.id} ${r.name}`, placeholder: 'Search student or subject', filters: [filters.department],
        emptyTitle: 'No results to show', emptyText: 'Every subject result is at 50% or above.', columns: [
          { key: 'student', label: 'Student', sort: (r) => r.studentName, render: (r) => parts.studentCell(r, r.id, r.studentName) },
          { key: 'subject', label: 'Subject', sort: (r) => r.name, render: (r) => r.name },
          { key: 'marks', label: 'Marks', sort: (r) => r.current, render: (r) => ui.change(r.previous, r.current) },
          { key: 'action', label: 'Action', render: (r) => ui.button('Plan support', 'plan-exam-support', { data: { id: r.id, subject: r.name }, small: true }) },
        ] }) })}
      <div class="columns">${ui.card({ title: 'Exam timetable', body: SEWS.views.examTimetable(upcoming, true) })}
        ${ui.card({ title: 'Support sessions', body: support.length ? html`<ul class="list">${support.map((e) => html`<li><div><strong>${e.studentName}</strong><p>${e.type}: ${e.subject}</p><small>${ui.formatDate(e.date)}</small></div><div class="btn-row">${e.status === 'Planned' ? ui.button('Mark completed', 'complete-support', { data: { id: e.id }, small: true }) : ui.badge(e.status)}</div></li>`)}</ul>` : ui.empty('No sessions planned', 'Use Plan support beside a result to add one.') })}</div>`,
    };
  };
  SEWS.views.examTimetable = (exams, showDepartment) => (exams.length
    ? html`<ul class="list">${exams.map((e) => html`<li><div><strong>${e.subject}</strong><p>${showDepartment && `${e.department}, `}${e.venue}</p></div><div><strong>${ui.formatDate(e.date)}</strong><br><small>${e.time}</small></div></li>`)}</ul>`
    : ui.empty('No upcoming exams', 'New exam dates will appear here.'));

  /* 5. Sudden Change Detector */
  SEWS.views.changes = async (id) => {
    const [students, alerts] = await Promise.all([api.students.list(), api.alerts.list()]);
    if (!students.length) return { title: 'Sudden Change Detector', body: ui.empty('No students assigned', 'Records will appear once students are assigned.') };
    const ranked = [...students].sort(parts.byPriority);
    const student = id ? await api.students.get(id) : ranked[0];
    const { checks, priority, signals, sudden } = student.evaluation;
    const alert = alerts.find((a) => a.studentId === student.id && a.status !== 'Resolved');
    const { high, medium, low } = rules.DROP;
    return {
      title: 'Sudden Change Detector', detail: 'Compares each student’s current records with their previous records',
      body: html`${ui.card({
        title: student.name, detail: `${student.id}, ${student.department}, mentor ${student.mentorName}`,
        actions: html`${ui.priorityBadge(priority)}`,
        body: html`<div class="stack">${parts.studentPicker(ranked, student.id, '#/changes/')}
          ${parts.comparison(student)}
          ${signals.length
            ? html`<div class="callout ${priority === 'high' && 'warning'}"><strong>${sudden ? 'Sudden decline detected' : 'Change detected'}</strong>${parts.reasons(signals.map((s) => s.reason))}</div>`
            : html`<div class="callout"><strong>No concerning change</strong><p>Current records are within the expected range.</p></div>`}
          <div class="btn-row">${alert && html`<a class="btn btn-primary" href="#/alerts/${alert.id}">Review alert</a>`}<a class="btn btn-secondary" href="#/students/${student.id}">Open student details</a></div></div>`,
      })}
      <div class="columns">${ui.card({ title: 'Previous and current records', body: charts.compare({
          labels: checks.map((c) => c.label), heading: 'Record', label: `Previous and current records for ${student.name}`,
          previous: checks.map((c) => c.previous), current: checks.map((c) => c.current) }) })}
        ${ui.card({ title: 'How the priority was decided', body: html`<div class="table-scroll"><table><thead><tr><th scope="col">Record</th><th scope="col">Change</th><th scope="col">Minimum</th><th scope="col">Result</th></tr></thead><tbody>
          ${checks.map((c) => html`<tr><td>${c.label}</td><td>${c.change > 0 ? '+' : ''}${c.change} points</td><td>${c.minimum}%${c.below && ' (below)'}</td><td>${c.severity === 'none' ? ui.badge('Normal', 'green') : ui.priorityBadge(c.severity)}</td></tr>`)}</tbody></table></div>
          <p class="table-count">A fall of ${high} points or more is high, ${medium} is medium and ${low} is low. Two medium results raise the overall priority to high.</p>` })}</div>
      ${ui.card({ title: 'All detected changes', body: ui.table({
        id: 'changes', rows: students.filter((s) => s.evaluation.priority), ...standard, sort: 'priority', direction: -1,
        emptyTitle: 'No changes detected', emptyText: 'Every student is within the expected range.', columns: [
          { ...columns.student, render: (s) => ui.person(s.name, `${s.id} · ${s.department}`, `#/changes/${s.id}`) },
          columns.metric('attendance', 'Attendance'), columns.metric('marks', 'Marks'), columns.metric('placement', 'Placement'), columns.priority,
          { key: 'reason', label: 'Reason for alert', render: (s) => html`<span class="reason">${s.evaluation.signals[0].reason}${s.evaluation.signals.length > 1 && html` <small>and ${s.evaluation.signals.length - 1} more</small>`}</span>` },
        ] }) })}`,
    };
  };
})();
