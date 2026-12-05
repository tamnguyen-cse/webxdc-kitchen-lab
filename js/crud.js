"use strict";
// ---------- CRUD ----------
function blank() {
  if (tab === "ingredients")
    return {
      id: null,
      name: "",
      category: "Other",
      unit: "",
      std_price: "",
      nutrition: blankNutrition(),
      notes: "",
      tags: [],
      created: today(),
      updated: today(),
    };
  if (isMealTab(tab))
    return {
      id: null,
      date: today(),
      name: today(),
      meals: [],
      created: today(),
      updated: today(),
    };
  return {
    id: null,
    name: "",
    cuisine: "Other",
    servings: 2,
    time: { prep_min: 10, cook_min: 20 },
    ingredients: [],
    steps: [],
    experiment_log: [],
    notes: "",
    tags: [],
    reference: "",
    created: today(),
    updated: today(),
  };
}
window.editItem = (id, swap = false) => {
  editIdx = S[tab].findIndex((x) => x.id === id);
  openForm(JSON.parse(JSON.stringify(S[tab][editIdx])), swap);
};
// Resolves true when the entry left the list (deleted or archived).
window.delItem = async (id) => {
  const it = S[tab].find((x) => x.id === id);
  if (!it) return false;
  // an active entry is offered Archive next to Delete, saying what still names it
  const uses = it.archived ? "" : usesOf(it);
  const lead = uses ? '"' + it.name + '" is used by ' + uses + "." : 'Delete "' + it.name + '"?';
  const pick = it.archived
    ? (await ask('Delete "' + it.name + '" forever?', "Delete forever", true)) && "delete"
    : await choose(
        lead + "\n\nArchive it to hide it from lists and pickers while keeping its history — " +
          "or delete it. Deleting cannot be undone.",
        [["", "Cancel", "ghost"], ["delete", "Delete", "del"], ["archive", "Archive", "pri"]],
      );
  if (pick === "archive") {
    setArchived(id, true);
    return true;
  }
  if (pick !== "delete") return false;
  S[tab] = S[tab].filter((x) => x.id !== id);
  save();
  render();
  return true;
};
function openForm(d, swap = false) {
  document.getElementById("dlg-title").textContent =
    PAGES[tab] + " / " + (d.id ? "Edit" : "New");
  const F = document.getElementById("dlg-form");
  const meal = isMealTab(tab);
  // On a plan/log day the title *is* the date: one field, saved as both `date` and `name`.
  const title = meal
    ? `<input class="name-input" data-f="date" type="date" value="${esc(d.date || today())}">`
    : `<input class="name-input" data-f="name" placeholder="Untitled" value="${esc(d.name)}">`;
  const tagsRow = prop(
    "≣",
    "Tags",
    `<input data-f="tags" placeholder="comma, separated" value="${esc((d.tags || []).join(", "))}">`,
  );
  if (meal) {
    F.innerHTML = `${title}
      <h3 class="blk-h">Meals <span class="dim">slot · recipe · servings · note</span></h3>
      <div class="li-list" id="list-meals"></div>`;
  } else if (tab === "ingredients") {
    F.innerHTML = `${title}
      <div class="props">
        ${prop("▾", "Category", `<select data-f="category">${selOpts(optNames("categories"), d.category)}</select>`)}
        ${prop("▾", "Unit", `<select data-f="unit" onchange="updStdPriceUnit();updNutrBasis()">${unitOpts(d.unit, ING_UNITS)}</select>`)}
        ${prop("€", "Standard price", `<span class="price-ctrl"><input data-f="std_price" type="number" step="0.01" min="0" value="${esc(d.std_price ?? "")}" placeholder="e.g. 7.00"><span class="dim price-unit" id="std-price-unit">${stdPriceUnitLabel(d.unit)}</span></span>`)}
        ${tagsRow}
      </div>
      <h3 class="blk-h">Nutrition <span class="dim" id="nutr-basis">${nutrBasisLabel(d)}</span></h3>
      <div class="props">
        ${prop(IC.protein, "Protein (g)", `<input data-f="nutrition.protein" type="number" step="any" min="0" value="${esc(d.nutrition?.protein ?? "")}" placeholder="e.g. 20.5">`)}
        ${prop(IC.carb, "Carbs (g)", `<input data-f="nutrition.carb" type="number" step="any" min="0" value="${esc(d.nutrition?.carb ?? "")}" placeholder="e.g. 5">`)}
        ${prop(IC.fat, "Fat (g)", `<input data-f="nutrition.fat" type="number" step="any" min="0" value="${esc(d.nutrition?.fat ?? "")}" placeholder="e.g. 13.5">`)}
      </div>
      <div class="li-list" id="list-nutrition_micro"></div>
      <h3 class="blk-h">Description</h3>
      <textarea class="blk-text" data-f="notes" placeholder="Research findings…">${esc(d.notes)}</textarea>`;
  } else {
    F.innerHTML = `${title}
      <div class="props">
        ${prop("▾", "Cuisine", `<select data-f="cuisine">${selOpts(optNames("cuisines"), d.cuisine)}</select>`)}
        ${prop("#", "Servings", `<input data-f="servings" type="number" min="1" value="${esc(d.servings)}">`)}
        ${prop(IC.prep, "Prep (min)", `<input data-f="prep_min" type="number" min="0" value="${esc(d.time?.prep_min ?? 0)}">`)}
        ${prop(IC.cook, "Cook (min)", `<input data-f="cook_min" type="number" min="0" value="${esc(d.time?.cook_min ?? 0)}">`)}
        ${prop("↗", "Reference", `<input data-f="reference" type="url" inputmode="url" value="${esc(d.reference || "")}" placeholder="Website or video link">`)}
        ${tagsRow}
      </div>
      <h3 class="blk-h">Description</h3>
      <textarea class="blk-text" data-f="notes" placeholder="What is this dish?">${esc(d.notes)}</textarea>
      <h3 class="blk-h">Ingredients <span class="dim">type to search your ingredients</span></h3>
      <div class="li-list" id="list-ingredients"></div>
      <button type="button" class="btn ghost add-row" onclick="openNewIngredient()">＋ New ingredient</button>
      <button type="button" class="btn ghost add-row" onclick="addIngGroup()">＋ Add group</button>
      <h3 class="blk-h">Steps</h3>
      <div class="li-list" id="list-steps"></div>
      <h3 class="blk-h">Experiment log</h3>
      <div class="li-list" id="list-experiment_log"></div>
      <input type="file" id="exp-img-input" accept="image/*" hidden>`;
  }
  const dlg = document.getElementById("dlg");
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
  if (tab === "recipes") {
    formGroups = ingGroups(d.ingredients)
      .filter((g) => g.name)
      .map((g, k) => ({ id: k + 1, name: g.name }));
    const gidOf = (name) => formGroups.find((g) => g.name === String(name || "").trim())?.id || 0;
    formArrays = {
      ingredients: (d.ingredients || []).map((s) =>
        typeof s === "string"
          ? { item: s, amount: "", unit: "", note: "", gid: 0 }
          : {
              item: s.item || "",
              amount: s.amount || "",
              unit: s.unit || "",
              note: s.note || "",
              gid: gidOf(s.group),
            },
      ),
      steps: [...(d.steps || [])],
      experiment_log: (d.experiment_log || []).map((e) => ({
        date: e.date || today(),
        status: e.status || (e.result && EXP_STATUSES.includes(e.result) ? e.result : "New"),
        note: e.note || [e.result, e.lesson].filter(Boolean).join(" — "),
        img: e.img || "",
      })),
    };
    ["ingredients", "steps", "experiment_log"].forEach((f) => renderList(f));
    renderIngOptions();
    const inp = document.getElementById("exp-img-input");
    if (inp) inp.onchange = window.expImgPicked;
  } else if (meal) {
    formArrays = { meals: (d.meals || []).map((m) => ({ ...m })) };
    renderList("meals");
    renderRecipeOptions();
  } else {
    formArrays = { nutrition_micro: microEntries(d.nutrition) };
    renderList("nutrition_micro");
    window.updStdPriceUnit();
    window.updNutrBasis();
  }
  formBaseline = JSON.stringify(collect());
}

// Unsaved-changes guard: compare the live form against the snapshot taken
// when it was opened. Any close attempt other than Save prompts first.
let formBaseline = null;
const isFormDirty = () =>
  document.getElementById("dlg").open &&
  formBaseline !== null &&
  JSON.stringify(collect()) !== formBaseline;
// Returns true when it took over the close (the form is dirty): the dialog closes only
// after the user picks Discard.
const confirmDiscard = (e) => {
  if (!isFormDirty()) return false;
  e.preventDefault();
  ask("You have unsaved changes. Discard them?", "Discard", true).then((yes) => {
    if (!yes) return;
    formBaseline = null;
    document.getElementById("dlg").close();
  });
  return true;
};

function collect() {
  const d = blank();
  // Keep collect() deterministic: a brand-new item gets its id only when it is saved
  // (submitForm). nextId() uses Date.now + Math.random, so assigning it here made every
  // untouched new form look dirty to the unsaved-changes guard ("Discard them?" on close).
  if (editIdx >= 0) {
    const orig = S[tab][editIdx];
    d.id = orig.id;
    if (orig.created) d.created = orig.created;
    if (orig.favorite) d.favorite = true;
    if (orig.archived) d.archived = orig.archived;
  }
  document.querySelectorAll("#dlg-form [data-f]").forEach((el) => {
    const f = el.dataset.f,
      v = el.value;
    if (f === "tags")
      d.tags = v
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
    else if (["servings", "prep_min", "cook_min"].includes(f)) {
      const n = parseInt(v, 10);
      if (f === "servings") d.servings = n || 1;
      else d.time[f] = isNaN(n) ? 0 : n;
    } else if (f === "std_price") {
      const n = parseFloat(v);
      d.std_price = v.trim() === "" || isNaN(n) || n <= 0 ? "" : Math.round(n * 100) / 100;
    } else if (f.indexOf("nutrition.") === 0) {
      const n = parseFloat(v);
      d.nutrition[f.slice("nutrition.".length)] =
        v.trim() === "" || isNaN(n) || n < 0 ? "" : Math.round(n * 1000) / 1000;
    } else if (f === "date") {
      d.date = v;
      d.name = v; // a plan/log day's title mirrors its date
    } else d[f] = v.trim();
  });
  if (formArrays && formArrays.ingredients) {
    const groupName = (gid) => (formGroups.find((g) => g.id === gid)?.name || "").trim();
    d.ingredients = formArrays.ingredients
      .map((r) => {
        const row = {
          item: String(r.item || "").trim(),
          amount: String(r.amount || "").trim(),
          unit: String(r.unit || "").trim(),
          note: String(r.note || "").trim(),
        };
        const group = groupName(r.gid);
        if (group) row.group = group;
        return row;
      })
      .filter((r) => r.item);
    d.steps = formArrays.steps.map((s) => String(s).trim()).filter(Boolean);
    d.experiment_log = formArrays.experiment_log.map((e) => ({
      date: e.date || today(),
      status: e.status || "New",
      note: String(e.note || "").trim(),
      img: e.img || "",
    }));
  }
  if (formArrays && formArrays.nutrition_micro)
    d.nutrition.micro = formArrays.nutrition_micro
      .map((r) => {
        const a = parseFloat(r && r.amount);
        return {
          name: String((r && r.name) || "").trim(),
          amount:
            r && r.amount !== "" && r.amount != null && isFinite(a) && a >= 0
              ? Math.round(a * 1000) / 1000
              : "",
          unit: String((r && r.unit) || "").trim(),
        };
      })
      .filter((r) => r.name || r.amount !== "");
  if (formArrays && formArrays.meals)
    d.meals = formArrays.meals
      .map((r) => ({
        slot: String((r && r.slot) || "").trim(),
        recipe: String((r && r.recipe) || "").trim(),
        servings:
          r && r.servings !== "" && r.servings != null && !isNaN(parseFloat(r.servings))
            ? parseFloat(r.servings)
            : "",
        note: String((r && r.note) || "").trim(),
      }))
      .filter((r) => r.recipe || r.slot || r.note);
  d.updated = today();
  return d;
}
// Renames propagate to every reference stored by name: recipe rows point at ingredients
// (`item`), meal days point at recipes (`recipe`) — the same match the totals use. Saving a
// rename used to leave every reference stale, silently breaking totals and "used in" links.
function propagateRename(kind, oldName, newName) {
  const old = String(oldName || "").trim().toLowerCase();
  const next = String(newName || "").trim();
  if (!old || !next || old === next.toLowerCase()) return;
  const hit = (v) => String(v || "").trim().toLowerCase() === old;
  if (kind === "ingredients")
    S.recipes.forEach((rec) => {
      let touched = false;
      (rec.ingredients || []).forEach((r, i, rows) => {
        if (typeof r === "string") {
          if (hit(r)) {
            rows[i] = next;
            touched = true;
          }
        } else if (r && hit(r.item)) {
          r.item = next;
          touched = true;
        }
      });
      if (touched) rec.updated = today();
    });
  else
    [...S.meal_plan, ...S.meal_log].forEach((day) => {
      let touched = false;
      (day.meals || []).forEach((m) => {
        if (m && hit(m.recipe)) {
          m.recipe = next;
          touched = true;
        }
      });
      if (touched) day.updated = today();
    });
}
function submitForm() {
  const d = collect();
  if (!d.name) {
    tell("Name is required.");
    return;
  }
  if (editIdx >= 0) {
    if (tab === "ingredients" || tab === "recipes")
      propagateRename(tab, S[tab][editIdx].name, d.name);
    S[tab][editIdx] = d;
  } else {
    d.id = nextId(tab);
    S[tab].push(d);
  }
  revealId = d.id; // a new or renamed entry may sort onto another page: turn to it
  save();
  render();
  document.getElementById("dlg").close();
}

