"use strict";
// ---------- archive: retire an entry without losing it ----------
// `archived: "YYYY-MM-DD"` on a recipe, ingredient or meal day. It leaves the tab's list and
// the ingredient / recipe pickers; recipes and meals that already name it keep working, and
// Analytics still counts it. The toolbar's Active / Archive select shows archived entries;
// their detail is read-only with Restore and Delete forever (sync-app-style patterns §9).
// Archiving has no button of its own: Delete on an active entry offers it.
const live = (list) => list.filter((x) => !x.archived);
// What still points at an entry by name — "2 recipes", "3 meal days" — or "" for nothing.
function usesOf(x) {
  const n = String(x.name || "").trim().toLowerCase();
  if (!n) return "";
  if (tab === "ingredients") {
    const k = S.recipes.filter((rec) =>
      (rec.ingredients || []).some((r) => r && ingByName(typeof r === "string" ? r : r.item) === x),
    ).length;
    return k ? plural(k, "recipe") : "";
  }
  if (tab === "recipes") {
    const k = [...S.meal_plan, ...S.meal_log].filter((d) =>
      (d.meals || []).some((m) => String(m.recipe || "").trim().toLowerCase() === n),
    ).length;
    return k ? plural(k, "meal day") : "";
  }
  return "";
}
function setArchived(id, on) {
  const x = S[tab].find((it) => it.id === id);
  if (!x) return;
  if (on) x.archived = today();
  else delete x.archived;
  save();
  document.getElementById("detaildlg").close();
  render();
}
function paintShelf() {
  const sel = document.getElementById("f-shelf");
  const all = S[tab] || [];
  const n = all.length - live(all).length;
  sel.options[0].textContent = "Active (" + (all.length - n) + ")";
  sel.options[1].textContent = "Archive (" + n + ")";
  sel.value = shelf[tab] ? "1" : "";
  document.getElementById("btn-add").hidden = !!shelf[tab];
}

function visible() {
  const q = document.getElementById("q").value.toLowerCase();
  const listTab = tab === "recipes" || tab === "ingredients";
  // The category/tag selects only exist on the recipe & ingredient tabs; a value left over
  // from there must not filter the meal lists (they have no such fields).
  const cat = listTab ? document.getElementById("f-cat").value : "";
  const tag = listTab ? document.getElementById("f-tag").value : "";
  const favOnly = tab === "recipes" && document.getElementById("f-fav").value === "1";
  const sort = document.getElementById("f-sort").value;
  const items = S[tab].filter((x) => {
    if (!!x.archived !== !!shelf[tab]) return false;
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
      (isMealTab(tab)
        ? (x.meals || []).map((m) => `${m.slot} ${m.recipe} ${m.note}`).join(" ")
        : "")
    ).toLowerCase();
    return (
      (!q || hay.includes(q)) &&
      (!cat || (tab === "ingredients" ? x.category === cat : x.cuisine === cat)) &&
      (!tag || (x.tags || []).includes(tag)) &&
      (!favOnly || x.favorite)
    );
  });
  // favorites first (recipes only), each group in the chosen sort order
  items.sort(
    (a, b) =>
      !!b.favorite - !!a.favorite ||
      (sort === "name"
        ? (a.name || "").localeCompare(b.name || "")
        : String(b[sort] || "").localeCompare(String(a[sort] || ""))),
  );
  return items;
}
