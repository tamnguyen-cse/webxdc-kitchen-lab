"use strict";
// ---------- analytics: SVG charts + the stat cards on the Analytics tab ----------
// lineChart plots one point per logged day; barChart aggregates per week. Both return
// markup for .svg-wrap (coloured from the theme tokens in css/base.css).
function lineChart(pts) {
  if (!pts.length) return '<div class="empty">No data yet.</div>';
  const W = 560, H = 170, P = 30;
  const ys = pts.map((p) => p.y);
  const max = Math.max(...ys, 1), min = Math.min(...ys, 0);
  const X = (i) => P + (pts.length === 1 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (pts.length - 1));
  const Y = (y) => H - P - ((y - min) * (H - 2 * P)) / (max - min || 1);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%">`;
  s += `<line x1="${P}" y1="${H - P}" x2="${W - P}" y2="${H - P}"/>`;
  s += `<text x="4" y="${Y(max) + 4}" font-size="10">${max}</text>`;
  s += `<text x="4" y="${Y(min) + 4}" font-size="10">${min}</text>`;
  s += `<polyline points="${pts.map((p, i) => X(i) + "," + Y(p.y)).join(" ")}" fill="none" stroke-width="2"/>`;
  pts.forEach((p, i) => {
    s += `<circle cx="${X(i)}" cy="${Y(p.y)}" r="3"><title>${esc(p.x)} · ${esc(p.label)}: ${p.y}</title></circle>`;
  });
  const step = Math.ceil(pts.length / 10);
  pts.forEach((p, i) => {
    if (pts.length <= 10 || i % step === 0)
      s += `<text x="${X(i)}" y="${H - P + 14}" font-size="9" text-anchor="middle">${esc(p.x.slice(5))}</text>`;
  });
  return `<div class="svg-wrap">${s}</svg></div>`;
}
function barChart(bars) {
  if (!bars.length) return '<div class="empty">No data yet.</div>';
  const W = 560, H = 170, P = 30;
  const max = Math.max(...bars.map((b) => b.y), 1);
  // bars keep a sane max width and stay centred when there are only a few weeks
  const bw = Math.min((W - 2 * P) / bars.length, 96);
  const x0 = P + ((W - 2 * P) - bw * bars.length) / 2;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%">`;
  s += `<line x1="${P}" y1="${H - P}" x2="${W - P}" y2="${H - P}"/>`;
  bars.forEach((b, i) => {
    const bh = (b.y * (H - 2 * P)) / max;
    s += `<rect x="${x0 + i * bw + 3}" y="${H - P - bh}" width="${bw - 6}" height="${bh}" rx="3"><title>${esc(b.x)}: ${b.y}</title></rect>`;
    s += `<text x="${x0 + i * bw + bw / 2}" y="${H - P + 14}" font-size="9" text-anchor="middle">${esc(b.x)}</text>`;
  });
  return `<div class="svg-wrap">${s}</svg></div>`;
}
// Log history for the calendar: each logged meal on its date ("Lunch: Pho", ≈ kcal), so a
// day's tint shows how many meals it has. Two log entries on one date share that day.
function logDays(days) {
  const out = {};
  days.forEach((d) => {
    (d.meals || []).forEach((m) => {
      if (!m || (!m.recipe && !m.slot)) return;
      const e = m.recipe ? mealEntryNutrition(m) : null;
      (out[d.date] = out[d.date] || []).push({
        label: [m.slot, m.recipe].filter(Boolean).join(": "),
        right: e ? `≈ ${Math.round(e.kcal)} kcal` : "no nutrition info",
      });
    });
  });
  return out;
}
// The whole Analytics tab, rendered into #cards: summary averages, energy per logged day,
// weekly energy and the log history calendar — all derived from meal_log × recipe nutrition.
function analyticsHtml() {
  const days = [...S.meal_log].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const totals = days.map((d) => ({ d, n: mealDayNutrition(d.meals) }));
  const known = totals.filter((t) => t.n.known);
  const avg = (f) => (known.length ? known.reduce((a, t) => a + t.n[f], 0) / known.length : 0);
  const mealsAvg = days.length
    ? days.reduce((a, d) => a + (d.meals || []).length, 0) / days.length
    : 0;
  const row = (label, val) =>
    `<div class="hist-row"><span>${label}</span><span>${val}</span></div>`;
  let h = `<div class="card stat-card"><div class="stat-t">Summary</div>`;
  if (!days.length)
    h += `<div class="empty">No meals logged yet — add a day in the Meal log, or copy one over from your plan.</div>`;
  else {
    h += row("Days logged", days.length);
    h += row("Meals per day (avg)", mealsAvg.toFixed(1));
    h += row("Energy per day (avg)", known.length ? Math.round(avg("kcal")) + " kcal" : "—");
    h += row("Protein per day (avg)", known.length ? fmtNum(avg("protein")) + " g" : "—");
    h += row("Carbs per day (avg)", known.length ? fmtNum(avg("carb")) + " g" : "—");
    h += row("Fat per day (avg)", known.length ? fmtNum(avg("fat")) + " g" : "—");
  }
  h += "</div>";
  const pts = known.map((t) => ({
    x: t.d.date,
    y: Math.round(t.n.kcal),
    label: plural((t.d.meals || []).length, "meal"),
  }));
  h += `<div class="card stat-card"><div class="stat-t">Energy per logged day</div>${lineChart(pts)}</div>`;
  const weeks = {};
  known.forEach((t) => {
    const k = weekKey(t.d.date);
    weeks[k] = (weeks[k] || 0) + t.n.kcal;
  });
  const bars = Object.keys(weeks)
    .sort()
    .map((k) => ({ x: k.slice(5), y: Math.round(weeks[k]) }));
  h += `<div class="card stat-card"><div class="stat-t">Weekly energy</div>${barChart(bars)}</div>`;
  h += `<div class="card stat-card"><div class="stat-t">Log history</div>`;
  h += days.length ? historyCalendar("meal_log", logDays(days), "meal") : `<div class="empty">No days yet.</div>`;
  h += "</div>";
  return h;
}
