(() => {
  const { ui, api, store } = SEWS;
  const { html, icon } = ui;
  const existing = store.session.get();
  if (existing) { location.replace(`${existing.role}.html`); return; }

  const ROLES = [['admin', 'Administrator', 'overview'], ['mentor', 'Mentor', 'mentor'], ['student', 'Student', 'students']];
  document.body.innerHTML = html`<main class="login"><form class="login-box">
    <div class="brand"><span class="brand-mark">${icon('change')}</span><span>Student Early Warning<small>& Mentorship System</small></span></div>
    <div><h1>Sign in</h1><p class="muted">Use your institution account to continue.</p></div>
    <fieldset><legend>Role</legend><div class="roles">${ROLES.map(([value, label, iconName], i) => html`<label class="role"><input type="radio" name="role" value="${value}" ${i === 0 && 'checked'}>${icon(iconName)}${label}</label>`)}</div></fieldset>
    <label class="field"><span>Email address</span><input type="email" name="email" autocomplete="username" required placeholder="you@college.edu"></label>
    <label class="field"><span>Password</span><input type="password" name="password" autocomplete="current-password" required minlength="8"></label>
    <button class="btn btn-primary" type="submit">Sign in</button></form></main>`;

  const form = document.querySelector('form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { role } = await api.auth.login(form.elements.role.value, form.elements.email.value, form.elements.password.value);
      location.href = `${role}.html`;
    } catch (problem) { ui.toast(problem.message, 'error'); }
    finally { button.disabled = false; }
  });
})();
