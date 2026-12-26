import { CharacterCreatorApp } from "./apps/creator-app.mjs";
import { LevelUpApp } from "./apps/levelup-app.mjs";
import { clearCatalogCache } from "./compendium-loader.mjs";

const MODULE_ID = "sw25-ce-charbuilder";

async function openCreator(actor = null) {
  if(!game.sw25?.characterRules) return ui.notifications.warn("This builder requires its matching CE development system.");
  if(actor) return ui.notifications.warn("Builder only creates NEW characters. Use Level Up for existing actors.");
  try {
    return await new CharacterCreatorApp().render({force:true});
  } catch (error) {
    console.error("sw25-ce-charbuilder | Character Creator failed to open:", error);
    ui.notifications.error(`Character Creator could not open: ${error.message ?? error}`);
  }
}

async function openLevelUp(actor) {
  if(!game.sw25?.characterRules) return ui.notifications.warn("This builder requires its matching CE development system.");
  if (!actor || actor.type !== "character" || !actor.isOwner) {
    ui.notifications.warn("Level Up is available for Character actors.");
    return;
  }
  try {
    return await new LevelUpApp({actor}).render({force:true});
  } catch (error) {
    console.error("sw25-ce-charbuilder | Level Up failed to open:", error);
    ui.notifications.error(`Level Up could not open: ${error.message ?? error}`);
  }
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
  if(!game.sw25?.characterRules) return ui.notifications.warn("This builder requires its matching CE development system.");
  if (!actor || actor.type !== "character" || !actor.isOwner) return;
  buttons.unshift(
    {
      label: "Level Up",
      class: "sw25-cb-levelup-btn",
      icon: "fas fa-arrow-up",
      onclick: () => openLevelUp(actor),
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
  );
});
