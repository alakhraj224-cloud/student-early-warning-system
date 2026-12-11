/* Early warning rules. Pure functions: no storage, no DOM. Port these to Flask unchanged. */
window.SEWS = window.SEWS || {};

SEWS.toDateInput = (date) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

SEWS.rules = (() => {
  const DROP = { high: 20, medium: 10, low: 5 };
  const METRICS = [
    { key: 'attendance', label: 'Attendance', minimum: 75, belowMinimum: 'medium' },
    { key: 'marks', label: 'Marks', minimum: 50, belowMinimum: 'medium' },
    { key: 'placement', label: 'Placement engagement', minimum: 40, belowMinimum: 'low' },
  ];
  const RANK = { none: 0, low: 1, medium: 2, high: 3 };

  function checkMetric(metric, previous, current) {
    const change = current - previous;
    const drop = -change;
    const below = current < metric.minimum;
    let severity = drop >= DROP.high ? 'high' : drop >= DROP.medium ? 'medium' : drop >= DROP.low ? 'low' : 'none';
    if (below && RANK[metric.belowMinimum] > RANK[severity]) severity = metric.belowMinimum;

    let reason = '';
    if (drop >= DROP.low) {
      reason = `${metric.label} fell ${drop} points, from ${previous}% to ${current}%`;
      if (below) reason += `, below the ${metric.minimum}% minimum`;
    } else if (below) {
      reason = `${metric.label} is ${current}%, below the ${metric.minimum}% minimum`;
    }
    return { ...metric, previous, current, change, drop, below, severity, reason };
  }

  /* High: any high check, or two medium checks. Otherwise the most serious single check. */
  function evaluate(previous, current) {
    const checks = METRICS.map((m) => checkMetric(m, previous[m.key], current[m.key]));
    const signals = checks.filter((c) => c.severity !== 'none').sort((a, b) => RANK[b.severity] - RANK[a.severity]);
    const mediums = signals.filter((s) => s.severity === 'medium').length;
    const priority = !signals.length ? null : mediums >= 2 ? 'high' : signals[0].severity;
    return { checks, signals, priority, sudden: checks.some((c) => c.drop >= DROP.high) };
  }

  return { DROP, METRICS, RANK, evaluate };
})();
