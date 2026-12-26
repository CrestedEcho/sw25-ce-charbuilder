import { ABIL_META } from "../../data/rules-data.mjs";
import { loadCatalog, resolveUuids } from "../compendium-loader.mjs";
import { buildLevelUpMutations, buildLevelUpStateFromActor, levelSnapshot } from "../rules/actor-export.mjs";
import { adventurerLevel, levelStepCost, unlockedFeatSlots } from "../rules/exp.mjs";

import { requireCoreRules } from "../rules/ce-bridge.mjs";
import { validateLevelUp } from "../rules/validation.mjs";

const activeActors=new Set();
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
    // ApplicationV2.state is a read-only lifecycle getter, not wizard data.
    this.builderState = buildLevelUpStateFromActor(this.actor);
    this.catalog = null;
    this.classSearch = "";
  }

  get title() {
    return `Level Up — ${this.actor?.name ?? "Character"}`;
  }

  async _prepareContext() {
    if (!this.catalog) this.catalog = await loadCatalog();
    const mutations = buildLevelUpMutations(this.builderState, this.actor);

    const existingNames = new Set([
      ...this.builderState.classes.map((c) => c.name.toLowerCase()),
      ...this.builderState.newClasses.map((c) => c.name.toLowerCase()),
    ]);

    const currentClasses = this.builderState.classes.map((c) => ({
      ...c,
      nextCost: c.targetLevel < 15 ? levelStepCost(c.exptable, c.targetLevel + 1) : 0,
      canDec: c.targetLevel > c.baseLevel,
      canInc: c.targetLevel < 15,
      changed: c.targetLevel > c.baseLevel,
    }));

    const newClasses = this.builderState.newClasses.map((c, idx) => ({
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
      ...this.builderState.classes.map((c) => ({ level: c.targetLevel })),
      ...this.builderState.newClasses.map((c) => ({ level: c.targetLevel })),
    ];
    const baseAdv = adventurerLevel(this.builderState.classes.map((c) => ({ level: c.baseLevel })));
    const nextAdv = adventurerLevel(allLevels);
    const existingSet = new Set(this.builderState.existingSlotLevels);
    const newlyUnlockedSlots = unlockedFeatSlots(nextAdv)
      .filter((lv) => !existingSet.has(lv))
      .map((lv) => ({ level: lv, picked: this.builderState.newFeats?.[lv] ?? null }));

    const growthRows = ABIL_META.map((m) => ({
      ...m,
      current: Number(this.actor?.system?.abilities?.[m.key]?.valuegrowth) || 0,
      add: Number(this.builderState.growths?.[m.key]) || 0,
    }));

    const hpGain = (nextAdv - baseAdv) * 3;
    const hasPending =
      mutations.spentNow > 0 ||
      Number(this.builderState.xpDelta) !== 0 ||
      Object.values(this.builderState.growths).some((v) => v > 0) ||
      Object.keys(this.builderState.newFeats).length > 0;

    return {
      actor: this.actor,
      state: this.builderState,
      mutations,
      currentClasses,
      newClasses,
      learnable,
      classSearch: this.classSearch,
      baseAdv,
      nextAdv,
      hpGain,
      isGM:!!game.user.isGM,
      errors:validateLevelUp(this.builderState,this.actor,mutations),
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
      const c = this.builderState.classes[idx];
      if (!c) return;
      c.targetLevel = Math.max(c.baseLevel, Math.min(15, c.targetLevel + (action === "cur-inc" ? 1 : -1)));
      this._pruneFeats();
      return this.render();
    }
    if (action === "learn-class") {
      const s = this.catalog.skills.find((x) => x.uuid === el.dataset.uuid);
      if (!s) return;
      this.builderState.newClasses.push({
        uuid: s.uuid,
        name: s.name,
        img: s.img,
        exptable: s.exptable,
        skilltype: s.skilltype,
        baseLevel: 0,
        targetLevel: 1,system:s.system,flags:s.flags,
      });
      return this.render();
    }
    if (action === "new-inc" || action === "new-dec") {
      const idx = Number(el.dataset.index);
      const c = this.builderState.newClasses[idx];
      if (!c) return;
      c.targetLevel = Math.max(0, Math.min(15, c.targetLevel + (action === "new-inc" ? 1 : -1)));
      if (c.targetLevel === 0) this.builderState.newClasses.splice(idx, 1);
      this._pruneFeats();
      return this.render();
    }
    if (action === "growth-inc" || action === "growth-dec") {
      if(!game.user.isGM)return ui.notifications.warn("Use the system Growth roll to claim earned growths. Manual growth is GM only.");
      const k = el.dataset.key;
      const cur = Number(this.builderState.growths[k]) || 0;
      this.builderState.growths[k] = Math.max(0, cur + (action === "growth-inc" ? 1 : -1));
      return this.render();
    }
    if (action === "reset-pending") {
      this.builderState = buildLevelUpStateFromActor(this.actor);
      return this.render();
    }
    if (action === "apply-levelup") {
      return this._applyToActor();
    }
  }

  _handleField(el) {
    const field = el.dataset.field;
    if (field === "xpDelta" && game.user.isGM) this.builderState.xpDelta = Number(el.value) || 0;
    else if(field==="overrideReason"&&game.user.isGM)this.builderState.overrideReason=el.value;
    else if (field === "xpReason") this.builderState.xpReason = el.value;
    else if (field === "classSearch") this.classSearch = el.value;
    else if (field.startsWith("newFeat.")) {
      const lv = Number(field.split(".")[1]);
      const feat = this.catalog.feats.find((f) => f.uuid === el.value);
      if (feat) this.builderState.newFeats[lv] = { ...feat };
      else delete this.builderState.newFeats[lv];
    }
    this.render();
  }

  _pruneFeats(){
    const adv=adventurerLevel([...this.builderState.classes,...this.builderState.newClasses].map(c=>({level:c.targetLevel})));
    for(const lv of Object.keys(this.builderState.newFeats))if(!unlockedFeatSlots(adv).includes(Number(lv)))delete this.builderState.newFeats[lv];
  }

  async _applyToActor() {
    if(this._committing||activeActors.has(this.actor?.id))return;
    this._committing=true;activeActors.add(this.actor?.id);
    const operationId=globalThis.foundry?.utils?.randomID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2);
    let createdIds=[],appliedClasses=false,committed=false;
    const opts={sw25Slot:true};
    let mutations;
    try {
      const ce=requireCoreRules();
      if(!this.actor?.isOwner||this.actor.type!=="character")throw new Error("Character ownership required.");
      if(levelSnapshot(this.actor)!==this.builderState.snapshot)throw new Error("Actor progression changed since opening. Reset Pending and review.");
      mutations=buildLevelUpMutations(this.builderState,this.actor);
      const errors=validateLevelUp(this.builderState,this.actor,mutations,ce);
      const gmAdjustment=Number(this.builderState.xpDelta)!==0||Object.values(this.builderState.growths).some(v=>v!==0);
      if(errors.length||gmAdjustment){
        if(!game.user.isGM)throw new Error([...errors,gmAdjustment?"Manual XP/growth is GM-only; claim growth using CE's growth roll.":""].filter(Boolean).join("; "));
        if(!String(this.builderState.overrideReason??"").trim())throw new Error("Enter a GM adjustment/override reason: "+errors.join("; "));
        if(!await foundry.applications.api.DialogV2.confirm({window:{title:"Approve GM adjustment"},content:"Apply these explicit GM adjustments/deviations to the character?",rejectClose:false}))return;
      }
      const uuids=mutations.itemCreates.map(c=>c.uuid);
      const resolved=await resolveUuids(uuids);
      if(uuids.some(u=>!u||!resolved[u]))throw new Error("A class or feat document no longer exists. Refresh and re-select.");
      if(levelSnapshot(this.actor)!==this.builderState.snapshot)throw new Error("Actor changed while resolving documents; Reset Pending.");
      const toCreate=mutations.itemCreates.map(spec=>{
        const base=structuredClone(resolved[spec.uuid]);delete base._id;
        if(base.type!==spec.kind)throw new Error("Wrong item type for "+spec.name);
        base.system??={};
        base.flags??={};base.flags["sw25-ce-charbuilder"]={...base.flags["sw25-ce-charbuilder"],operationId};
        if(spec.kind==="skill")Object.assign(base.system,{skilllevel:spec.level,exptable:spec.exptable,skilltype:spec.skilltype??base.system.skilltype});
        else Object.assign(base.system,{featSource:"slot",featLevel:spec.featLevel,equip:true});
        return base;
      });
      // These writes only touch selected progression; class grants are deferred until committed.
      if(toCreate.length){const created=await this.actor.createEmbeddedDocuments("Item",toCreate,opts);createdIds=created.map(i=>i.id);}
      if(mutations.itemUpdates.length){appliedClasses=true;await this.actor.updateEmbeddedDocuments("Item",mutations.itemUpdates,opts);}
      mutations.actorUpdate["flags.sw25-ce-charbuilder.lastOperation"]=operationId;
      await this.actor.update(mutations.actorUpdate);
      committed=true;
      try {
        const ids=new Set([...mutations.itemUpdates.map(i=>i._id),...createdIds]);
        for(const c of this.actor.items.filter(i=>i.type==="skill"&&ids.has(i.id)))await game.sw25.rules.syncGrants(this.actor,c,{prompt:true});
      } catch(e){ui.notifications.warn("Level up saved; class grants need CE resync: "+e.message);}
      ui.notifications.info(`Applied level-up to "${this.actor.name}" (${mutations.spentNow} XP spent).`);
      this.close();
    }catch(err){
      console.error("sw25-ce-charbuilder | Level-Up apply failed:",err);
      if(this.actor?.flags?.["sw25-ce-charbuilder"]?.lastOperation===operationId)committed=true;
      const tagged=[...(this.actor?.items??[])].filter(i=>i.flags?.["sw25-ce-charbuilder"]?.operationId===operationId).map(i=>i.id);
      createdIds=[...new Set([...createdIds,...tagged])];
      if(!committed&&(createdIds.length||appliedClasses)){
        try{
          if(appliedClasses)await this.actor.updateEmbeddedDocuments("Item",this.builderState.classes.filter(c=>c.targetLevel>c.baseLevel).map(c=>({_id:c.itemId,"system.skilllevel":c.baseLevel})),opts);
          if(createdIds.length)await this.actor.deleteEmbeddedDocuments("Item",createdIds,opts);
        }catch(rollbackError){ui.notifications.error("Rollback incomplete. Review actor before retrying: "+rollbackError.message);}
      }
      ui.notifications.error("Failed to apply level-up: "+err.message);
    } finally{this._committing=false;activeActors.delete(this.actor?.id);}
  }
}
