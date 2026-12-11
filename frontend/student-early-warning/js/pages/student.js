(() => {
  const { ui, api, parts, views, actions, shell, store } = SEWS;
  const { html, field } = ui;
  const self = () => api.students.get(store.session.get().id);
  const changeText = (c) => (c.change < 0 ? `Down ${c.drop} from ${c.previous}%` : c.change > 0 ? `Up ${c.change} from ${c.previous}%` : 'No change');
  const CATEGORIES = ['Academic help', 'Attendance concern', 'Placement guidance', 'Exam support', 'Personal guidance'];

  /* Suggestions come from the student's own records */
  function suggestionsFor(s) {
    const list = [];
    const add = (key, title, text, link, label) => list.push({ key, title, text, link, label });
    const day = parts.lowestDay(s.weekdayAttendance);
    const weak = [...s.subjects].sort((a, b) => a.current - b.current)[0];
    const { training: [trained, sessions], mockTests: [tests, allTests] } = s.placementDetail;
    if (s.current.attendance < 75) add('classes', 'Work with your mentor on an attendance recovery plan', `Your attendance is ${s.current.attendance}%, below the 75% minimum. The exact classes needed depends on the total classes held.`, '#/attendance', 'View attendance');
    if (day.value != null && day.value < 75) add('weekday', `Plan ahead for ${day.label} classes`, `Your attendance is lowest on this day, at ${day.value}%.`, '#/attendance', 'View attendance');
    if (s.current.marks < s.previous.marks - 4) add('subject', 'Review your recent internal marks', `Your overall internal marks changed from ${s.previous.marks}% to ${s.current.marks}%. Ask your mentor about subjects needing support.`, '#/academic', 'View marks');
    else if (weak && weak.current < 50) add('subject', `Spend extra time on ${weak.name}`, `You scored ${weak.current}% in the second internal, compared with ${weak.previous}% earlier.`, '#/academic', 'View marks');
    if (s.backlogs) add('backlog', `Prepare for ${s.backlogs} pending backlog${s.backlogs > 1 ? 's' : ''}`, 'Ask for previous question papers and a practice test.', '#/support', 'Ask for help');
    if (s.current.placement < 70) add('placement', 'Join the next placement training session', `Your current overall placement engagement score is ${s.current.placement}%. Ask your mentor for the training and application breakdown.`, '#/placement', 'View placement');
    if (s.evaluation.priority) add('mentor', `Talk to ${s.mentorName}`, 'Your mentor can help you make a plan that fits your week.', '#/support', 'Request support');
    if (!list.length) add('steady', 'Keep your current routine', 'Your attendance, marks and placement activity are all on track.', '#/profile', 'View profile');
    return list;
  }

  async function profile() {
    const s = await self();
    const { checks, signals } = s.evaluation;
    const icons = { attendance: 'calendar', marks: 'book', placement: 'briefcase' };
    return { title: 'My Profile', detail: `Welcome, ${s.name}`, body: html`
      ${ui.card({ body: html`<div class="stack"><div class="profile-head">${ui.avatar(s.name)}<div><h2>${s.name}</h2><p class="muted">${s.id}</p></div></div>${ui.definitionList([['Department', s.department], ['Year and section', `${parts.yearLabel(s.year)}, ${s.section}`], ['Mentor', s.mentorName], ['Backlogs', s.backlogs], ['Email', s.email]])}</div>` })}
      ${ui.stats(checks.map((c) => ({ label: c.label, value: `${c.current}%`, detail: changeText(c), iconName: icons[c.key], tone: c.severity === 'high' ? 'red' : c.severity === 'medium' ? 'amber' : 'blue', href: `#/${c.key === 'marks' ? 'academic' : c.key}` })))}
      ${signals.length > 0 && html`<div class="callout"><strong>Some of your records have changed</strong>${parts.reasons(signals.map((x) => x.reason))}<p>Your mentor can see this too and is there to help. <a href="#/suggestions">See what you can do next</a></p></div>`}
      <div class="columns">${parts.attendanceTrend(s)}${parts.subjectChart(s)}</div>` };
  }

  async function attendance() {
    const s = await self();
    const day = parts.lowestDay(s.weekdayAttendance);
    return { title: 'Attendance Overview', detail: 'Based on 100 classes held this term', body: html`${ui.stats([
        { label: 'Current attendance', value: `${s.current.attendance}%`, iconName: 'calendar', tone: s.current.attendance < 75 ? 'red' : 'green', detail: `Previously ${s.previous.attendance}%` },
        { label: 'Classes attended', value: s.current.attendance, iconName: 'check', detail: `${100 - s.current.attendance} missed` },
        { label: 'Classes needed for 75%', value: s.classesNeeded === null ? 'N/A' : s.classesNeeded, iconName: 'followup', tone: 'amber', detail: s.classesNeeded === null ? 'Total classes held not recorded' : 'You meet the minimum' },
      ])}<div class="columns">${parts.attendanceTrend(s)}${s.weekdayAttendance.length ? parts.weekdayChart(s.weekdayAttendance, `Most absences on ${day.label}`) : ui.card({ title: 'Attendance by weekday', body: ui.empty('Weekday breakdown unavailable', 'Daily attendance records have not been entered.') })}</div>` };
  }

  async function academic() {
    const s = await self();
    return { title: 'Academic Performance', detail: 'Your internal exam results', body: html`${ui.stats([
        { label: 'Second internal', value: `${s.current.marks}%`, iconName: 'book', detail: changeText(s.evaluation.checks[1]) },
        { label: 'Subject-level marks', value: s.subjects.length ? s.subjects.filter((x) => x.current < 50).length : 'N/A', iconName: 'alert', tone: 'amber', detail: s.subjects.length ? `of ${s.subjects.length} subjects below 50%` : 'Not recorded separately' },
        { label: 'Backlogs', value: s.backlogs, iconName: 'exam', detail: 'To be cleared' },
      ])}${parts.subjectChart(s)}${ui.card({ title: 'Subject results', body: s.subjects.length ? ui.table({ id: 'my-subjects', rows: s.subjects, columns: [
        { key: 'name', label: 'Subject', sort: (x) => x.name, render: (x) => html`<strong>${x.name}</strong>` },
        { key: 'change', label: 'First to second internal', sort: (x) => x.current - x.previous, render: (x) => ui.change(x.previous, x.current) },
        { key: 'level', label: 'Level', sort: (x) => x.current, render: (x) => (x.current < 50 ? ui.badge('Needs support', 'red') : x.current < 65 ? ui.badge('Can improve', 'amber') : ui.badge('On track', 'green')) },
      ] }) : ui.empty('No subject-level results', 'Your overall internal marks are available; subject-wise marks have not been entered.') })}` };
  }

  async function placement() {
    const s = await self();
    return { title: 'Placement Progress', detail: 'Training, mock tests and applications', body: html`${ui.stats([
        { label: 'Engagement score', value: `${s.current.placement}%`, iconName: 'briefcase', detail: changeText(s.evaluation.checks[2]) },
        { label: 'Training sessions', value: s.placementDetail.training[1] ? s.placementDetail.training.join(' / ') : 'N/A', iconName: 'students', detail: s.placementDetail.training[1] ? 'Attended' : 'Not recorded separately' },
        { label: 'Applications', value: s.placementDetail.applications[1] ? s.placementDetail.applications.join(' / ') : 'N/A', iconName: 'note', detail: s.placementDetail.applications[1] ? 'Submitted' : 'Not recorded separately' },
      ])}${parts.placementPanel(s)}` };
  }

  async function exams() {
    const [s, all, support] = await Promise.all([self(), api.exams.list(), api.exams.supportList()]);
    const today = SEWS.toDateInput(new Date());
    const weak = s.subjects.filter((x) => x.current < 50);
    return { title: 'Exam & Result Support', detail: 'Your timetable and the help available to you', body: html`<div class="columns">
      ${ui.card({ title: 'My exam timetable', body: views.examTimetable(all.filter((e) => e.date >= today)) })}
      <div class="stack">${ui.card({ title: 'Subjects to focus on', body: weak.length ? html`<ul class="list">${weak.map((x) => html`<li><div><strong>${x.name}</strong><p>Second internal: ${x.current}%</p></div>${ui.button('Ask for help', 'ask-exam-help', { data: { subject: x.name }, small: true })}</li>`)}</ul>` : ui.empty('No subjects below 50%', 'Keep revising at your current pace.') })}
      ${ui.card({ title: 'Arranged support', body: support.length ? html`<ul class="list">${support.map((e) => html`<li><div><strong>${e.type}</strong><p>${e.subject}</p><small>${ui.formatDate(e.date)}</small></div>${ui.badge(e.status)}</li>`)}</ul>` : ui.empty('Nothing arranged yet', 'Sessions planned by your mentor appear here.') })}</div></div>` };
  }

  async function notifications() {
    const list = await api.notifications.list();
    return { title: 'My Notifications', detail: `${list.filter((n) => !n.read).length} unread`, body: ui.card({ title: 'All notifications', actions: list.some((n) => !n.read) && ui.button('Mark all read', 'read-all', { small: true }), body: shell.noticeList(list) }) };
  }

  let draft = {}; // prefilled when arriving from an exam subject
  async function support() {
    const [s, requests] = await Promise.all([self(), api.support.list()]);
    const prefill = draft;
    draft = {};
    return { title: 'Request Mentor Support', detail: `Your mentor is ${s.mentorName}`, body: html`<div class="columns">
      ${ui.card({ title: 'New request', body: html`<form class="form-stack" data-form="submit-request">${field({ label: 'What do you need help with?', name: 'category', choices: CATEGORIES, value: prefill.category })}
        ${field({ label: 'Describe the problem', name: 'message', type: 'textarea', value: prefill.message || '', maxlength: 600 })}
        ${field({ label: 'Preferred time', name: 'preferredTime', required: false, placeholder: 'After 4 pm', maxlength: 60 })}<button class="btn btn-primary" type="submit">Send request</button></form>` })}
      ${ui.card({ title: 'My requests', body: requests.length ? html`<ul class="list">${requests.map((r) => html`<li><div><strong>${r.category}</strong><p>${r.message}</p>${r.reply && html`<p><strong>Reply:</strong> ${r.reply}</p>`}<small>${ui.formatDateTime(r.createdAt)}</small></div>${ui.badge(r.status)}</li>`)}</ul>` : ui.empty('No requests yet', 'Requests you send will appear here with replies.') })}</div>` };
  }
  actions['submit-request'] = (values) => shell.apply(api.support.create(values), 'Request sent to your mentor.');
  actions['ask-exam-help'] = ({ subject }) => {
    draft = { category: 'Exam support', message: `I need help preparing for ${subject}.` };
    location.hash = '#/support';
  };

  async function suggestions() {
    const [s, completed] = await Promise.all([self(), api.suggestions.completed()]);
    const list = suggestionsFor(s);
    const done = list.filter((x) => completed.includes(x.key)).length;
    return { title: 'My Improvement Suggestions', detail: `${done} of ${list.length} completed`, body: ui.card({ title: 'Next steps for you', detail: 'Based on your attendance, marks and placement activity', body: html`<ul class="list">${list.map((x) => html`<li><label class="suggestion ${completed.includes(x.key) && 'done'}"><input type="checkbox" data-suggestion="${x.key}" ${completed.includes(x.key) && 'checked'}><span><strong>${x.title}</strong><br><span class="muted">${x.text}</span></span></label><a class="btn btn-secondary btn-small" href="${x.link}">${x.label}</a></li>`)}</ul>` }) };
  }
  document.addEventListener('change', async ({ target }) => {
    if (!target.dataset || !target.dataset.suggestion) return;
    const key = target.dataset.suggestion;
    await shell.apply(api.suggestions.toggle(key));
    document.querySelector(`[data-suggestion="${key}"]`)?.focus();
  });

  shell.start({
    role: 'student', roleLabel: 'Student', home: 'profile', homeLabel: 'My Profile',
    nav: [
      { items: [['profile', 'My Profile', 'mentor']] },
      { title: 'My progress', items: [['attendance', 'Attendance Overview', 'calendar'], ['academic', 'Academic Performance', 'book'], ['placement', 'Placement Progress', 'briefcase'], ['exams', 'Exam & Result Support', 'exam']] },
      { title: 'Help', items: [['notifications', 'My Notifications', 'bell'], ['support', 'Request Mentor Support', 'support'], ['suggestions', 'Improvement Suggestions', 'idea']] },
    ],
    views: { profile, attendance, academic, placement, exams, notifications, support, suggestions },
  });
})();
