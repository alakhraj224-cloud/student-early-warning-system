/* Small SVG charts drawn at their real width, with hover details and a table view. No library needed. */
window.SEWS = window.SEWS || {};

SEWS.charts = (() => {
  const { html } = SEWS.ui;
  const COLORS = { previous: '#84b9f3', current: '#1d6fd8', high: '#d13b3c', medium: '#d97706', low: '#1d6fd8' };
  const specs = new Map();
  let counter = 0;

  const M = { top: 22, right: 18, bottom: 28, left: 46 };
  const yScale = (max, height) => (v) => M.top + (1 - v / max) * (height - M.top - M.bottom);
  const text = (x, y, value, attrs = '') => `<text x="${x}" y="${y}" ${attrs}>${html`${value}`}</text>`;

  function axis(width, height, max, y, unit) {
    const ticks = [...new Set([0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * max)))];
    return ticks.map((t) => `<line class="${t ? 'grid' : 'base'}" x1="${M.left}" x2="${width - M.right}" y1="${y(t)}" y2="${y(t)}"/>${text(M.left - 8, y(t) + 4, `${t}${unit}`, 'text-anchor="end"')}`).join('');
  }
  function threshold(spec, width, y) {
    if (!spec.threshold) return '';
    const at = y(spec.threshold.value);
    return `<line class="threshold" x1="${M.left}" x2="${width - M.right}" y1="${at}" y2="${at}"/>`;
  }
  const tipRows = (spec, i) => html`<strong>${spec.labels[i]}</strong>${spec.series.map((s) => html`<span><i style="background:${s.color}"></i>${s.name}: ${s.values[i]}${spec.unit}</span>`)}`.toString();
  const hit = (x, w, height, i) => `<rect class="hit" x="${x}" y="0" width="${w}" height="${height}" data-tip="${i}"/>`;

  // Splits a long label over two lines, shortening only what still does not fit
  function wrapLabel(label, maxChars) {
    const cut = (t) => (t.length > maxChars ? `${t.slice(0, Math.max(1, maxChars - 1))}…` : t);
    const words = label.split(' ');
    if (label.length <= maxChars || words.length === 1) return [cut(label)];
    let first = words.shift();
    while (words.length > 1 && `${first} ${words[0]}`.length <= maxChars) first += ` ${words.shift()}`;
    return [cut(first), cut(words.join(' '))];
  }

  function drawLine(spec, width) {
    const height = 240;
    const y = yScale(spec.max, height);
    const step = (width - M.left - M.right - 24) / Math.max(1, spec.labels.length - 1);
    const x = (i) => M.left + 12 + i * step;
    const lines = spec.series.map((s) => {
      const points = s.values.map((v, i) => `${x(i)},${y(v)}`);
      const last = s.values.length - 1;
      return `<polygon fill="${s.color}" opacity=".09" points="${x(0)},${y(0)} ${points.join(' ')} ${x(last)},${y(0)}"/>
        <polyline class="line" stroke="${s.color}" points="${points.join(' ')}"/>
        ${s.values.map((v, i) => `<circle class="point" cx="${x(i)}" cy="${y(v)}" r="5" fill="${s.color}"/>`).join('')}
        ${[0, last].map((i) => text(x(i), y(s.values[i]) - 11, `${s.values[i]}${spec.unit}`, 'text-anchor="middle" class="value"')).join('')}`;
    }).join('');
    return [height, axis(width, height, spec.max, y, spec.unit) + threshold(spec, width, y) + lines
      + spec.labels.map((l, i) => text(x(i), height - 8, l, 'text-anchor="middle"') + hit(x(i) - step / 2, step, height, i)).join('')];
  }

  function drawColumns(spec, width) {
    const height = 250;
    const y = yScale(spec.max, height);
    const band = (width - M.left - M.right) / spec.labels.length;
    const n = spec.series.length;
    const bar = Math.min(24, (band * 0.7) / n);
    const start = (i) => M.left + i * band + (band - bar * n - 2 * (n - 1)) / 2;
    const maxChars = Math.floor(band / 6.4);
    const columns = spec.labels.map((label, i) => spec.series.map((s, j) => {
      const v = s.values[i];
      const bx = start(i) + j * (bar + 2);
      const top = y(v);
      const r = Math.min(4, y(0) - top);
      return `<path fill="${s.color}" d="M${bx},${y(0)}V${top + r}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}V${y(0)}z"/>${j === n - 1 ? text(bx + bar / 2, top - 6, `${v}${bar < 18 ? '' : spec.unit}`, 'text-anchor="middle" class="value"') : ''}`;
    }).join('') + wrapLabel(label, maxChars).map((part, k) => text(M.left + (i + 0.5) * band, height - 8 + k * 15, part, 'text-anchor="middle"')).join('')).join('');
    return [height + 14, axis(width, height, spec.max, y, spec.unit) + columns + threshold(spec, width, y)
      + spec.labels.map((_, i) => hit(M.left + i * band, band, height, i)).join('')];
  }

  function drawBars(spec, width) {
    const row = 38;
    const left = Math.min(150, width * 0.4);
    const room = width - left - 48;
    const s = spec.series[0];
    const height = spec.labels.length * row + 6;
    return [height, spec.labels.map((label, i) => {
      const w = Math.max(spec.max ? (s.values[i] / spec.max) * room : 0, 0);
      const r = Math.min(4, w);
      const by = i * row + 10;
      return `${text(left - 10, by + 14, label, 'text-anchor="end"')}
        <path fill="${(spec.barColors || [])[i] || s.color}" d="M${left},${by}h${w - r}q${r},0 ${r},${r}v${20 - 2 * r}q0,${r} ${-r},${r}h${r - w}z"/>
        ${text(left + w + 8, by + 14, `${s.values[i]}${spec.unit}`, 'class="value"')}<rect class="hit" x="0" y="${i * row}" width="${width}" height="${row}" data-tip="${i}"/>`;
    }).join('') + `<line class="base" x1="${left}" x2="${left}" y1="4" y2="${height}"/>`];
  }

  const DRAW = { line: drawLine, columns: drawColumns, bars: drawBars };

  function chart(type, options) {
    const id = `chart-${++counter}`;
    const spec = { type, unit: '%', max: 100, ...options };
    specs.set(id, spec);
    return html`<figure class="chart">
      ${(spec.series.length > 1 || spec.threshold) && html`<figcaption class="legend">${spec.series.map((s) => html`<span><i style="background:${s.color}"></i>${s.name}</span>`)}${spec.threshold && html`<span><i class="dash"></i>${spec.threshold.label} ${spec.threshold.value}%</span>`}</figcaption>`}
      <div class="plot" id="${id}" role="img" aria-label="${spec.label}"></div>
      <details class="chart-data"><summary>View as table</summary><div class="table-scroll"><table><thead><tr><th scope="col">${spec.heading || 'Item'}</th>${spec.series.map((s) => html`<th scope="col">${s.name}</th>`)}</tr></thead>
        <tbody>${spec.labels.map((l, i) => html`<tr><td>${l}</td>${spec.series.map((s) => html`<td>${s.values[i]}${spec.unit}</td>`)}</tr>`)}</tbody></table></div></details></figure>`;
  }

  function draw(plot) {
    const spec = specs.get(plot.id);
    const width = Math.floor(plot.clientWidth);
    if (!spec || !width || Number(plot.dataset.width) === width) return;
    plot.dataset.width = width;
    const [height, body] = DRAW[spec.type](spec, width);
    plot.innerHTML = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${body}</svg><div class="tip" hidden></div>`;
  }
  const observer = new ResizeObserver((entries) => entries.forEach((e) => draw(e.target)));

  function mount(root) {
    observer.disconnect();
    const plots = [...root.querySelectorAll('.plot')];
    const live = new Set(plots.map((p) => p.id));
    [...specs.keys()].forEach((id) => { if (!live.has(id)) specs.delete(id); });
    plots.forEach((p) => { draw(p); observer.observe(p); });
  }

  document.addEventListener('pointermove', (event) => {
    document.querySelectorAll('.tip:not([hidden])').forEach((t) => { t.hidden = true; });
    const target = event.target.closest?.('[data-tip]');
    if (!target) return;
    const plot = target.closest('.plot');
    const tip = plot.querySelector('.tip');
    tip.innerHTML = tipRows(specs.get(plot.id), Number(target.dataset.tip));
    tip.hidden = false;
    const box = plot.getBoundingClientRect();
    const x = event.clientX - box.left + 14;
    tip.style.left = `${Math.max(0, x + tip.offsetWidth > box.width ? x - tip.offsetWidth - 28 : x)}px`;
    tip.style.top = `${Math.max(0, event.clientY - box.top - tip.offsetHeight - 8)}px`;
  });

  /* Previous and current values side by side, used on most screens */
  const compare = ({ labels, previous, current, names = ['Previous', 'Current'], ...rest }) => chart('columns', {
    labels, ...rest,
    series: [{ name: names[0], color: COLORS.previous, values: previous }, { name: names[1], color: COLORS.current, values: current }],
  });
  const single = (type, { labels, values, name, ...rest }) => chart(type, { labels, ...rest, series: [{ name, color: COLORS.current, values }] });

  return { COLORS, compare, single, mount };
})();
