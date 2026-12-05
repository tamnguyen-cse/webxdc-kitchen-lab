"use strict";
// ---------- detail popup ----------
const EMPTY = '<span class="dim">Empty</span>';
// Line icons for property rows, drawn like the text glyphs beside them (grey, one weight).
// Static rows in index.html name theirs with <i data-ic="…">, filled in by paintIcons().
const svgIc = (d) =>
  `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" ` +
  `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  prep: svgIc('<circle cx="8" cy="9" r="5.2"/><path d="M8 9V6.4M6.4 2h3.2M8 2v1.8"/>'),
  cook: svgIc(
    '<path d="M8 14.5c-2.5 0-4.4-1.8-4.4-4.2 0-2.7 2.1-3.9 2.6-6.8 1.6 1 2.5 2.6 2.5 4 .6-.4 1-1.2 1.1-2 1.6 1.2 2.8 2.9 2.8 4.8 0 2.4-1.9 4.2-4.6 4.2z"/>',
  ),
  nutrition: svgIc(
    '<path d="M8 5.2C7 4.2 3.5 3.9 3.5 7.6c0 3.2 2 6.4 3.3 6.4.5 0 .8-.3 1.2-.3s.7.3 1.2.3c1.3 0 3.3-3.2 3.3-6.4 0-3.7-3.5-3.4-4.5-2.4zM8 5.2c0-1.5.6-2.6 2-3.2"/>',
  ),
  serving: svgIc('<circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="3"/>'),
  protein: svgIc('<path d="M8 2c2.5 0 4.5 3.6 4.5 6.6a4.5 4.5 0 0 1-9 0C3.5 5.6 5.5 2 8 2z"/>'),
  carb: svgIc(
    '<path d="M8 14.5V5M8 7.5C6.4 7.2 5.4 6.1 5.4 4.4 7 4.6 8 5.7 8 7.5zm0 0c1.6-.3 2.6-1.4 2.6-3.1C9 4.6 8 5.7 8 7.5zm0 3.5c-1.6-.3-2.6-1.4-2.6-3.1C7 8.1 8 9.2 8 11zm0 0c1.6-.3 2.6-1.4 2.6-3.1C9 8.1 8 9.2 8 11zM8 5V2"/>',
  ),
  fat: svgIc('<path d="M8 2.2c2.4 3 4 5.1 4 7.4a4 4 0 0 1-8 0c0-2.3 1.6-4.4 4-7.4z"/>'),
  image: svgIc(
    '<rect x="1.8" y="4.5" width="12.4" height="9" rx="1.6"/><circle cx="8" cy="9" r="2.3"/><path d="M5.6 4.5l1-2h2.8l1 2"/>',
  ),
};
function paintIcons(root) {
  root.querySelectorAll("i[data-ic]").forEach((el) => (el.innerHTML = IC[el.dataset.ic] || ""));
}
// "↗ youtube.com" for a reference URL; anything that is not a web address shows as plain text.
function refLink(url) {
  const u = String(url || "").trim();
  if (!u) return "";
  let host = "";
  try {
    const parsed = new URL(u);
    if (parsed.protocol === "http:" || parsed.protocol === "https:")
      host = parsed.hostname.replace(/^www\./, "");
  } catch (e) {
    /* not a URL: shown as text below */
  }
  return host
    ? `<a class="ref-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(u)}">↗ ${esc(host)}</a>`
    : esc(u);
}
const prop = (icon, label, value) =>
  `<div class="prop"><div class="prop-k"><i>${icon}</i>${label}</div><div class="prop-v">${value || EMPTY}</div></div>`;
function detailProps(x) {
  const tags = (x.tags || []).length
    ? `<span class="pills">${x.tags.map((t) => pill(t)).join("")}</span>`
    : "";
  const rows = [];
  if (isMealTab(tab)) {
    const nn = mealDayNutrition(x.meals);
    rows.push(
      prop(IC.serving, "Meals", x.meals && x.meals.length ? plural(x.meals.length, "meal") : ""),
      prop(
        IC.nutrition,
        "Nutrition",
        nn.known
          ? `${fmtMacros(nn)} · ≈ ${Math.round(nn.kcal)} kcal` +
              (nn.missing ? ` <span class="dim">(${nn.missing} without nutrition info)</span>` : "")
          : "",
      ),
    );
  } else if (tab === "ingredients") {
    const sp = stdPrice(x);
    const rawSp = parseFloat(x.std_price);
    const spText =
      sp != null
        ? `${eur(sp)} / ${unitBase(x.unit)}`
        : rawSp > 0
          ? `${eur(rawSp)} <span class="dim">(select l, kg or pcs)</span>`
          : "";
    rows.push(
      prop("▾", "Category", x.category && optPill(tab, x.category)),
      prop("▾", "Unit", x.unit && esc(x.unit)),
      prop("€", "Standard price", spText),
      prop(
        IC.nutrition,
        "Nutrition",
        hasNutrition(x.nutrition)
          ? `${fmtMacros(x.nutrition)} · ≈ ${Math.round(kcalOf(x.nutrition))} kcal ` +
              `<span class="dim">${nutrBasisLabel(x)}</span>`
          : "",
      ),
    );
  } else {
    const { tot, missing } = recipeTotals(x.ingredients);
    const miss = missing ? ` <span class="dim">(${missing} without price info)</span>` : "";
    const nn = recipeNutrition(x.ingredients);
    const nmiss = nn.missing
      ? ` <span class="dim">(${nn.missing} without nutrition info)</span>`
      : "";
    const serv = parseFloat(x.servings);
    const perServ =
      nn.known && serv > 0 && serv !== 1
        ? ` <span class="dim">(≈ ${Math.round(nn.kcal / serv)} kcal / serving)</span>`
        : "";
    // derived from the rows and the ingredients' current price / nutrition; ↻ recomputes them
    const refresh =
      `<button type="button" class="icon-btn mini" id="detail-refresh" ` +
      `title="Recompute total price and nutrition" aria-label="Recompute total price and nutrition">↻</button>`;
    rows.push(
      prop("▾", "Cuisine", x.cuisine && optPill(tab, x.cuisine)),
      prop("#", "Servings", x.servings && esc(x.servings)),
      prop(IC.prep, "Prep", x.time && `${esc(x.time.prep_min || 0)} min`),
      prop(IC.cook, "Cook", x.time && `${esc(x.time.cook_min || 0)} min`),
      prop("€", "Total price", `<span>${eur(tot) + miss}</span>${x.archived ? "" : refresh}`),
      prop(IC.nutrition, "Nutrition", nn.known ? fmtNutrLine(nn) + perServ + nmiss : ""),
      prop("↗", "Reference", refLink(x.reference)),
    );
  }
  if (!isMealTab(tab)) rows.push(prop("≣", "Tags", tags));
  rows.push(
    prop("◷", "Created", x.created && esc(x.created)),
    prop("◷", "Updated", esc(x.updated || x.created || "")),
  );
  return rows.join("");
}
function detailBody(x) {
  if (isMealTab(tab)) return mealBody(x);
  let body = "";
  if (x.notes)
    body += `<h3 class="blk-h">Description</h3><p class="blk-p">${esc(x.notes).replace(/\n/g, "<br>")}</p>`;
  if (tab === "ingredients") {
    body += nutrBody(x);
    body += usedInBody(x);
  }
  if (tab === "recipes") {
    const ingLi = ({ r: it }) => {
      const amt = it.amount ? `<span class="ing-amt">${esc(it.amount)}${it.unit ? " " + esc(it.unit) : ""}</span>` : "";
      return `<li><span class="ing-main">${esc(it.item)}${it.note ? ` <span class="dim">— ${esc(it.note)}</span>` : ""}</span>${amt}</li>`;
    };
    body += `<h3 class="blk-h">Ingredients</h3>${ingGroups(x.ingredients)
      .map(
        (g) =>
          (g.name ? `<h4 class="ing-group-h">${esc(g.name)}</h4>` : "") +
          `<ol class="ing-list">${g.rows.map(ingLi).join("")}</ol>`,
      )
      .join("")}`;
    body += recipeNutrBody(x.ingredients, x.servings);
    body += `<h3 class="blk-h">Steps</h3><ol>${(x.steps || []).map((s) => `<li>${esc(s).replace(/\n/g, "<br>")}</li>`).join("")}</ol>`;
    if ((x.experiment_log || []).length) {
      body += `<h3 class="blk-h">Experiments</h3><ol class="exp-list">${x.experiment_log
        .map(
          (e) => `<li><div class="exp-item">
                  <span class="exp-date">${esc(e.date || "")}</span> ${e.status ? pill(e.status, STATUS_COLORS[e.status]) : ""}
                  ${e.note ? `<div>${esc(e.note)}</div>` : ""}
                  ${e.img ? `<img src="${e.img}" alt="experiment image" onclick="viewImg(this.src)">` : ""}
                </div></li>`,
        )
        .join("")}</ol>`;
    }
  }
  return body;
}
// Nutrition block of an ingredient detail: the macros for the basis plus every micro entry.
function nutrBody(ing) {
  const n = ing.nutrition;
  if (!hasNutrition(n)) return "";
  const items = [];
  const add = (label, val) =>
    items.push(`<li><span class="ing-main">${label}</span><span class="ing-amt">${val}</span></li>`);
  if (num(n.protein) > 0) add("Protein", fmtNum(n.protein) + " g");
  if (num(n.carb) > 0) add("Carbs", fmtNum(n.carb) + " g");
  if (num(n.fat) > 0) add("Fat", fmtNum(n.fat) + " g");
  if (items.length) add("Energy", "≈ " + Math.round(kcalOf(n)) + " kcal");
  microEntries(n).forEach((m) => {
    add(
      esc(m.name),
      m.amount !== "" ? fmtNum(m.amount) + (m.unit ? " " + esc(m.unit) : "") : "",
    );
  });
  return (
    `<h3 class="blk-h">Nutrition <span class="dim">${nutrBasisLabel(ing)}</span></h3>` +
    `<ol class="ing-list">${items.join("")}</ol>`
  );
}
// Nutrition block of a recipe detail: totals derived from the rows' amounts × each ingredient's
// nutrition, with the summed micro entries underneath and a Per serving / Whole recipe toggle
// that opens on Per serving.
function recipeNutrItems(n, f) {
  const k = f || 1;
  const items = [];
  const add = (label, val) =>
    items.push(`<li><span class="ing-main">${label}</span><span class="ing-amt">${val}</span></li>`);
  add("Protein", fmtNum(n.protein * k) + " g");
  add("Carbs", fmtNum(n.carb * k) + " g");
  add("Fat", fmtNum(n.fat * k) + " g");
  add("Energy", "≈ " + Math.round(n.kcal * k) + " kcal");
  n.micro.forEach((m) =>
    add(esc(m.name), fmtNum(m.amount * k) + (m.unit ? " " + esc(m.unit) : "")),
  );
  return items.join("");
}
function recipeNutrBody(rows, servings) {
  const n = recipeNutrition(rows);
  if (!n.known) return "";
  const serv = parseFloat(servings);
  const hasServ = serv > 0 && serv !== 1;
  const scope = hasServ
    ? `<span class="seg-mini" role="group" aria-label="Nutrition scope">` +
      `<button type="button" class="on" data-nutr-scope="serving">Per serving (1/${esc(String(serv))})</button>` +
      `<button type="button" data-nutr-scope="whole">Whole recipe</button>` +
      `</span>`
    : `<span class="dim">whole recipe</span>`;
  let note = "";
  if (n.missing)
    note += `<p class="blk-p dim">${n.missing} ingredient(s) without nutrition info.</p>`;
  if (n.raw.length)
    note += `<p class="blk-p dim">Not summed (no amount or name): ${n.raw.map(esc).join(", ")}</p>`;
  return (
    `<h3 class="blk-h">Nutrition ${scope}</h3>` +
    `<ol class="ing-list" id="detail-nutr-list">${recipeNutrItems(n, hasServ ? 1 / serv : 1)}</ol>` +
    note
  );
}
// Meals block of a plan/log day: every row with its scaled nutrition, then the day total.
function mealBody(day) {
  const meals = day.meals || [];
  const rows = meals.filter((m) => m.recipe || m.slot || m.note);
  if (!rows.length)
    return `<h3 class="blk-h">Meals</h3><p class="blk-p dim">No meals yet — click Edit to add some.</p>`;
  const items = rows
    .map((m) => {
      const rec = recipeByName(m.recipe);
      const e = mealEntryNutrition(m);
      const slot = m.slot ? pill(m.slot) : "";
      const name = rec
        ? `<button type="button" class="link-btn" onclick="openRecipe('${esc(rec.id)}')">${esc(m.recipe)}</button>`
        : m.recipe
          ? esc(m.recipe) + ` <span class="dim">(recipe not found)</span>`
          : '<span class="dim">—</span>';
      const note = m.note ? ` <span class="dim">— ${esc(m.note)}</span>` : "";
      const serv =
        m.servings !== "" && m.servings != null && !isNaN(parseFloat(m.servings))
          ? plural(parseFloat(m.servings), "serving")
          : rec
            ? plural(parseFloat(rec.servings) || 1, "serving") + " (whole)"
            : "";
      const right = [serv ? esc(serv) : "", e ? "≈ " + Math.round(e.kcal) + " kcal" : ""]
        .filter(Boolean)
        .join(" · ");
      return `<li><span class="ing-main">${slot}${slot ? " " : ""}${name}${note}</span><span class="ing-amt">${right}</span></li>`;
    })
    .join("");
  let body =
    `<h3 class="blk-h">Meals<span class="dim">${plural(meals.length, "meal")}</span></h3>` +
    `<ol class="ing-list">${items}</ol>`;
  const nn = mealDayNutrition(meals);
  if (nn.known) {
    const tot = [];
    const add = (label, val) =>
      tot.push(`<li><span class="ing-main">${label}</span><span class="ing-amt">${val}</span></li>`);
    add("Protein", fmtNum(nn.protein) + " g");
    add("Carbs", fmtNum(nn.carb) + " g");
    add("Fat", fmtNum(nn.fat) + " g");
    add("Energy", "≈ " + Math.round(nn.kcal) + " kcal");
    body +=
      `<h3 class="blk-h">Nutrition <span class="dim">whole day</span></h3>` +
      `<ol class="ing-list">${tot.join("")}</ol>`;
    if (nn.missing)
      body += `<p class="blk-p dim">${nn.missing} meal(s) without nutrition info.</p>`;
  }
  return body;
}
// Recipes whose rows resolve to this ingredient by name, the same match the price total uses.
function usedInBody(ing) {
  const uses = [];
  for (const rec of S.recipes) {
    const rows = (rec.ingredients || []).map((r) => (typeof r === "string" ? { item: r } : r || {}));
    const hits = rows.filter((r) => ingByName(r.item) === ing);
    if (hits.length) uses.push({ rec, hits });
  }
  const head = `<h3 class="blk-h">Used in recipes<span class="dim">${uses.length}</span></h3>`;
  if (!uses.length) return head + `<p class="blk-p dim">Not used in any recipe yet.</p>`;
  const items = uses
    .sort((a, b) => String(a.rec.name).localeCompare(String(b.rec.name)))
    .map(({ rec, hits }) => {
      const amt = hits
        .map((r) => (r.amount ? `${esc(r.amount)}${r.unit ? " " + esc(r.unit) : ""}` : "as needed"))
        .join(" + ");
      return `<li><span class="ing-main"><button type="button" class="link-btn"
        onclick="openRecipe('${esc(rec.id)}')">${esc(rec.name || "Untitled")}</button></span>
        <span class="ing-amt">${amt}</span></li>`;
    })
    .join("");
  return head + `<ol class="ing-list">${items}</ol>`;
}
// Jump from an ingredient's detail to a recipe's detail (switches to the Recipes tab,
// keeping #detaildlg open so the sheet updates in place without replaying its entrance).
window.openRecipe = (id) => {
  if (!S.recipes.some((r) => r.id === id)) return;
  document.querySelector('.tab[data-tab="recipes"]').click();
  showDetail(id);
};
// Plan → Log: copy the planned day into the meal log (append if that date is already
// logged), then jump to the Log tab and open the day in the same dialog.
window.logPlanDay = async () => {
  const plan = S.meal_plan.find((x) => x.id === detailId);
  if (!plan) return;
  const meals = (plan.meals || []).map((m) => ({ ...m }));
  if (!meals.length) {
    tell("This planned day has no meals to copy.");
    return;
  }
  let day = S.meal_log.find((x) => x.date === plan.date);
  if (day) {
    const msg = `A meal log for ${plan.date} already exists. Add the ${plural(meals.length, "planned meal")} to it?`;
    if (!(await ask(msg, "Add meals"))) return;
    day.meals = [...day.meals, ...meals];
    day.updated = today();
  } else {
    day = {
      id: nextId("meal_log"),
      date: plan.date,
      name: plan.date,
      meals,
      created: today(),
      updated: today(),
    };
    S.meal_log.push(day);
  }
  revealId = day.id;
  save();
  document.querySelector('.tab[data-tab="meal_log"]').click();
  showDetail(day.id);
};
let detailId = null;
function paintDetail(x) {
  document.getElementById("detail-crumb").textContent = PAGES[tab];
  document.getElementById("detail-head-title").textContent = x.name || "Untitled";
  document.getElementById("detail-crumb").textContent += x.archived ? " / Archive" : "";
  document.getElementById("detail-props").innerHTML =
    (x.archived
      ? `<div class="archived-note">${pill("Archived " + x.archived, "gray")}` +
        `<span class="dim">Hidden from lists and pickers. Restore it to edit or use it again.</span></div>`
      : "") + detailProps(x);
  document.getElementById("detail-content").innerHTML = detailBody(x);
  const refresh = document.getElementById("detail-refresh");
  if (refresh) refresh.onclick = () => paintDetail(S.recipes.find((r) => r.id === x.id) || x);
  // an archived entry is read-only: Restore and Delete forever only
  const arch = !!x.archived;
  document.getElementById("detail-exp").hidden = arch || tab !== "recipes";
  document.getElementById("detail-scale").hidden = arch || tab !== "recipes";
  document.getElementById("detail-log").hidden = arch || tab !== "meal_plan";
  const fav = document.getElementById("detail-fav");
  fav.hidden = arch || tab !== "recipes";
  fav.textContent = x.favorite ? "★ Favorite" : "☆ Favorite";
  fav.classList.toggle("on", !!x.favorite);
  fav.title = (x.favorite ? "Remove from favorites" : "Add to favorites") + " (F)";
  ["detail-edit", "detail-copy"].forEach((id) => (document.getElementById(id).hidden = arch));
  document.getElementById("detail-restore").hidden = !arch;
  document.getElementById("detail-del").textContent = arch ? "Delete forever" : "Delete";
  const extra = document.getElementById("detail-extra");
  extra.hidden = [...extra.children].every((b) => b.hidden);
}
window.showDetail = (id, swap = false) => {
  const x = S[tab].find((it) => it.id === id);
  if (!x) return;
  detailId = id;
  paintDetail(x);
  const dlg = document.getElementById("detaildlg");
  const body = dlg.querySelector(":scope > .dlg-body");
  if (body) {
    body.scrollTop = 0;
    body.querySelector(":scope > .dlg-bar")?.classList.remove("bar-hide");
    if (typeof lastBodyY !== "undefined") lastBodyY.set(body, 0);
  }
  if (!dlg.open) {
    dlg.classList.toggle("no-anim", !!swap);
    dlg.showModal();
  }
};
window.viewImg = (src) => {
  document.getElementById("imgdlg-img").src = src;
  document.getElementById("imgdlg-meta").textContent = "Read-only view";
  document.getElementById("imgdlg-remove").style.display = "none";
  document.getElementById("imgdlg-replace").style.display = "none";
  document.getElementById("imgdlg").showModal();
};
