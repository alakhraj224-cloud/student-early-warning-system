/* Dialogs that change data. Each one is opened by a button with a matching data-action. */
(() => {
  const { ui, api, shell, actions, parts } = SEWS;
  const { html, field } = ui;
  const today = () => SEWS.toDateInput(new Date());
  const full = (content) => html`<div class="full">${content}</div>`;

  actions['update-alert'] = async ({ id }) => {
    const alert = await api.alerts.get(id);
    ui.modal({
      title: `Update alert for ${alert.studentName}`, submitLabel: 'Save status',
      body: html`<div class="form-stack">
        ${field({ label: 'Alert status', name: 'status', choices: ['New', 'Under Review', 'Contacted', 'Follow-up Scheduled', 'Resolved'], value: alert.status })}
        <div data-follow-up>${field({ label: 'Follow-up date', name: 'followUpDate', type: 'date', value: alert.followUpDate || '', min: today(), required: false })}</div>
        ${field({ label: 'Update note', name: 'note', type: 'textarea', required: false, hint: 'Visible to mentors and administrators in the alert history.' })}</div>`,
      onOpen(form) {
        const date = form.elements.followUpDate;
        const sync = () => {
          const needed = form.elements.status.value === 'Follow-up Scheduled';
          form.querySelector('[data-follow-up]').hidden = !needed;
          date.required = needed;
          date.disabled = !needed;
        };
        form.elements.status.addEventListener('change', sync);
        sync();
      },
      onSubmit: (values) => shell.apply(api.alerts.update(id, values), 'Alert status updated.'),
    });
  };

  actions['complete-followup'] = ({ id, name }) => ui.modal({
    title: `Complete follow-up with ${name}`, submitLabel: 'Complete follow-up',
    body: html`<div class="form-stack">${field({ label: 'What was the outcome?', name: 'note', type: 'textarea' })}
      ${field({ label: 'Next alert status', name: 'status', choices: ['Under Review', 'Contacted', 'Resolved'], value: 'Under Review' })}</div>`,
    onSubmit: (values) => shell.apply(api.alerts.update(id, values), 'Follow-up completed.'),
  });

  actions['contact-student'] = async ({ id }) => {
    const student = await api.students.get(id);
    ui.modal({
      title: `Contact ${student.name}`, submitLabel: 'Save and send',
      body: html`<div class="form-stack">
        ${field({ label: 'Contact method', name: 'method', choices: ['Portal message', 'Meeting', 'Phone call'], hint: 'Messages and meeting requests appear in the student’s notifications. Phone calls are only recorded.' })}
        ${field({ label: 'Subject', name: 'subject', value: student.evaluation.priority ? 'Your recent progress' : '', maxlength: 80 })}
        ${field({ label: 'Message', name: 'message', type: 'textarea', maxlength: 600 })}
        <label class="check"><input type="checkbox" name="updateAlert" checked> Mark the open alert as contacted</label></div>`,
      onSubmit: (values) => shell.apply(api.contacts.create({ ...values, studentId: id, updateAlert: Boolean(values.updateAlert) }), 'Contact saved.'),
    });
  };

  actions['add-note'] = async ({ id }) => {
    const students = await api.students.list();
    ui.modal({
      title: 'Add private note', submitLabel: 'Save note',
      body: html`<div class="form-stack">${field({ label: 'Student', name: 'studentId', choices: students.map((s) => [s.id, `${s.name} (${s.id})`]), value: id })}
        ${field({ label: 'Note', name: 'text', type: 'textarea', maxlength: 1000, hint: 'Only you can see this note.' })}</div>`,
      onSubmit: ({ studentId, text }) => shell.apply(api.notes.create(studentId, text), 'Note saved.'),
    });
  };
  actions['delete-note'] = ({ id }) => ui.modal({
    title: 'Delete note', submitLabel: 'Delete note', tone: 'danger', body: html`<p>This note will be permanently deleted.</p>`,
    onSubmit: () => shell.apply(api.notes.remove(id), 'Note deleted.'),
  });

  async function studentForm(student) {
    const mentors = await api.mentors.list();
    const s = student || { previous: {}, current: {}, year: 2, backlogs: 0 };
    const reading = (period, key, label) => field({ label, name: `${period}${key}`, type: 'number', min: 0, max: 100, step: 1, value: s[period][key.toLowerCase()] ?? '' });
    const set = (period) => html`${reading(period, 'Attendance', 'Attendance (%)')}${reading(period, 'Marks', 'Marks (%)')}${reading(period, 'Placement', 'Placement engagement (%)')}`;
    ui.modal({
      title: student ? `Edit ${student.name}` : 'Add student', submitLabel: student ? 'Save changes' : 'Add student',
      body: html`<div class="form-grid">
        ${field({ label: 'Full name', name: 'name', value: s.name, maxlength: 60 })}
        ${student ? field({ label: 'Student ID', name: 'id', value: s.id, readonly: 'readonly' }) : field({ label: 'Student ID', name: 'id', placeholder: '24CSE060', maxlength: 16 })}
        ${!student && field({ label: 'Institution email', name: 'email', type: 'email', required: true })}
        ${!student && field({ label: 'Initial password', name: 'password', type: 'password', required: true, minlength: 8, hint: 'Share this securely with the student; do not reuse a personal password.' })}
        ${field({ label: 'Department', name: 'department', choices: parts.DEPARTMENTS, value: s.department })}
        ${field({ label: 'Mentor', name: 'mentorId', choices: mentors.map((m) => [m.id, m.name]), value: s.mentorId })}
        ${field({ label: 'Year', name: 'year', choices: [1, 2, 3, 4].map((y) => [y, parts.yearLabel(y)]), value: s.year })}
        ${field({ label: 'Section', name: 'section', choices: ['A', 'B', 'C'], value: s.section })}
        ${field({ label: 'Backlogs', name: 'backlogs', type: 'number', min: 0, max: 20, value: s.backlogs })}
        <h3>Previous records</h3>${set('previous')}<h3>Current records</h3>${set('current')}
        ${full(html`<small>Alerts and dashboard totals update when you save.</small>`)}</div>`,
      onSubmit: (values) => shell.apply(student ? api.students.update(student.id, values) : api.students.create(values), student ? 'Student record updated.' : 'Student added.'),
    });
  }
  actions['add-student'] = () => studentForm();
  actions['edit-student'] = async ({ id }) => studentForm(await api.students.get(id));
  actions['remove-student'] = async ({ id }) => {
    const student = await api.students.get(id);
    ui.modal({
      title: `Remove ${student.name}`, submitLabel: 'Remove student', tone: 'danger',
      body: html`<p>This removes the student with their alerts, notes, messages and support requests.</p>`,
      onSubmit: async () => {
        await api.students.remove(id);
        ui.toast('Student removed.');
        if (location.hash === '#/students') await shell.refresh(); else location.hash = '#/students';
      },
    });
  };

  actions['add-mentor'] = () => ui.modal({
    title: 'Add mentor', submitLabel: 'Add mentor',
    body: html`<div class="form-stack">${field({ label: 'Full name', name: 'name', maxlength: 60 })}${field({ label: 'Institution email', name: 'email', type: 'email', required: true })}${field({ label: 'Initial password', name: 'password', type: 'password', required: true, minlength: 8 })}${field({ label: 'Department', name: 'department', choices: parts.DEPARTMENTS })}${field({ label: 'Designation', name: 'designation', value: 'Assistant Professor', maxlength: 60 })}</div>`,
    onSubmit: (values) => shell.apply(api.mentors.create(values), 'Mentor added.'),
  });
  actions['assign-mentor'] = async ({ id }) => {
    const [student, mentors] = await Promise.all([api.students.get(id), api.mentors.list()]);
    ui.modal({
      title: `Change mentor for ${student.name}`, submitLabel: 'Assign mentor',
      body: field({ label: 'Mentor', name: 'mentorId', choices: mentors.map((m) => [m.id, `${m.name} (${m.department}, ${m.studentCount} students)`]), value: student.mentorId }),
      onSubmit: ({ mentorId }) => shell.apply(api.mentors.assign(id, mentorId), 'Mentor assigned.'),
    });
  };

  actions['respond-request'] = async ({ id }) => {
    const request = (await api.support.list()).find((r) => r.id === id);
    ui.modal({
      title: `Reply to ${request.studentName}`, submitLabel: 'Send reply',
      body: html`<div class="form-stack"><div class="callout"><strong>${request.category}</strong><p>${request.message}</p></div>
        ${field({ label: 'Request status', name: 'status', choices: ['Open', 'In Progress', 'Closed'], value: request.status === 'Open' ? 'In Progress' : request.status })}
        ${field({ label: 'Reply', name: 'reply', type: 'textarea', value: request.reply, maxlength: 600, hint: 'The student can see this reply.' })}</div>`,
      onSubmit: (values) => shell.apply(api.support.respond(id, values), 'Reply sent.'),
    });
  };

  actions['plan-exam-support'] = async ({ id, subject }) => {
    const student = await api.students.get(id);
    ui.modal({
      title: `Plan exam support for ${student.name}`, submitLabel: 'Plan support',
      body: html`<div class="form-stack">${field({ label: 'Subject', name: 'subject', choices: student.subjects.map((s) => [s.name, `${s.name} (${s.current}%)`]), value: subject })}
        ${field({ label: 'Support type', name: 'type', choices: ['Remedial class', 'Peer tutoring', 'Practice test', 'Exam counselling'] })}
        ${field({ label: 'Date', name: 'date', type: 'date', min: today() })}</div>`,
      onSubmit: (values) => shell.apply(api.exams.addSupport({ ...values, studentId: id }), 'Exam support planned.'),
    });
  };
  actions['complete-support'] = ({ id }) => shell.apply(api.exams.completeSupport(id), 'Support session completed.');
})();
