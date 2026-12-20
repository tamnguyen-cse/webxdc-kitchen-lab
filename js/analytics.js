"use strict";
// Kitchen Lab — Analytics tab: SVG charts, summary averages and Prism history calendar.
function lineChart(pts) {
  if (!pts.length) return '<div class="empty">No data yet.</div>';
  const W = 560;
  const H = 178;
  const pad = 32;
  const ys = pts.map((p) => p.y);
  const max = Math.max(...ys, 1);
  const min = Math.min(...ys, 0);
  const X = (i) =>
    pad + (pts.length === 1 ? (W - 2 * pad) / 2 : (i * (W - 2 * pad)) / (pts.length - 1));
  const Y = (y) => H - pad - ((y - min) * (H - 2 * pad)) / (max - min || 1);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%">`;
  s += `<line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}"/>`;
  s += `<text x="4" y="${Y(max) + 4}" font-size="10">${max}</text>`;
  s += `<text x="4" y="${Y(min) + 4}" font-size="10">${min}</text>`;
  s += `<polyline points="${pts.map((p, i) => X(i) + "," + Y(p.y)).join(" ")}" fill="none" stroke-width="2"/>`;
  pts.forEach((p, i) => {
    s += `<circle cx="${X(i)}" cy="${Y(p.y)}" r="3"><title>${esc(p.x)} · ${esc(p.label)}: ${p.y}</title></circle>`;
  });
  const step = Math.ceil(pts.length / 10);
  pts.forEach((p, i) => {
    if (pts.length <= 10 || i % step === 0)
      s += `<text x="${X(i)}" y="${H - pad + 14}" font-size="9" text-anchor="middle">${esc(p.x.slice(5))}</text>`;
  });
  return `<div class="svg-wrap">${s}</svg></div>`;
}

function barChart(bars) {
  if (!bars.length) return '<div class="empty">No data yet.</div>';
  const W = 560;
  const H = 178;
  const pad = 32;
  const max = Math.max(...bars.map((b) => b.y), 1);
  const bw = Math.min((W - 2 * pad) / bars.length, 96);
  const x0 = pad + (W - 2 * pad - bw * bars.length) / 2;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%">`;
  s += `<line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}"/>`;
  bars.forEach((b, i) => {
    const bh = (b.y * (H - 2 * pad)) / max;
    s += `<rect x="${x0 + i * bw + 3}" y="${H - pad - bh}" width="${bw - 6}" height="${bh}" rx="3"><title>${esc(b.x)}: ${b.y}</title></rect>`;
    s += `<text x="${x0 + i * bw + bw / 2}" y="${H - pad + 14}" font-size="9" text-anchor="middle">${esc(b.x)}</text>`;
  });
  return `<div class="svg-wrap">${s}</svg></div>`;
}

function logDays(days) {
  const out = {};
  days.forEach((d) => {
    (d.meals || []).forEach((m) => {
      if (!m || (!m.recipe && !m.slot)) return;
      const e = m.recipe ? mealEntryNutrition(m) : null;
      (out[d.date] = out[d.date] || []).push({
        label: [m.slot, m.recipe].filter(Boolean).join(": "),
        right: e ? `≈ ${Math.round(e.kcal)} kcal` : "no nutrition info",
        attrs: `data-log-id="${esc(d.id)}"`,
      });
    });
  });
  return out;
}

function renderAnalytics() {
  const days = [...P.state.meal_log].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const totals = days.map((d) => ({ d, n: mealDayNutrition(d.meals) }));
  const known = totals.filter((t) => t.n.known);
  const avg = (f) => (known.length ? known.reduce((a, t) => a + t.n[f], 0) / known.length : 0);
  const mealsAvg = days.length
    ? days.reduce((a, d) => a + (d.meals || []).length, 0) / days.length
    : 0;
  const row = (label, val) => `<div class="hist-row"><span>${label}</span><span>${val}</span></div>`;
  let h = `<div class="card stat-card"><div class="stat-t">Summary</div>`;
  if (!days.length) {
    h += `<div class="empty">No meals logged yet — add a day in the Meal log, or copy one over from your plan.</div>`;
  } else {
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
    label: P.plural((t.d.meals || []).length, "meal"),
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
  h += days.length
    ? P.historyCalendar("meal_log", logDays(days), "meal")
    : `<div class="empty">No days yet.</div>`;
  h += "</div>";
  P.$("#sec-analytics").innerHTML = h;
}

function bindAnalytics() {
  P.$("#sec-analytics").addEventListener("click", (e) => {
    const row = e.target.closest("[data-log-id]");
    if (row) P.open("view", { col: "meal_log", id: row.dataset.logId });
  });
  P.$("#sec-analytics").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const row = e.target.closest("[data-log-id]");
    if (row) P.open("view", { col: "meal_log", id: row.dataset.logId });
  });
}
