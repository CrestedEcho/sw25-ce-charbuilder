import { CharacterCreatorApp } from "./apps/creator-app.mjs";
import { LevelUpApp } from "./apps/levelup-app.mjs";
import { clearCatalogCache } from "./compendium-loader.mjs";

const MODULE_ID = "sw25-ce-charbuilder";

function openCreator(actor = null) {
  new CharacterCreatorApp({ actor }).render(true);
}

function openLevelUp(actor) {
  if (!actor || actor.type !== "character") {
    ui.notifications.warn("Level Up is available for Character actors.");
    return;
  }
  new LevelUpApp({ actor }).render(true);
}

Hooks.once("init", () => {
  const mod = game.modules.get(MODULE_ID);
  if (mod) {
    mod.api = {
      openCreator,
      openLevelUp,
      clearCatalogCache,
      CharacterCreatorApp,
      LevelUpApp,
    };
  }
});

// 1. Add "Character Creator" button to the Actors Directory sidebar
Hooks.on("renderActorDirectory", (app, html) => {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || root.querySelector(".sw25-cb-open-btn")) return;
  const actions = root.querySelector(".header-actions");
  if (!actions) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "sw25-cb-open-btn";
  btn.innerHTML = `<i class="fas fa-hat-wizard"></i> Character Creator`;
  btn.addEventListener("click", () => openCreator(null));
  actions.appendChild(btn);
});

// 2. Add "Level Up" and "Builder" header buttons on sw25-ce Character sheets (AppV1 + AppV2 hooks)
Hooks.on("getActorSheetHeaderButtons", (sheet, buttons) => {
  const actor = sheet?.actor;
  if (!actor || actor.type !== "character" || !actor.isOwner) return;
  buttons.unshift(
    {
      label: "Level Up",
      class: "sw25-cb-levelup-btn",
      icon: "fas fa-arrow-up",
      onclick: () => openLevelUp(actor),
    },
    {
      label: "Builder",
      class: "sw25-cb-builder-btn",
      icon: "fas fa-hat-wizard",
      onclick: () => openCreator(actor),
    },
  );
});

Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  const actor = app?.document ?? app?.actor;
  if (!actor || actor.documentName !== "Actor" || actor.type !== "character" || !actor.isOwner) return;
  if (controls.some((c) => c.action === "sw25-cb-levelup")) return;
  controls.push(
    {
      action: "sw25-cb-levelup",
      icon: "fas fa-arrow-up",
      label: "Level Up",
      onClick: () => openLevelUp(actor),
    },
    {
      action: "sw25-cb-builder",
      icon: "fas fa-hat-wizard",
      label: "Character Builder",
      onClick: () => openCreator(actor),
    },
  );
});
