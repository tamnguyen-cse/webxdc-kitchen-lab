"use strict";
// ---------- pagination: long lists show one page at a time ----------
// From the sync-app-style template (2026-11-22.3), adapted to this app's globals. A page holds
// PAGE_ROWS lines of cards: List 10 records, Cards 20, Gallery 30, Auto columns × 10. render()
// pages the filtered, sorted list through paginate(tab, items), puts the pager in #pager, then
// calls fitPage(tab): it measures #cards' real column count (Auto and the phone's Gallery cap
// depend on the width) and returns true when the page size was wrong, so render() runs again.
// pageAt[tab] is the index of the page's first record, so a column change keeps that record in
// view. resetPage(tab) runs whenever the search, a filter, the sort or the shelf changes. After
// a save, set revealId = rec.id: the next paginate turns to the page holding that record.
// Arrow keys run across a page edge (shortcuts.js moveCardFocus).
const PAGE_ROWS = 10;
const pageAt = {};
const pageCols = {}; // columns last measured per tab
let revealId = "";
function pageSize(key) {
  return PAGE_ROWS * (pageCols[key] || 1);
}
function gridCols(grid) {
  const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean) : [];
  return Math.max(1, cols.length);
}
function fitPage(key) {
  const cols = gridCols(document.getElementById("cards"));
  if (cols === (pageCols[key] || 1)) return false;
  pageCols[key] = cols;
  return true;
}
function resetPage(key) {
  pageAt[key] = 0;
}
function paginate(key, list) {
  const size = pageSize(key);
  const pages = Math.max(1, Math.ceil(list.length / size));
  const at = revealId ? list.findIndex((x) => x.id === revealId) : -1;
  if (at >= 0) pageAt[key] = at;
  revealId = ""; // spent even when the record left this list (archived, filtered out)
  // the page holding the remembered first record; a delete can empty the last page
  const page = Math.min(Math.floor(Math.max(0, pageAt[key] || 0) / size), pages - 1);
  const start = page * size;
  pageAt[key] = start;
  return {
    rows: list.slice(start, start + size),
    pager: pages > 1 ? pagerHtml(key, page, pages, list.length) : "",
  };
}
// Page numbers to show: the first, the last and the current one ±1, with null for a "…" gap.
// A gap of a single page shows that page instead, since "…" would take the same room.
function pageNumbers(page, pages) {
  const keep = [];
  for (let i = 0; i < pages; i++) if (i === 0 || i === pages - 1 || Math.abs(i - page) <= 1) keep.push(i);
  const out = [];
  keep.forEach((i, n) => {
    const prev = keep[n - 1];
    if (n && i - prev === 2) out.push(prev + 1);
    else if (n && i - prev > 2) out.push(null);
    out.push(i);
  });
  return out;
}
function pagerHtml(key, page, pages, total) {
  const btn = (to, label, cls, extra) =>
    `<button type="button" class="btn ${cls}" data-pager="${key}" data-page="${to}"${extra}>${label}</button>`;
  const step = (dir, label, off) =>
    btn(page + dir, label, "pg-step", ` data-step="${dir}"` + (off ? " disabled" : ""));
  let h = '<nav class="pager" aria-label="Pages">' + step(-1, "‹ Prev", page === 0) + '<span class="pg-nums">';
  pageNumbers(page, pages).forEach((i) => {
    h +=
      i === null
        ? '<span class="pg-gap">…</span>'
        : btn(i, String(i + 1), "pg-num" + (i === page ? " on" : ""), i === page ? ' aria-current="page"' : "");
  });
  const from = page * pageSize(key) + 1;
  const to = Math.min(total, from + pageSize(key) - 1);
  return (
    h + "</span>" + step(1, "Next ›", page === pages - 1) +
    `<span class="pg-of">${from}–${to} of ${total} · page ${page + 1} of ${pages}</span></nav>`
  );
}
// Turning a page scrolls back to the top of the list; with `focus` ("first" / "last") the
// keyboard lands on that card of the new page.
function turnPage(key, page, focus) {
  pageAt[key] = page * pageSize(key);
  render();
  window.scrollTo(0, 0);
  const cards = document.querySelectorAll("#cards .card");
  const card = focus === "last" ? cards[cards.length - 1] : focus === "first" ? cards[0] : null;
  if (card) card.focus({ preventScroll: focus === "first" });
}
// A resize that changes the gallery's column count (Auto, phone rotation) re-pages it.
function bindPagers() {
  document.getElementById("pager").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pager]");
    if (b && !b.disabled) turnPage(b.dataset.pager, +b.dataset.page);
  });
  window.addEventListener("resize", () => {
    const paged = tab === "recipes" || tab === "ingredients" || isMealTab(tab);
    if (paged && gridCols(document.getElementById("cards")) !== (pageCols[tab] || 1)) render();
  });
}
// Press the list's Prev / Next — or, on Analytics, the history calendar's previous / next
// month. Returns false when the page has neither.
function pressStep(dir, focus) {
  const b = document.querySelector(`#pager [data-step="${dir}"]`);
  if (b) {
    if (!b.disabled) turnPage(b.dataset.pager, +b.dataset.page, focus);
    return true;
  }
  const m = document.querySelector(`#cards [data-cal-go="${dir}"]`);
  if (m) m.click();
  return !!m;
}
