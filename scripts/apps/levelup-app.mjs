import { ABIL_META } from "../../data/rules-data.mjs";
import { loadCatalog, resolveUuids } from "../compendium-loader.mjs";
import { buildLevelUpMutations, buildLevelUpStateFromActor } from "../rules/actor-export.mjs";
import { adventurerLevel, levelStepCost, unlockedFeatSlots } from "../rules/exp.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class LevelUpApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "sw25-ce-charbuilder-levelup",
    classes: ["sw25-cb", "sw25-cb-levelup"],
    tag: "div",
    window: { title: "SW2.5 Level Up & Growth", resizable: true },
    position: { width: 940, height: 680 },
  };

  static PARTS = {
    main: { template: "modules/sw25-ce-charbuilder/templates/levelup.hbs", scrollable: [".cb-lu-left", ".cb-lu-right"] },
  };

  constructor(options = {}) {
    super(options);
    this.actor = options.actor;
    this.state = buildLevelUpStateFromActor(this.actor);
    this.catalog = null;
    this.classSearch = "";
  }

  get title() {
    return `Level Up — ${this.actor?.name ?? "Character"}`;
  }

  async _prepareContext() {
    if (!this.catalog) this.catalog = await loadCatalog();
    const mutations = buildLevelUpMutations(this.state, this.actor);

    const existingNames = new Set([
      ...this.state.classes.map((c) => c.name.toLowerCase()),
      ...this.state.newClasses.map((c) => c.name.toLowerCase()),
    ]);

    const currentClasses = this.state.classes.map((c) => ({
      ...c,
      nextCost: c.targetLevel < 15 ? levelStepCost(c.exptable, c.targetLevel + 1) : 0,
      canDec: c.targetLevel > c.baseLevel,
      canInc: c.targetLevel < 15,
      changed: c.targetLevel > c.baseLevel,
    }));

    const newClasses = this.state.newClasses.map((c, idx) => ({
      ...c,
      index: idx,
      nextCost: c.targetLevel < 15 ? levelStepCost(c.exptable, c.targetLevel + 1) : 0,
      canDec: c.targetLevel > 0,
      canInc: c.targetLevel < 15,
    }));

    const q = this.classSearch.trim().toLowerCase();
    const learnable = this.catalog.skills
      .filter((s) => !existingNames.has(s.name.toLowerCase()) && (!q || s.name.toLowerCase().includes(q)))
      .map((s) => ({ ...s, firstCost: levelStepCost(s.exptable, 1) }));

    // Unlocked Combat Feat slots from the new Adventurer Level
    const allLevels = [
      ...this.state.classes.map((c) => ({ level: c.targetLevel })),
      ...this.state.newClasses.map((c) => ({ level: c.targetLevel })),
    ];
    const baseAdv = adventurerLevel(this.state.classes.map((c) => ({ level: c.baseLevel })));
    const nextAdv = adventurerLevel(allLevels);
    const existingSet = new Set(this.state.existingSlotLevels);
    const newlyUnlockedSlots = unlockedFeatSlots(nextAdv)
      .filter((lv) => !existingSet.has(lv))
      .map((lv) => ({ level: lv, picked: this.state.newFeats?.[lv] ?? null }));

    const growthRows = ABIL_META.map((m) => ({
      ...m,
      current: Number(this.actor?.system?.abilities?.[m.key]?.valuegrowth) || 0,
      add: Number(this.state.growths?.[m.key]) || 0,
    }));

    const hpGain = (nextAdv - baseAdv) * 3;
    const hasPending =
      mutations.spentNow > 0 ||
      Number(this.state.xpDelta) !== 0 ||
      Object.values(this.state.growths).some((v) => v > 0) ||
      Object.keys(this.state.newFeats).length > 0;

    return {
      actor: this.actor,
      state: this.state,
      mutations,
      currentClasses,
      newClasses,
      learnable,
      classSearch: this.classSearch,
      baseAdv,
      nextAdv,
      hpGain,
      newlyUnlockedSlots,
      feats: this.catalog.feats,
      growthRows,
      hasPending,
      xpOverspent: mutations.xpLeft < 0,
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    if (!root) return;

    root.querySelectorAll("[data-action]").forEach((el) => {
      el.addEventListener("click", (ev) => this._handleAction(ev, el));
    });
    root.querySelectorAll("[data-field]").forEach((el) => {
      el.addEventListener("change", () => this._handleField(el));
    });
  }

  async _handleAction(ev, el) {
    ev.preventDefault();
    const action = el.dataset.action;

    if (action === "cur-inc" || action === "cur-dec") {
      const idx = Number(el.dataset.index);
      const c = this.state.classes[idx];
      if (!c) return;
      c.targetLevel = Math.max(c.baseLevel, Math.min(15, c.targetLevel + (action === "cur-inc" ? 1 : -1)));
      return this.render();
    }
    if (action === "learn-class") {
      const s = this.catalog.skills.find((x) => x.uuid === el.dataset.uuid);
      if (!s) return;
      this.state.newClasses.push({
        uuid: s.uuid,
        name: s.name,
        img: s.img,
        exptable: s.exptable,
        skilltype: s.skilltype,
        baseLevel: 0,
        targetLevel: 1,
      });
      return this.render();
    }
    if (action === "new-inc" || action === "new-dec") {
      const idx = Number(el.dataset.index);
      const c = this.state.newClasses[idx];
      if (!c) return;
      c.targetLevel = Math.max(0, Math.min(15, c.targetLevel + (action === "new-inc" ? 1 : -1)));
      if (c.targetLevel === 0) this.state.newClasses.splice(idx, 1);
      return this.render();
    }
    if (action === "growth-inc" || action === "growth-dec") {
      const k = el.dataset.key;
      const cur = Number(this.state.growths[k]) || 0;
      this.state.growths[k] = Math.max(0, cur + (action === "growth-inc" ? 1 : -1));
      return this.render();
    }
    if (action === "reset-pending") {
      this.state = buildLevelUpStateFromActor(this.actor);
      return this.render();
    }
    if (action === "apply-levelup") {
      return this._applyToActor();
    }
  }

  _handleField(el) {
    const field = el.dataset.field;
    if (field === "xpDelta") this.state.xpDelta = Number(el.value) || 0;
    else if (field === "xpReason") this.state.xpReason = el.value;
    else if (field === "classSearch") this.classSearch = el.value;
    else if (field.startsWith("newFeat.")) {
      const lv = Number(field.split(".")[1]);
      const feat = this.catalog.feats.find((f) => f.uuid === el.value);
      if (feat) this.state.newFeats[lv] = { uuid: feat.uuid, name: feat.name, img: feat.img };
      else delete this.state.newFeats[lv];
    }
    this.render();
  }

  async _applyToActor() {
    try {
      const mutations = buildLevelUpMutations(this.state, this.actor);
      const uuids = mutations.itemCreates.map((c) => c.uuid).filter(Boolean);
      const resolved = await resolveUuids(uuids);

      if (mutations.itemUpdates.length) {
        await this.actor.updateEmbeddedDocuments("Item", mutations.itemUpdates);
      }

      const toCreate = mutations.itemCreates.map((spec) => {
        const base = spec.uuid && resolved[spec.uuid] ? JSON.parse(JSON.stringify(resolved[spec.uuid])) : null;
        if (base) delete base._id;
        if (spec.kind === "skill") {
          const item = base ?? { name: spec.name, type: "skill", img: spec.img || "icons/svg/book.svg", system: {} };
          item.system ??= {};
          item.system.skilllevel = spec.level;
          item.system.exptable = spec.exptable;
          if (spec.skilltype) item.system.skilltype = spec.skilltype;
          return item;
        }
        const feat = base ?? { name: spec.name, type: "combatability", img: spec.img || "icons/svg/sword.svg", system: {} };
        feat.system ??= {};
        feat.system.featSource = "slot";
        feat.system.featLevel = spec.featLevel;
        return feat;
      });

      if (toCreate.length) {
        await this.actor.createEmbeddedDocuments("Item", toCreate);
      }

      await this.actor.update(mutations.actorUpdate);
      ui.notifications.info(`Applied level-up to "${this.actor.name}" (${mutations.spentNow} XP spent).`);
      this.close();
    } catch (err) {
      console.error("sw25-ce-charbuilder | Level-Up apply failed:", err);
      ui.notifications.error(`Failed to apply level-up: ${err.message}`);
    }
  }
}
