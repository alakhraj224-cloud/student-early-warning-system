/* Shared building blocks. html`` escapes every value, so user text can never become markup. */
window.SEWS = window.SEWS || {};

SEWS.ui = (() => {
  class SafeHtml { constructor(value) { this.value = value; } toString() { return this.value; } }
  const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const render = (v) => {
    if (v === null || v === undefined || v === false) return '';
    if (Array.isArray(v)) return v.map(render).join('');
    return v instanceof SafeHtml ? v.value : String(v).replace(/[&<>"']/g, (c) => ENTITIES[c]);
  };
  const html = (strings, ...values) =>
    new SafeHtml(strings.reduce((out, s, i) => out + s + (i < values.length ? render(values[i]) : ''), ''));

  const ICON_PATHS = {
    overview: 'M3 3h7v8H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 15h7v6H3z',
    students: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M17 3.5a4 4 0 0 1 0 7M19 14.5a6 6 0 0 1 3 5.2V21',
    calendar: 'M4 5h16v16H4zM4 10h16M8 2v5M16 2v5M9 15l2 2 4-4',
    book: 'M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z',
    briefcase: 'M3 8h18v12H3zM8 8V4h8v4M3 13h18',
    exam: 'M6 2h9l4 4v16H6zM14 2v5h5M9 12h7M9 16h5',
    change: 'M3 6l6 6 4-4 8 9M21 11v6h-6',
    alert: 'M12 3 2 20h20zM12 10v4M12 17v.5',
    mentor: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
    support: 'M4 4h16v13H9l-5 4zM8 9h8M8 13h5',
    reports: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
    bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
    note: 'M5 3h14v12l-6 6H5zM19 15h-6v6M9 8h6M9 12h4',
    followup: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 3',
    idea: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.500 1 2.500h6c0-1 .3-1.800 1-2.500A6 6 0 0 0 12 3z',
    check: 'M4 12l5 5L20 6', close: 'M5 5l14 14M19 5L5 19', menu: 'M4 6h16M4 12h16M4 18h16',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5', plus: 'M12 5v14M5 12h14',
    logout: 'M10 4H4v16h6M15 8l4 4-4 4M19 12H9', down: 'M6 9l6 6 6-6', reset: 'M4 4v6h6M4.500 10a8 8 0 1 1-.5 4',
  };
  const icon = (name) => html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON_PATHS[name]}"/></svg>`;

  /* ---- Formatting ---- */
  const toDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00`) : new Date(v));
  const formatDate = (v) => toDate(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const formatDateTime = (v) => toDate(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const average = (list) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : 0);
  const initials = (name) => name.replace(/^(Dr|Prof)\.\s*/, '').split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

  /* ---- Small components ---- */
  const STATUS_TONES = {
    New: 'blue', 'Under Review': 'amber', Contacted: 'teal', 'Follow-up Scheduled': 'violet', Resolved: 'green',
    Open: 'blue', 'In Progress': 'amber', Closed: 'green', Planned: 'blue', Completed: 'green',
  };
  const badge = (text, tone) => html`<span class="badge badge-${tone || STATUS_TONES[text] || 'grey'}">${text}</span>`;
  const PRIORITY = { high: ['High', 'red'], medium: ['Medium', 'amber'], low: ['Low', 'blue'] };
  const priorityBadge = (p) => (p ? html`<span class="badge badge-${PRIORITY[p][1]}"><i class="dot"></i>${PRIORITY[p][0]}</span>` : badge('No warning', 'green'));
  const avatar = (name) => html`<span class="avatar" aria-hidden="true">${initials(name)}</span>`;
  const person = (name, detail, href) => html`<span class="person">${avatar(name)}<span>${href ? html`<a href="${href}">${name}</a>` : html`<strong>${name}</strong>`}<small>${detail}</small></span></span>`;
  function change(previous, current) {
    const d = current - previous;
    const tone = d <= -5 ? 'down' : d >= 3 ? 'up' : 'flat';
    return html`<span class="change"><span>${previous}% → <strong>${current}%</strong></span><small class="delta delta-${tone}">${d > 0 ? `Up ${d}` : d < 0 ? `Down ${-d}` : 'No change'}</small></span>`;
  }
  const meter = (value, minimum) => html`<span class="meter ${value < minimum ? 'is-low' : ''}"><span style="width:${value}%"></span></span>`;
  const statCard = ({ label, value, detail, iconName, tone = 'blue', href }) => {
    const inner = html`<span class="stat-icon tone-${tone}">${icon(iconName)}</span><span class="stat-text"><span class="stat-label">${label}</span><span class="stat-value">${value}</span>${detail && html`<span class="stat-detail">${detail}</span>`}</span>`;
    return href ? html`<a class="stat" href="${href}">${inner}</a>` : html`<div class="stat">${inner}</div>`;
  };
  const stats = (items) => html`<section class="stats" aria-label="Summary">${items.map(statCard)}</section>`;
  const card = ({ title, detail, actions, body, className = '' }) => html`<section class="card ${className}">
    ${title && html`<header class="card-head"><div><h2>${title}</h2>${detail && html`<p>${detail}</p>`}</div>${actions && html`<div class="card-actions">${actions}</div>`}</header>`}
    <div class="card-body">${body}</div></section>`;
  const empty = (title, text) => html`<div class="empty"><strong>${title}</strong>${text && html`<p>${text}</p>`}</div>`;
  const button = (label, action, { data = {}, tone = 'secondary', iconName, small } = {}) => html`<button type="button" class="btn btn-${tone} ${small ? 'btn-small' : ''}" data-action="${action}" ${Object.entries(data).map(([k, v]) => html`data-${k}="${v}" `)}>${iconName && icon(iconName)}${label}</button>`;
  const definitionList = (pairs) => html`<dl class="details">${pairs.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`;

  /* ---- Form fields ---- */
  const options = (list, selected) => list.map((o) => {
    const [value, label] = Array.isArray(o) ? o : [o, o];
    return html`<option value="${value}" ${String(value) === String(selected) && 'selected'}>${label}</option>`;
  });
  function field({ label, name, type = 'text', value = '', choices, required = true, hint, ...rest }) {
    const attrs = Object.entries(rest).map(([k, v]) => html`${k}="${v}" `);
    const req = required && 'required';
    const control = choices ? html`<select name="${name}" ${req} ${attrs}>${options(choices, value)}</select>`
      : type === 'textarea' ? html`<textarea name="${name}" rows="4" ${req} ${attrs}>${value}</textarea>`
      : html`<input type="${type}" name="${name}" value="${value}" ${req} ${attrs}>`;
    return html`<label class="field"><span>${label}${!required && html` <em>(optional)</em>`}</span>${control}${hint && html`<small>${hint}</small>`}</label>`;
  }

  /* ---- Toast and modal ---- */
  function toast(message, tone = 'success') {
    let region = document.querySelector('.toasts');
    if (!region) {
      region = document.createElement('div');
      region.className = 'toasts';
      region.setAttribute('role', 'status');
    }
    // An open dialog covers the page, so messages must be placed inside it to stay visible.
    (document.querySelector('dialog[open]') || document.body).append(region);
    const item = document.createElement('div');
    item.className = `toast toast-${tone}`;
    item.textContent = message;
    region.replaceChildren(item);
    setTimeout(() => item.remove(), 4000);
  }

  /* Opens a form dialog. onSubmit receives the form values; a thrown error is shown inside the dialog. */
  function modal({ title, body, submitLabel = 'Save', tone = 'primary', onSubmit, onOpen }) {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal';
    dialog.setAttribute('aria-labelledby', 'modal-title');
    dialog.innerHTML = html`<form novalidate><header><h2 id="modal-title">${title}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${icon('close')}</button></header>
      <div class="modal-body">${body}<p class="form-error" role="alert" hidden></p></div>
      <footer><button type="button" class="btn btn-secondary" data-close>Cancel</button><button type="submit" class="btn btn-${tone}">${submitLabel}</button></footer></form>`;
    document.body.append(dialog);
    const form = dialog.querySelector('form');
    const error = dialog.querySelector('.form-error');
    const cleanUp = () => {
      const region = dialog.querySelector('.toasts');
      if (region) document.body.append(region);
      dialog.remove();
    };
    const close = () => { dialog.close(); cleanUp(); };
    dialog.addEventListener('close', cleanUp); // Escape key
    dialog.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      error.hidden = true;
      if (!form.reportValidity()) return;
      const submit = form.querySelector('[type=submit]');
      submit.disabled = true;
      try { await onSubmit(Object.fromEntries(new FormData(form))); close(); }
      catch (problem) { error.textContent = problem.message; error.hidden = false; }
      submit.disabled = false;
    });
    dialog.showModal();
    if (onOpen) onOpen(form);
  }

  /* ---- Data table with search, filters and sorting ---- */
  const tables = new Map();
  const tableState = new Map(); // survives re-rendering, so filters stay set after a save

  function tableRows(config) {
    const state = tableState.get(config.id);
    const query = state.query.trim().toLowerCase();
    let rows = config.rows.filter((row) =>
      (!query || config.search(row).toLowerCase().includes(query)) &&
      (config.filters || []).every((f) => !state.filters[f.key] || f.match(row, state.filters[f.key])));
    const column = config.columns.find((c) => c.key === state.sort);
    if (column) {
      rows = [...rows].sort((a, b) => {
        const [x, y] = [column.sort(a), column.sort(b)];
        return (typeof x === 'string' ? x.localeCompare(y) : x - y) * state.direction;
      });
    }
    return rows;
  }
  function tableBody(config) {
    const state = tableState.get(config.id);
    const rows = tableRows(config);
    if (!rows.length) return empty(config.emptyTitle || 'Nothing matches these filters', config.rows.length ? 'Change the search or filters to see more.' : config.emptyText);
    return html`<div class="table-wrap"><table><thead><tr>${config.columns.map((c) => html`<th scope="col" ${c.sort && state.sort === c.key && html`aria-sort="${state.direction > 0 ? 'ascending' : 'descending'}"`}>${c.sort ? html`<button type="button" data-sort="${c.key}" data-table="${config.id}">${c.label}${icon('down')}</button>` : c.label}</th>`)}</tr></thead>
      <tbody>${rows.map((row) => html`<tr>${config.columns.map((c) => html`<td data-label="${c.label}">${c.render(row)}</td>`)}</tr>`)}</tbody></table></div>
      <p class="table-count">${rows.length} of ${config.rows.length} shown</p>`;
  }
  function table(config) {
    tables.set(config.id, config);
    if (!tableState.has(config.id)) {
      tableState.set(config.id, { query: '', filters: {}, sort: config.sort || '', direction: config.direction || 1 });
    }
    const state = tableState.get(config.id);
    return html`<div class="data-table ${config.dense && 'dense'}">
      ${(config.search || config.filters) && html`<div class="toolbar">
        ${config.search && html`<label class="search">${icon('search')}<input type="search" data-query="${config.id}" value="${state.query}" placeholder="${config.placeholder || 'Search by name or ID'}" aria-label="${config.placeholder || 'Search by name or ID'}"></label>`}
        ${(config.filters || []).map((f) => html`<select data-filter="${f.key}" data-table="${config.id}" aria-label="${f.label}">${options([['', `${f.label}: All`], ...f.choices], state.filters[f.key] || '')}</select>`)}
        ${config.actions}</div>`}
      <div id="table-${config.id}">${tableBody(config)}</div></div>`;
  }
  const redraw = (id) => { document.getElementById(`table-${id}`).innerHTML = tableBody(tables.get(id)); };
  document.addEventListener('input', ({ target }) => {
    if (!target.dataset || !target.dataset.query) return;
    tableState.get(target.dataset.query).query = target.value;
    redraw(target.dataset.query);
  });
  document.addEventListener('change', ({ target }) => {
    if (!target.dataset || !target.dataset.filter) return;
    tableState.get(target.dataset.table).filters[target.dataset.filter] = target.value;
    redraw(target.dataset.table);
  });
  document.addEventListener('click', (event) => {
    const header = event.target.closest('[data-sort]');
    if (!header) return;
    const { sort, table: id } = header.dataset;
    const state = tableState.get(id);
    state.direction = state.sort === sort ? -state.direction : 1;
    state.sort = sort;
    redraw(id);
    document.querySelector(`#table-${id} [data-sort="${sort}"]`)?.focus();
  });
  const setFilter = (id, key, value) => {
    if (!tableState.has(id)) tableState.set(id, { query: '', filters: {}, sort: '', direction: 1 });
    tableState.get(id).filters[key] = value;
  };
  const visibleRows = (id) => tableRows(tables.get(id));

  return { html, icon, formatDate, formatDateTime, average, badge, priorityBadge, avatar, person, change, meter, stats, card, empty, button, definitionList, options, field, toast, modal, table, setFilter, visibleRows };
})();
