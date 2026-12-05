"use strict";
// ---------- history calendar: dated records as a month grid, not a long list ----------
// From the sync-app-style template (2026-11-22.4); the Analytics tab's log history uses it.
// `days` = { "YYYY-MM-DD": [{ label, right, attrs }] } (label / right plain text; attrs is
// markup such as 'data-id="x"' for a click handler). historyCalendar(key, days, "meal")
// returns the month header (‹ › Today), a Monday-first grid tinted by entry count, and the
// picked day's rows. calView[key] = { month: "YYYY-MM", day: "YYYY-MM-DD" | "" | null } keeps
// the view across renders; it starts on the newest entry's month with that day picked (null:
// pick the newest day again). ← / → change month (pressStep in pagination.js).
const calView = {};
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]; // ISO weeks start Monday
function shiftMonth(ym, n) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
// The newest day in `month` that has entries, or "" — picked when the month changes.
function lastDayIn(days, month) {
  return Object.keys(days).filter((d) => d.startsWith(month + "-") && days[d].length).sort().pop() || "";
}
function calViewOf(key, days) {
  if (!calView[key]) {
    const month = (Object.keys(days).sort().pop() || today()).slice(0, 7);
    calView[key] = { month, day: lastDayIn(days, month) };
  }
  const v = calView[key];
  if (v.day === null) v.day = lastDayIn(days, v.month);
  return v;
}
// Every day is a button, so any date can be picked; only days with entries get a tint.
function calDayHtml(key, iso, rows, max, unit) {
  const d = +iso.slice(8);
  const cls = (iso === today() ? " today" : "") + (iso === calView[key].day ? " on" : "");
  const lvl = rows.length ? Math.max(1, Math.ceil((rows.length / max) * 3)) : 0; // 1–3, scaled to the busiest day
  const label = new Date(iso + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  const mark = !rows.length
    ? ""
    : rows.length > 1
      ? `<span class="cal-c">${rows.length}</span>`
      : '<span class="cal-dot"></span>';
  return (
    `<button type="button" class="cal-day${cls}" data-cal="${key}" data-cal-day="${iso}"` +
    (lvl ? ` data-lvl="${lvl}"` : "") +
    ` aria-pressed="${iso === calView[key].day}" aria-label="${esc(label + ", " + plural(rows.length, unit))}">` +
    `<span class="cal-n">${d}</span>${mark}</button>`
  );
}
function historyCalendar(key, days, unit) {
  const v = calViewOf(key, days);
  const [y, m] = v.month.split("-").map(Number);
  const inMonth = Object.keys(days).filter((d) => d.startsWith(v.month + "-") && days[d].length);
  const total = inMonth.reduce((n, d) => n + days[d].length, 0);
  const max = Math.max(3, ...inMonth.map((d) => days[d].length)); // ≥ 3: a month of 1-a-day stays light
  const go = (to, label, text) =>
    `<button type="button" class="icon-btn" data-cal="${key}" data-cal-go="${to}" aria-label="${label}"` +
    ` title="${label} (${to < 0 ? "←" : "→"})">${text}</button>`;
  const title = new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  let h =
    '<div class="cal"><div class="cal-main"><div class="cal-head">' + go(-1, "Previous month", "‹") +
    `<div class="cal-title">${title}</div>` + go(1, "Next month", "›") +
    `<button type="button" class="btn ghost sm" data-cal="${key}" data-cal-go="0">Today</button></div>` +
    '<div class="cal-sum">' +
    (total ? plural(total, unit) + " on " + plural(inMonth.length, "day") : `No ${unit}s this month`) +
    '</div><div class="cal-grid">' + WEEKDAYS.map((w) => `<span class="cal-wd">${w}</span>`).join("");
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  for (let i = 0; i < lead; i++) h += '<span class="cal-pad"></span>';
  const count = new Date(y, m, 0).getDate();
  for (let d = 1; d <= count; d++) {
    const iso = v.month + "-" + String(d).padStart(2, "0");
    h += calDayHtml(key, iso, days[iso] || [], max, unit);
  }
  return h + '</div></div><div class="cal-side">' + calDayList(v.day, days[v.day] || [], unit) + "</div></div>";
}
function calDayList(iso, rows, unit) {
  if (!iso) return `<div class="cal-pick">Pick a day to see its ${unit}s.</div>`;
  const when = new Date(iso + "T12:00").toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
  if (!rows.length) return `<div class="cal-pick">No ${unit}s on ${esc(when)}.</div>`;
  let h = `<div class="hist-h">${esc(when)} · ${plural(rows.length, unit)}</div>`;
  rows.forEach((r) => {
    h +=
      `<div class="hist-row"${r.attrs ? ' tabindex="0" ' + r.attrs : ""}><span>${esc(r.label)}</span>` +
      `<span>${esc(r.right || "")}</span></div>`;
  });
  return h;
}
// Month arrows, Today and day buttons update only the calendar in place, keeping the
// rest of Analytics mounted and focus on the same control so the keyboard can keep stepping.
function bindCalendars() {
  document.getElementById("cards").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cal]");
    const v = b && calView[b.dataset.cal];
    if (!v) return;
    const cal = b.closest(".cal");
    const days = logDays([...S.meal_log].sort((a, b) => String(a.date).localeCompare(String(b.date))));
    if (b.dataset.calDay) {
      v.day = v.day === b.dataset.calDay ? "" : b.dataset.calDay;
      if (!cal) return render();
      cal.querySelectorAll("[data-cal-day]").forEach((btn) => {
        const on = btn.dataset.calDay === v.day;
        btn.classList.toggle("on", on);
        btn.setAttribute("aria-pressed", String(on));
      });
      const side = cal.querySelector(".cal-side");
      if (side) side.innerHTML = calDayList(v.day, days[v.day] || [], "meal");
      return;
    }
    v.month = b.dataset.calGo === "0" ? today().slice(0, 7) : shiftMonth(v.month, +b.dataset.calGo);
    v.day = null; // calViewOf picks the new month's newest day on the next render
    const sel = `[data-cal-go="${b.dataset.calGo}"]`;
    if (cal) cal.replaceWith(htmlToEl(historyCalendar(b.dataset.cal, days, "meal")));
    else render();
    document.querySelector(`#cards [data-cal="${b.dataset.cal}"]${sel}`)?.focus();
  });
}
