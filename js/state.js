"use strict";
// ---------- state ----------
// S = { ingredients:[...], recipes:[...], meal_plan:[...], meal_log:[...], settings:{...} }
const SEED = isData(window.HK_SEED) ? window.HK_SEED : { ingredients: [], recipes: [] };
let S = null;
let tab = "recipes",
  shelf = {}, // tab → true while that tab shows its Archive
  editIdx = -1;

function isData(d) {
  return !!d && Array.isArray(d.ingredients) && Array.isArray(d.recipes);
}
// Data stays in this device's localStorage; data/seed.js is only the starting copy of a fresh
// install and is never written back.
function load() {
  let local = null;
  try {
    local = JSON.parse(localStorage.getItem(KEY));
  } catch (e) {
    /* corrupt entry: fall back to the seed file */
  }
  if (!isData(local)) local = null;
  return JSON.parse(JSON.stringify(local || SEED));
}
function save() {
  localStorage.setItem(KEY, JSON.stringify(S));
}
