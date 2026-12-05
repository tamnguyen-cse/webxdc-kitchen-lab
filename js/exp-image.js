"use strict";
// ---------- experiment image (max 1 per item) ----------
let expImgTarget = null;
window.expImg = (f, i) => {
  const it = formArrays[f][i];
  if (it.img) {
    expImgTarget = { f, i };
    document.getElementById("imgdlg-img").src = it.img;
    document.getElementById("imgdlg-meta").textContent =
      (it.date || "") + " · " + (it.status || "") + " — attached: 1/1";
    document.getElementById("imgdlg-remove").style.display = "";
    document.getElementById("imgdlg-replace").style.display = "";
    document.getElementById("imgdlg").showModal();
  } else {
    expImgTarget = { f, i };
    document.getElementById("exp-img-input").click();
  }
};
function downscale(file, cb) {
  const r = new FileReader();
  r.onload = () => {
    const im = new Image();
    im.onload = () => {
      const max = 1000;
      const sc = Math.min(1, max / Math.max(im.width, im.height));
      const c = document.createElement("canvas");
      c.width = Math.round(im.width * sc);
      c.height = Math.round(im.height * sc);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      cb(c.toDataURL("image/jpeg", 0.82));
    };
    im.src = r.result;
  };
  r.readAsDataURL(file);
}
function syncExpImgBtn(f, i) {
  const box = document.getElementById("list-" + f);
  const row = box?.querySelectorAll(".li-row:not(.new):not([data-removing])")[i];
  const btn = row?.querySelector(".img-btn");
  if (!btn) return renderList(f);
  const has = !!(formArrays[f] && formArrays[f][i] && formArrays[f][i].img);
  btn.classList.toggle("has", has);
  btn.title = has ? "View attached image" : "Attach image (max 1)";
  btn.textContent = has ? "🖼 View" : "📷";
}
window.expImgPicked = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f || !expImgTarget) return;
  const { f: fl, i } = expImgTarget;
  downscale(f, (dataUrl) => {
    formArrays[fl][i].img = dataUrl;
    syncExpImgBtn(fl, i);
  });
};
window.addEventListener("DOMContentLoaded", () => {
  document.getElementById("imgdlg-remove").onclick = () => {
    if (expImgTarget) {
      formArrays[expImgTarget.f][expImgTarget.i].img = "";
      syncExpImgBtn(expImgTarget.f, expImgTarget.i);
    }
    expImgTarget = null;
    document.getElementById("imgdlg").close();
  };
  document.getElementById("imgdlg-replace").onclick = () => {
    document.getElementById("exp-img-input").click();
  };
  document.getElementById("imgdlg-close").onclick = () => {
    expImgTarget = null;
    document.getElementById("imgdlg").close();
  };
  document.getElementById("imgdlg-x").onclick = () => {
    expImgTarget = null;
    document.getElementById("imgdlg").close();
  };
  document.getElementById("detaildlg-x").onclick = () =>
    document.getElementById("detaildlg").close();
  document.getElementById("detail-copy").onclick = () => {
    const src = S[tab].find((x) => x.id === detailId);
    if (!src) return;
    const copy = JSON.parse(JSON.stringify(src));
    copy.id = nextId(tab);
    copy.name = (src.name || "") + " (copy)";
    copy.created = today();
    copy.updated = today();
    delete copy.favorite;
    S[tab].push(copy);
    revealId = copy.id;
    save();
    render();
    window.editItem(copy.id, true);
    document.getElementById("detaildlg").close();
  };
  document.getElementById("detail-edit").onclick = () => {
    const id = detailId;
    if (id) window.editItem(id, true);
    document.getElementById("detaildlg").close();
  };
  document.getElementById("detail-restore").onclick = () => setArchived(detailId, false);
  document.getElementById("detail-fav").onclick = () => window.toggleFav(detailId);
  document.getElementById("detail-del").onclick = () => {
    const id = detailId;
    document.getElementById("detaildlg").close();
    if (id) window.delItem(id);
  };
});
window.updList = (f, i, k, v) => {
  formArrays[f][i] = k === "v" ? v : Object.assign({}, formArrays[f][i], { [k]: v });
};
window.delList = (f, i) => {
  if (!formArrays[f] || i < 0 || i >= formArrays[f].length) return;
  formArrays[f].splice(i, 1);
  const box = document.getElementById("list-" + f);
  const row = box?.querySelectorAll(".li-row:not(.new):not([data-removing])")[i];
  if (!row) return renderList(f);
  row.dataset.removing = "1";
  reindexList(f);
  removeAnimated(row);
  if (f === "ingredients" && formGroups.length && !formArrays.ingredients.some((r) => r.gid === 0)) {
    const emptyPh = box.querySelector('.li-row.new[data-gid="0"]:not([data-removing])');
    if (emptyPh) {
      emptyPh.dataset.removing = "1";
      removeAnimated(emptyPh);
    }
  }
};
// Standard price unit label on the ingredient form: EUR per base unit (kg / l).
window.updStdPriceUnit = () => {
  const sel = document.querySelector('#dlg-form [data-f="unit"]');
  const box = document.getElementById("std-price-unit");
  if (box && sel) box.textContent = stdPriceUnitLabel(sel.value);
};
function updNiPriceUnit() {
  const sel = document.getElementById("ni-unit");
  const box = document.getElementById("ni-price-unit");
  if (box && sel) box.textContent = stdPriceUnitLabel(sel.value);
}
// Nutrition basis label: per 100 g (mass), per 100 ml (volume), or per 1 pcs (pieces).
window.updNutrBasis = () => {
  const box = document.getElementById("nutr-basis");
  const sel = document.querySelector('#dlg-form [data-f="unit"]');
  if (box && sel) box.textContent = nutrBasisLabel({ unit: sel.value });
};
// Create a brand-new ingredient from the recipe edit page (own dialog).
window.openNewIngredient = () => {
  ["ni-name", "ni-std-price"].forEach((id) => (document.getElementById(id).value = ""));
  const cats = optNames("categories");
  const defCat = cats.includes("Other") ? "Other" : cats[0] || "Other";
  const catEl = document.getElementById("ni-cat");
  catEl.innerHTML = selOpts(cats, defCat);
  catEl.value = defCat;
  const unitEl = document.getElementById("ni-unit");
  unitEl.innerHTML = unitOpts("kg", ING_UNITS);
  unitEl.value = "kg";
  unitEl.onchange = updNiPriceUnit;
  updNiPriceUnit();
  const nameEl = document.getElementById("ni-name");
  nameEl.setCustomValidity("");
  document.getElementById("newingdlg").showModal();
  nameEl.focus();
};
document.getElementById("ni-ok").onclick = () => {
  const nameEl = document.getElementById("ni-name");
  const name = nameEl.value.trim();
  if (!name) {
    nameEl.reportValidity();
    return;
  }
  if (ingByName(name)) {
    nameEl.setCustomValidity('"' + name + '" already exists in your ingredients.');
    nameEl.reportValidity();
    nameEl.oninput = () => nameEl.setCustomValidity("");
    return;
  }
  const category = document.getElementById("ni-cat").value.trim() || "Other";
  const unit = document.getElementById("ni-unit").value.trim();
  const rawPrice = parseFloat(document.getElementById("ni-std-price").value);
  const std_price = isFinite(rawPrice) && rawPrice > 0 ? Math.round(rawPrice * 100) / 100 : "";
  S.ingredients.push({
    id: nextId("ingredients"),
    name,
    category,
    unit,
    std_price,
    nutrition: blankNutrition(),
    notes: "",
    tags: [],
    created: today(),
    updated: today(),
  });
  save();
  render();
  renderIngOptions();
  // if the user was typing into an empty ingredient row, link the new one there in place
  if (
    window.__lastIngRow != null &&
    formArrays &&
    formArrays.ingredients[window.__lastIngRow] &&
    !formArrays.ingredients[window.__lastIngRow].item
  ) {
    const idx = window.__lastIngRow;
    formArrays.ingredients[idx].item = name;
    if (unit) formArrays.ingredients[idx].unit = unit;
    const row = document
      .getElementById("list-ingredients")
      ?.querySelectorAll(".li-row:not(.new):not([data-removing])")[idx];
    if (row) {
      const nameInp = row.querySelector(".ing-name");
      if (nameInp) nameInp.value = name;
      const unitSel = row.querySelector(".ing-unit");
      if (unit && unitSel) unitSel.value = unit;
    } else {
      renderList("ingredients");
    }
    window.__lastIngRow = null;
  }
  document.getElementById("newingdlg").close();
};
