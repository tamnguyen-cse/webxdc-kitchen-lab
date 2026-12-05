"use strict";
// ---------- render ----------
const PAGES = {
  recipes: "Recipes",
  ingredients: "Ingredients",
  meal_plan: "Meal plan",
  meal_log: "Meal log",
  analytics: "Analytics",
  settings: "Settings",
};
// Each tab's heading tile has its own colour (a pill colour class, so both themes are covered).
const PAGE_TINT = {
  recipes: "orange",
  ingredients: "green",
  meal_plan: "blue",
  meal_log: "pink",
  analytics: "purple",
  settings: "gray",
};
// The line under the page title: a short live summary of the tab.
function pageSummary() {
  if (tab === "recipes") {
    const recs = live(S.recipes);
    const favs = recs.filter((r) => r.favorite).length;
    const cuisines = new Set(recs.map((r) => r.cuisine).filter(Boolean)).size;
    return [plural(recs.length, "recipe"), plural(favs, "favorite"), plural(cuisines, "cuisine")]
      .join(" · ");
  }
  if (tab === "ingredients") {
    const ings = live(S.ingredients);
    const priced = ings.filter((i) => stdPrice(i) != null).length;
    return `${plural(ings.length, "ingredient")} · ${priced} priced`;
  }
  if (isMealTab(tab)) {
    const days = live(S[tab]).map((d) => String(d.date || "")).filter(Boolean).sort();
    if (!days.length) return tab === "meal_plan" ? "Plan days ahead" : "What you actually ate";
    if (tab === "meal_plan") {
      const next = days.find((d) => d >= today());
      return plural(days.length, "planned day") + (next ? ` · next ${next}` : "");
    }
    return `${plural(days.length, "logged day")} · last ${days[days.length - 1]}`;
  }
  if (tab === "analytics") {
    const days = S.meal_log.map((d) => String(d.date || "")).filter(Boolean).sort();
    return days.length
      ? `${plural(days.length, "logged day")} · since ${days[0]}`
      : "Nutrition across logged meals";
  }
  return "Theme, cuisines, categories, data and about";
}
let shownTab = "";
let lastWinY = 0; // window.scrollY the top bar last reacted to (bindBarScroll)
function render() {
  if (tab !== shownTab) {
    shownTab = tab;
    document.querySelector(".topbar")?.classList.remove("bar-hide");
    document.querySelector(".tabs")?.classList.remove("bar-compact");
    lastWinY = Math.max(0, window.scrollY);
  }
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.dataset.tab === tab));
  const title = PAGES[tab];
  const isSettings = tab === "settings";
  const isStats = tab === "analytics";
  // the page heading shows the same line icon as the active tab (Settings: the gear button's)
  const tabIcon = document.querySelector(
    isSettings ? "#settings-btn svg" : `.tab[data-tab="${tab}"] .tab-ic svg`,
  );
  document.getElementById("settings-btn").classList.toggle("on", isSettings);
  const icon = document.getElementById("page-icon");
  icon.replaceChildren(tabIcon.cloneNode(true));
  icon.className = `page-icon c-${PAGE_TINT[tab] || "gray"}`;
  document.getElementById("page-title").textContent = title;
  document.getElementById("page-sub").textContent = pageSummary();
  document.getElementById("crumb-page").textContent = title;
  // Settings holds the cuisine / category lists and the Data / About lists; Analytics renders
  // its own stat cards. Neither needs the toolbar (search / filters belong to the list tabs).
  document.querySelector(".toolbar").hidden = isSettings || isStats;
  document.getElementById("cards").hidden = isSettings;
  document.getElementById("pager").innerHTML = ""; // only the list tabs page (below)
  document.getElementById("settings-panel").hidden = !isSettings;
  if (isSettings) return renderSettings();
  const statsEl = document.getElementById("cards");
  if (isStats) {
    statsEl.innerHTML = analyticsHtml();
    return;
  }
  paintShelf();
  const fc = document.getElementById("f-cat");
  const ft = document.getElementById("f-tag");
  const meal = isMealTab(tab);
  fc.hidden = ft.hidden = meal;
  document.getElementById("f-fav").hidden = tab !== "recipes";
  if (!meal) {
    // canonical values first, plus any legacy values that only exist in the data
    const used = S[tab].map((x) => (tab === "ingredients" ? x.category : x.cuisine)).filter(Boolean);
    const cats = [...new Set([...optNames(optKindOf(tab)), ...used])].sort();
    const cur = fc.value;
    fc.innerHTML =
      '<option value="">All ' +
      (tab === "ingredients" ? "categories" : "cuisines") +
      "</option>" +
      cats.map((c) => `<option${c === cur ? " selected" : ""}>${esc(c)}</option>`).join("");
    const tags = [...new Set(S[tab].flatMap((x) => x.tags || []))].sort();
    const curT = ft.value;
    ft.innerHTML =
      '<option value="">All tags</option>' +
      tags.map((t) => `<option${t === curT ? " selected" : ""}>${esc(t)}</option>`).join("");
  }

  renderCards();
}
function renderCards() {
  const items = visible(),
    g = document.getElementById("cards");
  if (!items.length) {
    g.innerHTML = shelf[tab]
      ? '<div class="empty">Nothing archived.</div>'
      : '<div class="empty">No entries. Click New, or open Settings (gear, top right) to restore a backup.</div>';
    document.getElementById("pager").innerHTML = "";
    return;
  }
  const { rows, pager } = paginate(tab, items);
  g.innerHTML = rows.map(cardHtml).join("");
  document.getElementById("pager").innerHTML = pager;
  if (fitPage(tab)) renderCards(); // the page size follows the gallery's real column count
}
// Notion gallery card: title, then one property per line, no labels.
function cardHtml(x) {
  const lines = [];
  if (isMealTab(tab)) {
    const nn = mealDayNutrition(x.meals || []);
    const n = (x.meals || []).filter((m) => m.recipe || m.slot).length;
    const head = [plural(n, "meal"), nn.known ? "≈ " + Math.round(nn.kcal) + " kcal" : ""]
      .filter(Boolean)
      .join(" · ");
    if (n || nn.known) lines.push(`<div class="card-line">${esc(head)}</div>`);
    (x.meals || []).forEach((m) => {
      if (!m.recipe && !m.slot) return;
      lines.push(
        `<div class="card-line card-notes">${esc([m.slot, m.recipe].filter(Boolean).join(": "))}</div>`,
      );
    });
    if (nn.missing)
      lines.push(`<div class="card-line dim">${nn.missing} without nutrition info</div>`);
    lines.push(
      `<div class="card-line dim card-dates"><span>Created ${esc(x.created || "—")}</span><span>Updated ${esc(x.updated || x.created || "—")}</span></div>`,
    );
    if (x.archived) lines.push(`<div class="card-line dim">Archived ${esc(x.archived)}</div>`);
    return `<div class="card" tabindex="0" role="button" data-id="${x.id}" onclick="showDetail('${x.id}')">
    <button type="button" class="card-x" tabindex="-1" title="${x.archived ? "Delete forever" : "Delete"}" aria-label="Delete"
      onclick="event.stopPropagation();delItem('${x.id}')">✕</button>
    <div class="card-title">${esc(x.name) || '<span class="dim">Untitled</span>'}</div>
    ${lines.join("\n    ")}
  </div>`;
  }
  const kind = tab === "ingredients" ? x.category : x.cuisine;
  if (kind) lines.push(`<div>${optPill(tab, kind)}</div>`);
  if (tab === "ingredients") {
    const sp = stdPrice(x);
    const line = sp != null ? `${eur(sp)} / ${unitBase(x.unit)}` : x.unit || "";
    if (line) lines.push(`<div class="card-line">${esc(line)}</div>`);
  } else {
    const time = [
      x.servings ? plural(+x.servings, "serving") : "",
      x.time ? `${x.time.prep_min || 0} min prep` : "",
      x.time ? `${x.time.cook_min || 0} min cook` : "",
    ].filter(Boolean);
    if (time.length) lines.push(`<div class="card-line">${esc(time.join(" · "))}</div>`);
    const counts = [
      plural((x.ingredients || []).length, "ingredient"),
      plural((x.steps || []).length, "step"),
    ];
    if ((x.experiment_log || []).length)
      counts.push(plural(x.experiment_log.length, "experiment"));
    lines.push(`<div class="card-line">${counts.join(" · ")}</div>`);
  }
  if (x.notes) lines.push(`<div class="card-line card-notes">${esc(x.notes)}</div>`);
  if ((x.tags || []).length)
    lines.push(`<div class="pills">${x.tags.map((t) => pill(t)).join("")}</div>`);
  lines.push(
    `<div class="card-line dim card-dates"><span>Created ${esc(x.created || "—")}</span><span>Updated ${esc(x.updated || x.created || "—")}</span></div>`,
  );
  if (x.archived) lines.push(`<div class="card-line dim">Archived ${esc(x.archived)}</div>`);
  return `<div class="card" tabindex="0" role="button" data-id="${x.id}" onclick="showDetail('${x.id}')">
    <button type="button" class="card-x" tabindex="-1" title="${x.archived ? "Delete forever" : "Delete"}" aria-label="Delete"
      onclick="event.stopPropagation();delItem('${x.id}')">✕</button>
    ${tab === "recipes" && !x.archived ? favBtn(x) : ""}
    <div class="card-title${tab === "recipes" ? " has-fav" : ""}">${esc(x.name) || '<span class="dim">Untitled</span>'}</div>
    ${lines.join("")}
  </div>`;
}
// Favorite: `favorite: true` on a recipe. Toggling it is not an edit, so `updated` stays.
function favBtn(x) {
  const label = x.favorite ? "Remove from favorites" : "Add to favorites";
  return `<button type="button" class="card-fav${x.favorite ? " on" : ""}" tabindex="-1"
      title="${label} (F)" aria-label="${label}" aria-pressed="${!!x.favorite}"
      onclick="event.stopPropagation();toggleFav('${x.id}')">${x.favorite ? "★" : "☆"}</button>`;
}
window.toggleFav = (id) => {
  const r = S.recipes.find((it) => it.id === id);
  if (!r || r.archived) return;
  if (r.favorite) delete r.favorite;
  else r.favorite = true;
  save();
  render();
  if (document.getElementById("detaildlg").open && detailId === id) paintDetail(r);
  const card = document.querySelector(`#cards .card[data-id="${id}"]`);
  if (card && document.activeElement === document.body) card.focus();
};
