/* Panels reused across the admin, mentor and student screens. */
window.SEWS = window.SEWS || {};

SEWS.parts = (() => {
  const { ui, charts, rules } = SEWS;
  const { html } = ui;
  const role = () => SEWS.store.session.get().role;
  const yearLabel = (y) => ['', '1st', '2nd', '3rd', '4th'][y] + ' year';
  const studentCell = (s, id = s.id, name = s.name) => ui.person(name, `${id} · ${s.department}`, `#/students/${id}`);
  const MINIMUM = Object.fromEntries(rules.METRICS.map((m) => [m.key, m.minimum]));
  const DEPARTMENTS = ['CSE', 'ECE', 'IT', 'MECH'];

  const studentSearch = (s) => `${s.name} ${s.id} ${s.department} ${s.mentorName}`;
  const filters = {
    department: { key: 'department', label: 'Department', choices: DEPARTMENTS, match: (r, v) => r.department === v },
    priority: {
      key: 'priority', label: 'Priority', choices: [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']],
      match: (r, v) => (r.evaluation ? r.evaluation.priority : r.priority) === v,
    },
  };
  const priorityRank = (p) => rules.RANK[p || 'none'];
  const columns = {
    student: { key: 'student', label: 'Student', sort: (s) => s.name, render: (s) => studentCell(s) },
    metric: (key, label) => ({ key, label, sort: (s) => s.current[key] - s.previous[key], render: (s) => ui.change(s.previous[key], s.current[key]) }),
    priority: { key: 'priority', label: 'Warning priority', sort: (s) => priorityRank(s.evaluation.priority), render: (s) => ui.priorityBadge(s.evaluation.priority) },
  };

  /* Previous and current average of one metric for each department */
  function departmentChart(students, key, threshold) {
    const groups = DEPARTMENTS.map((d) => students.filter((s) => s.department === d)).filter((g) => g.length);
    return charts.compare({
      labels: groups.map((g) => g[0].department), heading: 'Department', threshold,
      label: `Average ${key} by department, previous and current`,
      previous: groups.map((g) => ui.average(g.map((s) => s.previous[key]))),
      current: groups.map((g) => ui.average(g.map((s) => s.current[key]))),
    });
  }

  const comparison = (record) => {
    const { checks } = rules.evaluate(record.previous, record.current);
    return html`<div class="compare">${checks.map((c) => html`<div class="${c.severity === 'high' && 'is-high'}"><h3>${c.label}</h3>
      <div class="compare-values"><span class="was"><small>Previous</small><strong>${c.previous}%</strong></span><span aria-hidden="true">→</span><span><small>Current</small><strong>${c.current}%</strong></span></div>
      <p class="delta-${c.drop >= 5 ? 'down' : c.change >= 3 ? 'up' : 'flat'}">${c.change < 0 ? `Fell ${c.drop} points` : c.change > 0 ? `Rose ${c.change} points` : 'No change'}</p></div>`)}</div>`;
  };

  const reasons = (list) => html`<ul>${list.map((r) => html`<li>${r}</li>`)}</ul>`;

  const attendanceTrend = (s) => ui.card({
    title: 'Attendance trend', detail: 'Available reporting periods (monthly history is not yet recorded)',
    body: s.attendanceTrend.length ? charts.single('line', {
      labels: s.attendanceTrend.map((m) => m.label), values: s.attendanceTrend.map((m) => m.value), name: 'Attendance', heading: 'Period',
      threshold: { value: 75, label: 'Minimum' }, label: `Attendance for ${s.name}`,
    }) : ui.empty('No attendance history', 'Add dated attendance records to show a trend.'),
  });
  const weekdayChart = (days, detail, name = 'Attendance') => ui.card({
    title: 'Attendance by weekday', detail,
    body: days.length ? charts.single('columns', {
      labels: days.map((d) => d.label), values: days.map((d) => d.value), name, heading: 'Day',
      threshold: { value: 75, label: 'Minimum' }, label: 'Attendance for each weekday',
    }) : ui.empty('Weekday breakdown unavailable', 'The current dataset contains overall attendance only, not daily attendance records.'),
  });
  const DAY_NAMES = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday' };
  const lowestDay = (days) => {
    if (!days || !days.length) return { label: 'Not available', value: null };
    const { label, value } = days.reduce((a, b) => (b.value < a.value ? b : a));
    return { label: DAY_NAMES[label] || label, value };
  };

  const subjectChart = (s) => ui.card({
    title: 'Marks by subject', detail: 'First internal compared with second internal',
    body: s.subjects.length ? charts.compare({
      labels: s.subjects.map((x) => x.name), heading: 'Subject', names: ['First internal', 'Second internal'],
      previous: s.subjects.map((x) => x.previous), current: s.subjects.map((x) => x.current),
      threshold: { value: 50, label: 'Support level' }, label: `Subject marks for ${s.name}`,
    }) : ui.empty('Subject-level marks unavailable', 'Only overall internal marks are currently recorded.'),
  });

  const PLACEMENT_LABELS = { training: 'Training sessions attended', mockTests: 'Mock tests completed', applications: 'Applications submitted' };
  const placementPanel = (s) => ui.card({
    title: 'Placement activity', detail: `Engagement was ${s.previous.placement}% and is now ${s.current.placement}%`,
    body: Object.values(s.placementDetail).some(([, total]) => total > 0) ? Object.entries(s.placementDetail).map(([key, [done, total]]) => html`<div class="meter-row"><div><span>${PLACEMENT_LABELS[key]}</span><strong>${done} of ${total}</strong></div>${ui.meter((done / total) * 100, 40)}</div>`) : ui.empty('Detailed placement activity unavailable', 'Only the overall placement engagement score is currently recorded.'),
  });

  const timeline = (history) => html`<ol class="timeline">${[...history].reverse().map((h) => html`<li>${ui.badge(h.status)} <small>${h.by}, ${ui.formatDateTime(h.at)}</small>${h.note && html`<p>${h.note}</p>`}</li>`)}</ol>`;

  const studentPicker = (students, selected, base) => html`<label class="field"><span>Student</span><select data-go="${base}">${ui.options(students.map((s) => [s.id, `${s.name} (${s.id})`]), selected)}</select></label>`;
  document.addEventListener('change', ({ target }) => { if (target.dataset && target.dataset.go) location.hash = target.dataset.go + target.value; });

  const byPriority = (a, b) => priorityRank(b.evaluation.priority) - priorityRank(a.evaluation.priority)
    || (a.current.attendance - a.previous.attendance + a.current.marks - a.previous.marks) - (b.current.attendance - b.previous.attendance + b.current.marks - b.previous.marks);

  return { role, yearLabel, MINIMUM, DEPARTMENTS, studentCell, studentSearch, filters, columns, departmentChart, comparison, reasons, attendanceTrend, weekdayChart, lowestDay, subjectChart, placementPanel, timeline, studentPicker, byPriority };
})();
