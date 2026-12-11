/* Page frame: sidebar, top bar, notifications, hash routing and click handling. */
window.SEWS = window.SEWS || {};
SEWS.actions = {}; // screens add their button handlers here: name -> (dataset, element)

SEWS.shell = (() => {
  const { ui, api, store } = SEWS;
  const { html, icon } = ui;
  let config;
  let renderCount = 0;
  let lastHash = null;

  const route = () => {
    const [view, param] = location.hash.replace(/^#\/?/, '').split('/');
    return { view: config.views[view] ? view : config.home, param: param ? decodeURIComponent(param) : '' };
  };

  function frame(user) {
    document.body.innerHTML = html`<a class="skip" href="#main" data-action="skip">Skip to content</a>
      <aside class="sidebar" id="sidebar"><div class="brand"><span class="brand-mark">${icon('change')}</span><span>Student Early Warning<small>& Mentorship System</small></span></div>
        <nav aria-label="Main">${config.nav.map((group) => html`<div class="nav-group">${group.title && html`<p>${group.title}</p>`}${group.items.map(([key, label, iconName]) => html`<a href="#/${key}" data-nav="${key}">${icon(iconName)}<span>${label}</span><b class="nav-count" data-count="${key}" hidden></b></a>`)}</div>`)}</nav></aside>
      <div class="scrim" data-action="close-menu"></div>
      <div class="page"><header class="topbar"><button type="button" class="icon-btn menu-btn" data-action="open-menu" aria-label="Open menu" aria-controls="sidebar">${icon('menu')}</button>
        <div class="heading"><h1 id="page-title"></h1><p id="page-detail"></p></div>
        <div class="popover-wrap"><button type="button" class="icon-btn" data-action="toggle-popover" data-target="notice-panel" aria-expanded="false" aria-label="Notifications">${icon('bell')}<b class="bell-count" hidden></b></button><div class="popover notices" id="notice-panel" hidden></div></div>
        <div class="popover-wrap"><button type="button" class="user-btn" data-action="toggle-popover" data-target="user-panel" aria-expanded="false" aria-label="Account menu">${ui.avatar(user.name)}<span>${user.name}<small>${config.roleLabel}</small></span>${icon('down')}</button>
          <div class="popover" id="user-panel" hidden><button type="button" data-action="sign-out">${icon('logout')}Sign out</button></div></div></header>
        <main id="main" tabindex="-1"></main></div>`;
  }

  function closePopovers(except) {
    document.querySelectorAll('.popover').forEach((p) => {
      if (p === except) return;
      p.hidden = true;
      document.querySelector(`[data-target="${p.id}"]`).setAttribute('aria-expanded', 'false');
    });
  }

  const noticeList = (items) => (items.length
    ? html`<ul class="notice-list">${items.map((n) => html`<li class="${!n.read && 'unread'}"><button type="button" data-action="open-notice" data-id="${n.id}" data-link="${n.link}"><strong>${n.title}</strong><span>${n.text}</span><small>${ui.formatDateTime(n.createdAt)}</small></button></li>`)}</ul>`
    : ui.empty('No notifications', 'New updates will appear here.'));

  async function refreshCounts() {
    const notices = await api.notifications.list();
    const unread = notices.filter((n) => !n.read).length;
    const bell = document.querySelector('.bell-count');
    bell.textContent = unread;
    bell.hidden = !unread;
    document.querySelector('[data-target="notice-panel"]').setAttribute('aria-label', `Notifications, ${unread} unread`);
    document.getElementById('notice-panel').innerHTML = html`<header><strong>Notifications</strong>${unread > 0 && ui.button('Mark all read', 'read-all', { small: true })}</header>${noticeList(notices.slice(0, 8))}`;
    const counts = { ...(config.counts ? await config.counts() : {}), notifications: unread };
    document.querySelectorAll('[data-count]').forEach((el) => {
      const value = counts[el.dataset.count];
      el.textContent = value || '';
      el.hidden = !value;
    });
  }

  async function refresh() {
    const token = ++renderCount;
    const { view, param } = route();
    let screen;
    try { screen = await config.views[view](param); }
    catch (problem) { screen = { title: 'Not available', body: html`${ui.empty(problem.message)}<p class="center"><a class="btn btn-secondary" href="#/${config.home}">Go to ${config.homeLabel}</a></p>` }; }
    if (token !== renderCount) return; // a newer navigation has started
    document.title = `${screen.title} | Student Early Warning`;
    document.getElementById('page-title').textContent = screen.title;
    document.getElementById('page-detail').textContent = screen.detail || '';
    const main = document.getElementById('main');
    main.innerHTML = screen.body;
    SEWS.charts.mount(main);
    const active = (config.parents || {})[view] || view;
    document.querySelectorAll('[data-nav]').forEach((a) => {
      if (a.dataset.nav === active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (lastHash !== null && lastHash !== location.hash) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
    lastHash = location.hash;
    await refreshCounts();
  }

  Object.assign(SEWS.actions, {
    skip: () => document.getElementById('main').focus(),
    'open-menu': () => document.body.classList.add('menu-open'),
    'close-menu': () => document.body.classList.remove('menu-open'),
    'toggle-popover': ({ target }, el) => {
      const panel = document.getElementById(target);
      closePopovers(panel);
      panel.hidden = !panel.hidden;
      el.setAttribute('aria-expanded', String(!panel.hidden));
    },
    'open-notice': async ({ id, link }) => {
      await api.notifications.markRead(id);
      closePopovers();
      if (link && link !== location.hash) location.hash = link; else await refresh();
    },
    'read-all': async () => { await api.notifications.markRead(); await refresh(); },
    'sign-out': async () => { await api.auth.logout(); location.href = 'index.html'; },

  });

  function listen() {
    document.addEventListener('click', async (event) => {
      if (!event.target.closest('.popover-wrap')) closePopovers();
      const el = event.target.closest('[data-action]');
      if (event.target.closest('.sidebar a')) document.body.classList.remove('menu-open');
      if (!el || !SEWS.actions[el.dataset.action]) return;
      event.preventDefault();
      try { await SEWS.actions[el.dataset.action]({ ...el.dataset }, el); }
      catch (problem) { ui.toast(problem.message, 'error'); }
    });
    document.addEventListener('submit', async (event) => {
      const name = event.target.dataset.form;
      if (!name) return;
      event.preventDefault();
      try { await SEWS.actions[name](Object.fromEntries(new FormData(event.target)), event.target); }
      catch (problem) { ui.toast(problem.message, 'error'); }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { closePopovers(); document.body.classList.remove('menu-open'); }
    });
    window.addEventListener('hashchange', refresh);
    store.onExternalChange(refresh);
  }

  function start(options) {
    config = options;
    const user = store.session.get();
    if (!user || user.role !== config.role) { location.replace(user ? `${user.role}.html` : 'index.html'); return; }
    frame(user);
    listen();
    refresh();
  }

  /* Runs a change, redraws the screen and confirms it */
  async function apply(work, message) { await work; await refresh(); if (message) ui.toast(message); }

  return { start, refresh, apply, noticeList };
})();
