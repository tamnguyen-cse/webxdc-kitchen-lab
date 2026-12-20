"use strict";
// Kitchen Lab — list tabs (Recipes, Ingredients, Meal plan, Meal log): filters, cards, favorites, delete.
const LIST_TABS = ["recipes", "ingredients", "meal_plan", "meal_log"];
const TAB_VIEW = {
  recipes: { q: "", cat: "", tag: "", fav: false, sort: "name", shelf: false },
  ingredients: { q: "", cat: "", tag: "", sort: "name", shelf: false },
  meal_plan: { q: "", sort: "name", shelf: false },
  meal_log: { q: "", sort: "name", shelf: false },
};

function tabSummary(tabId) {
  if (tabId === "recipes") {
    const recs = P.live(P.state.recipes);
    const favs = recs.filter((r) => r.favorite).length;
    const cuisines = new Set(recs.map((r) => r.cuisine).filter(Boolean)).size;
    return [P.plural(recs.length, "recipe"), P.plural(favs, "favorite"), P.plural(cuisines, "cuisine")]
      .join(" · ");
  }
  if (tabId === "ingredients") {
    const ings = P.live(P.state.ingredients);
    const priced = ings.filter((i) => stdPrice(i) != null).length;
    return `${P.plural(ings.length, "ingredient")} · ${priced} priced`;
  }
  if (isMealTab(tabId)) {
    const days = P.live(P.state[tabId])
      .map((d) => String(d.date || ""))
      .filter(Boolean)
      .sort();
    if (!days.length) return tabId === "meal_plan" ? "Plan days ahead" : "What you actually ate";
    if (tabId === "meal_plan") {
      const next = days.find((d) => d >= P.today());
      return P.plural(days.length, "planned day") + (next ? ` · next ${next}` : "");
    }
    return `${P.plural(days.length, "logged day")} · last ${days[days.length - 1]}`;
  }
  const days = P.state.meal_log
    .map((d) => String(d.date || ""))
    .filter(Boolean)
    .sort();
  return days.length
    ? `${P.plural(days.length, "logged day")} · since ${days[0]}`
    : "Nutrition across logged meals";
}

function visibleItems(tabId) {
  const v = TAB_VIEW[tabId];
  const q = v.q.trim().toLowerCase();
  const listTab = tabId === "recipes" || tabId === "ingredients";
  const cat = listTab ? v.cat : "";
  const tag = listTab ? v.tag : "";
  const favOnly = tabId === "recipes" && v.fav;
  const items = P.state[tabId].filter((x) => {
    if (!!x.archived !== !!v.shelf) return false;
    const hay = (
      x.name +
      " " +
      (x.notes || "") +
      " " +
      (x.tags || []).join(" ") +
      " " +
      (x.cuisine || "") +
      " " +
      (x.category || "") +
      " " +
      (isMealTab(tabId)
        ? (x.meals || []).map((m) => `${m.slot} ${m.recipe} ${m.note}`).join(" ")
        : "")
    ).toLowerCase();
    return (
      (!q || hay.includes(q)) &&
      (!cat || (tabId === "ingredients" ? x.category === cat : x.cuisine === cat)) &&
      (!tag || (x.tags || []).includes(tag)) &&
      (!favOnly || x.favorite)
    );
  });
  items.sort(
    (a, b) =>
      !!b.favorite - !!a.favorite ||
      (v.sort === "name"
        ? (a.name || "").localeCompare(b.name || "")
        : String(b[v.sort] || "").localeCompare(String(a[v.sort] || ""))),
  );
  return items;
}

function favBtnHtml(x) {
  const label = x.favorite ? "Remove from favorites" : "Add to favorites";
  return (
    `<button type="button" class="card-fav${x.favorite ? " on" : ""}" tabindex="-1" ` +
    `data-fav="${esc(x.id)}" title="${label} (F)" aria-label="${label}" ` +
    `aria-pressed="${!!x.favorite}">${x.favorite ? "★" : "☆"}</button>`
  );
}

function cardHtml(tabId, x) {
  const lines = [];
  const delBtn =
    `<button type="button" class="iconbtn row-del" tabindex="-1" data-del="${esc(x.id)}" ` +
    `title="${x.archived ? "Delete forever" : "Delete"}" aria-label="Delete">✕</button>`;
  if (isMealTab(tabId)) {
    const nn = mealDayNutrition(x.meals || []);
    const n = (x.meals || []).filter((m) => m.recipe || m.slot).length;
    const head = [P.plural(n, "meal"), nn.known ? "≈ " + Math.round(nn.kcal) + " kcal" : ""]
      .filter(Boolean)
      .join(" · ");
    if (n || nn.known) lines.push(`<div class="card-line">${esc(head)}</div>`);
    (x.meals || []).forEach((m) => {
      if (!m.recipe && !m.slot) return;
      lines.push(
        `<div class="row-notes">${esc([m.slot, m.recipe].filter(Boolean).join(": "))}</div>`,
      );
    });
    if (nn.missing) lines.push(`<div class="card-line dim">${nn.missing} without nutrition info</div>`);
    lines.push(
      `<div class="card-line dim card-dates"><span>Created ${esc(x.created || "—")}</span>` +
        `<span>Updated ${esc(x.updated || x.created || "—")}</span></div>`,
    );
    if (x.archived) lines.push(`<div class="card-line dim">Archived ${esc(x.archived)}</div>`);
    return (
      `<div class="card rowcard" tabindex="0" data-rec="${esc(x.id)}" data-col="${tabId}">` +
      delBtn +
      `<div class="row-name">${esc(x.name) || '<span class="hint">Untitled</span>'}</div>` +
      lines.join("") +
      `</div>`
    );
  }
  const kind = tabId === "ingredients" ? x.category : x.cuisine;
  if (kind) lines.push(`<div>${optPill(tabId, kind)}</div>`);
  if (tabId === "ingredients") {
    const sp = stdPrice(x);
    const line = sp != null ? `${eur(sp)} / ${unitBase(x.unit)}` : x.unit || "";
    if (line) lines.push(`<div class="card-line">${esc(line)}</div>`);
  } else {
    const time = [
      x.servings ? P.plural(+x.servings, "serving") : "",
      x.time ? `${x.time.prep_min || 0} min prep` : "",
      x.time ? `${x.time.cook_min || 0} min cook` : "",
    ].filter(Boolean);
    if (time.length) lines.push(`<div class="card-line">${esc(time.join(" · "))}</div>`);
    const counts = [
      P.plural((x.ingredients || []).length, "ingredient"),
      P.plural((x.steps || []).length, "step"),
    ];
    if ((x.experiment_log || []).length)
      counts.push(P.plural(x.experiment_log.length, "experiment"));
    lines.push(`<div class="card-line">${counts.join(" · ")}</div>`);
  }
  if (x.notes) lines.push(`<div class="row-notes">${esc(x.notes)}</div>`);
  if ((x.tags || []).length)
    lines.push(`<div class="pills">${x.tags.map((t) => pill(t)).join("")}</div>`);
  lines.push(
    `<div class="card-line dim card-dates"><span>Created ${esc(x.created || "—")}</span>` +
      `<span>Updated ${esc(x.updated || x.created || "—")}</span></div>`,
  );
  if (x.archived) lines.push(`<div class="card-line dim">Archived ${esc(x.archived)}</div>`);
  return (
    `<div class="card rowcard" tabindex="0" data-rec="${esc(x.id)}" data-col="${tabId}">` +
    delBtn +
    (tabId === "recipes" && !x.archived ? favBtnHtml(x) : "") +
    `<div class="row-name${tabId === "recipes" ? " has-fav" : ""}">${esc(x.name) || '<span class="hint">Untitled</span>'}</div>` +
    lines.join("") +
    `</div>`
  );
}

function renderListCards(tabId) {
  const sec = P.$("#sec-" + tabId);
  const v = TAB_VIEW[tabId];
  const items = visibleItems(tabId);
  if (!items.length) {
    const empty = v.q.trim()
      ? `Nothing matches “${esc(v.q)}”.`
      : v.shelf
        ? "Nothing archived."
        : "No entries. Click New, or open Settings (gear, top right) to restore a backup.";
    sec.innerHTML = `<div class="card empty">${empty}</div>`;
    return;
  }
  const { rows, pager } = P.paginate(tabId, items);
  sec.innerHTML = P.grid(tabId, rows.map((x) => cardHtml(tabId, x)).join("")) + pager;
  if (P.fitPage(tabId, sec.querySelector(".grid"))) renderListCards(tabId);
}

function renderListTab(tabId) {
  const v = TAB_VIEW[tabId];
  const meal = isMealTab(tabId);
  let filters = "";
  if (!meal) {
    const used = P.state[tabId]
      .map((x) => (tabId === "ingredients" ? x.category : x.cuisine))
      .filter(Boolean);
    const cats = [...new Set([...optNames(optKindOf(tabId)), ...used])].sort();
    if (v.cat && !cats.includes(v.cat)) v.cat = "";
    filters +=
      `<select id="f-cat" aria-label="${tabId === "ingredients" ? "Category" : "Cuisine"}">` +
      `<option value="">All ${tabId === "ingredients" ? "categories" : "cuisines"}</option>` +
      cats.map((c) => `<option value="${esc(c)}"${c === v.cat ? " selected" : ""}>${esc(c)}</option>`).join("") +
      `</select>`;
    const tags = [...new Set(P.state[tabId].flatMap((x) => x.tags || []))].sort();
    if (v.tag && !tags.includes(v.tag)) v.tag = "";
    filters +=
      `<select id="f-tag" aria-label="Tag"><option value="">All tags</option>` +
      tags.map((t) => `<option value="${esc(t)}"${t === v.tag ? " selected" : ""}>${esc(t)}</option>`).join("") +
      `</select>`;
  }
  if (tabId === "recipes") {
    filters +=
      `<select id="f-fav" title="Favorite recipes only" aria-label="Favorites">` +
      `<option value=""${v.fav ? "" : " selected"}>All recipes</option>` +
      `<option value="1"${v.fav ? " selected" : ""}>★ Favorites</option></select>`;
  }
  filters +=
    `<select id="f-sort" aria-label="Sort">` +
    `<option value="name"${v.sort === "name" ? " selected" : ""}>Sort: name</option>` +
    `<option value="updated"${v.sort === "updated" ? " selected" : ""}>Sort: last updated</option>` +
    `<option value="created"${v.sort === "created" ? " selected" : ""}>Sort: created</option></select>` +
    P.shelfSelect(P.state[tabId], v.shelf) +
    P.colsSelect();
  P.setTools(
    `<input id="q" class="q" type="search" placeholder="Search…" title="Search (/)" value="${esc(v.q)}">` +
      `<div class="filters">${filters}</div>` +
      (v.shelf ? "" : `<button class="btn primary" id="btn-add" data-act="new">New</button>`),
  );
  renderListCards(tabId);
}

function toggleFav(id) {
  const r = P.byId("recipes", id);
  if (!r || r.archived) return;
  if (r.favorite) delete r.favorite;
  else r.favorite = true;
  P.save();
  P.render();
  if (!P.dialog()) {
    const card = P.$(`#sec-recipes .rowcard[data-rec="${id}"]`);
    if (card && document.activeElement === document.body) card.focus();
  }
}

async function deleteItem(col, id) {
  const it = P.byId(col, id);
  if (!it) return false;
  const uses = it.archived ? "" : usesOf(col, it);
  const lead = uses ? `"${it.name}" is used by ${uses}.` : `Delete "${it.name}"?`;
  const pick = it.archived
    ? (await P.ask(`Delete "${it.name}" forever? This cannot be undone.`, "Delete forever", true)) &&
      "delete"
    : await P.choose(
        lead +
          "\n\nArchive it to hide it from lists and pickers while keeping its history — " +
          "or delete it. Deleting cannot be undone.",
        [
          ["", "Cancel", ""],
          ["delete", "Delete", "danger"],
          ["archive", "Archive", "primary"],
        ],
      );
  if (pick === "archive") {
    P.setArchived(it, true);
    return true;
  }
  if (pick !== "delete") return false;
  P.state[col] = P.state[col].filter((x) => x.id !== id);
  P.save();
  if (P.dialog()) P.close();
  else P.render();
  return true;
}

function bindListTabs() {
  const tools = P.$("#tab-tools");
  tools.addEventListener("input", (e) => {
    if (e.target.id !== "q") return;
    const t = P.ui.tab;
    if (!TAB_VIEW[t]) return;
    TAB_VIEW[t].q = e.target.value;
    P.resetPage(t);
    renderListCards(t);
  });
  tools.addEventListener("change", (e) => {
    const t = P.ui.tab;
    const v = TAB_VIEW[t];
    if (!v) return;
    if (e.target.id === "f-cat") v.cat = e.target.value;
    else if (e.target.id === "f-tag") v.tag = e.target.value;
    else if (e.target.id === "f-fav") v.fav = e.target.value === "1";
    else if (e.target.id === "f-sort") v.sort = e.target.value;
    else if (e.target.id === "shelf") v.shelf = !!e.target.value;
    else return;
    P.resetPage(t);
    P.render();
  });
  tools.addEventListener("click", (e) => {
    if (e.target.closest("#btn-add") && LIST_TABS.includes(P.ui.tab)) openEditor(P.ui.tab, null);
  });
  LIST_TABS.forEach((tabId) => {
    P.$("#sec-" + tabId).addEventListener("click", (e) => {
      const del = e.target.closest("[data-del]");
      if (del) return deleteItem(tabId, del.dataset.del);
      const fav = e.target.closest("[data-fav]");
      if (fav) return toggleFav(fav.dataset.fav);
      if (e.target.closest("a")) return;
      const row = e.target.closest("[data-rec]");
      if (row) P.open("view", { col: tabId, id: row.dataset.rec });
    });
  });
}
