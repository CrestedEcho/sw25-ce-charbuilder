import {
  ABIL_KEYS,
  ADVENTURER_RANKS,
  CLASS_NEEDED_ITEMS,
  HIGH_LEVEL_TABLE,
  HISTORY_PROMPTS,
  MOTIVATION_PROMPTS,
  birthsForRace,
} from "../../data/rules-data.mjs";
import { loadCatalog, clearCatalogCache, resolveUuids } from "../compendium-loader.mjs";
import { parseRaceDice, pointBuyCostForRoll, pointBuySummary } from "../rules/abilities.mjs";
import { buildActorUpdateData, buildEmbeddedItemsData, createDefaultState } from "../rules/actor-export.mjs";
import { computeDerivedStats } from "../rules/derived.mjs";
import { classExpCost, expTableFor, levelStepCost, unlockedFeatSlots } from "../rules/exp.mjs";
import { requireCoreRules } from "../rules/ce-bridge.mjs";
import { evaluateIssues, blockingIssues } from "../rules/validation.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const STEPS = [
  { id: "start", num: 1, label: "Start" },
  { id: "race", num: 2, label: "Race" },
  { id: "abilities", num: 3, label: "Abilities" },
  { id: "classes", num: 4, label: "Classes" },
  { id: "equipment", num: 5, label: "Equipment" },
  { id: "details", num: 6, label: "Details" },
  { id: "review", num: 7, label: "Review" },
];

export class CharacterCreatorApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "sw25-ce-charbuilder-creator",
    classes: ["sw25-cb", "sw25-cb-creator"],
    tag: "div",
    window: { title: "SW2.5 Character Creator", resizable: true },
    position: { width: 1120, height: 760 },
  };

  static PARTS = {
    main: { template: "modules/sw25-ce-charbuilder/templates/creator.hbs", scrollable: [".cb-main-scroll", ".cb-sidebar-scroll"] },
  };

  constructor(options = {}) {
    super(options);
    this.actor = options.actor ?? null;
    const saved = this.actor?.flags?.["sw25-ce-charbuilder"]?.state;
    this.state = saved
      ? createDefaultState({ ...JSON.parse(JSON.stringify(saved)), actorId: this.actor.id })
      : createDefaultState({
          actorId: this.actor?.id ?? null,
          name: this.actor?.name ?? "",
          img: this.actor?.img ?? "icons/svg/mystery-man.svg",
        });
    this.step = "start";
    this.catalog = null;
    this.rolledSets = []; // For "Roll 3 Sets & Pick"
    this.filters = {
      raceSearch: "",
      classSearch: "",
      featSearch: "",
      equipSearch: "",
      equipType: "all",
      equipRank: "all",
      equipMaxPrice: "",
      equipHideHeavy: false,
      equipFreeMode: false,
    };
  }

  async _prepareContext() {
    if (!this.catalog) this.catalog = await loadCatalog();
    const derived = computeDerivedStats(this.state);
    const issues = evaluateIssues(this.state, derived);
    const stepIdx = STEPS.findIndex((s) => s.id === this.step);

    // Filtered Races
    const rq = this.filters.raceSearch.trim().toLowerCase();
    const races = this.catalog.races
      .filter((r) => !rq || r.name.toLowerCase().includes(rq) || r.source.toLowerCase().includes(rq))
      .map((r) => ({ ...r, selected: this.state.race?.uuid === r.uuid || this.state.race?.name === r.name }));

    const births = birthsForRace(this.state.race?.name ?? "").map((b) => ({
      ...b,
      selected: this.state.background?.id === b.id,
      classText: b.classes?.length ? b.classes.map((c) => `${c.name} Lv ${c.level}`).join(", ") : "None",
    }));

    // Abilities context
    const pb = pointBuySummary(this.state.abilities, this.state.raceDice, this.state.pointBuyBudget);
    const abilityRows = ABIL_KEYS.map((k) => {
      const a = derived.abilities[k];
      const pbCost = a.roll === "" ? null : pointBuyCostForRoll(a.diceRaw, a.roll);
      return { ...a, pbCost };
    });

    // Classes context
    const cq = this.filters.classSearch.trim().toLowerCase();
    const classByName = new Map(this.state.classes.map((c) => [c.name.toLowerCase(), c]));
    const classRows = this.catalog.skills
      .filter((s) => !cq || s.name.toLowerCase().includes(cq))
      .map((s) => {
        const picked = classByName.get(s.name.toLowerCase());
        const level = picked?.level ?? 0;
        const freeLevel = picked?.freeLevel ?? 0;
        const nextCost = level < 15 ? levelStepCost(s.exptable, level + 1) : 0;
        const spent = level > freeLevel ? classExpCost(s.exptable, level, freeLevel) : 0;
        return { ...s, level, freeLevel, nextCost, spent, canDec: level > freeLevel, canInc: level < 15 };
      });

    // Combat Feat slots
    const fq = this.filters.featSearch.trim().toLowerCase();
    const filteredFeats = this.catalog.feats.filter((f) => {
      if (!this.state.vagrantFeats && f.vagrant) return false;
      return !fq || f.name.toLowerCase().includes(fq);
    });
    const featSlotRows = unlockedFeatSlots(derived.advLevel).map((lv) => ({
      level: lv,
      picked: this.state.featSlots?.[lv] ?? null,
    }));

    // Equipment context
    const eq = this.filters.equipSearch.trim().toLowerCase();
    const maxP = this.filters.equipMaxPrice !== "" ? Number(this.filters.equipMaxPrice) : null;
    const strScore = derived.abilities.str.score;
    const equipCatalog = this.catalog.equipment
      .filter((e) => {
        if (this.filters.equipType !== "all" && e.type !== this.filters.equipType) return false;
        if (this.filters.equipRank !== "all" && e.rank !== this.filters.equipRank) return false;
        if (maxP != null && Number.isFinite(maxP) && e.price > maxP) return false;
        if (this.filters.equipHideHeavy && e.reqstr > (this.state.classes.some(c=>c.name==="Fencer"&&c.level>0)&&!this.state.classes.some(c=>["Fighter","Grappler","Battle Dancer"].includes(c.name)&&c.level>0)?Math.ceil(strScore/2):strScore)) return false;
        if (eq && !e.name.toLowerCase().includes(eq) && !e.category.toLowerCase().includes(eq)) return false;
        return true;
      })
      .slice(0, 120);

    const neededItems = [];
    for (const c of this.state.classes) {
      if (c.level <= 0) continue;
      const list = CLASS_NEEDED_ITEMS[c.name.toLowerCase()];
      if (list) neededItems.push({ className: c.name, items: list.join(", ") });
    }

    return {
      state: this.state,
      derived,
      issues,
      steps: STEPS.map((s) => ({ ...s, active: s.id === this.step })),
      step: this.step,
      hasPrev: stepIdx > 0,
      hasNext: stepIdx < STEPS.length - 1,
      highLevels: HIGH_LEVEL_TABLE,
      activeHighLevel: HIGH_LEVEL_TABLE.find((r) => r.id === String(this.state.highLevelTarget)) ?? HIGH_LEVEL_TABLE[0],
      races,
      births,
      abilityRows,
      pointBuy: pb,
      rolledSets: this.rolledSets,
      classRows,
      featSlotRows,
      filteredFeats,
      equipCatalog,
      neededItems,
      ranks: ADVENTURER_RANKS,
      filters: this.filters,
      isEditingExisting: !!this.actor,
      isGM: !!game.user.isGM,
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    if (!root) return;

    // Click actions
    root.querySelectorAll("[data-action]").forEach((el) => {
      el.addEventListener("click", (ev) => this._handleAction(ev, el));
    });

    // Inputs & selects
    root.querySelectorAll("[data-field]").forEach((el) => {
      const evt = el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input";
      el.addEventListener(evt, (ev) => this._handleField(ev, el));
    });

    // Live filter inputs (keep focus by only re-rendering on change/enter or debounced)
    root.querySelectorAll("[data-filter]").forEach((el) => {
      const evt = el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "change";
      el.addEventListener(evt, () => {
        const key = el.dataset.filter;
        this.filters[key] = el.type === "checkbox" ? el.checked : el.value;
        this.render();
      });
    });
  }

  async _handleAction(ev, el) {
    ev.preventDefault();
    const action = el.dataset.action;

    if (action === "go-step") {
      this.step = el.dataset.step;
      return this.render();
    }
    if (action === "prev-step" || action === "next-step") {
      const i = STEPS.findIndex((s) => s.id === this.step);
      const next = action === "prev-step" ? Math.max(0, i - 1) : Math.min(STEPS.length - 1, i + 1);
      this.step = STEPS[next].id;
      return this.render();
    }
    if (action === "refresh-catalog") {
      clearCatalogCache();
      this.catalog = await loadCatalog(true);
      ui.notifications.info("Compendium catalog refreshed.");
      return this.render();
    }
    if (action === "dismiss-issue") {
      const id = el.dataset.id;
      if (id && !this.state.dismissedIssues.includes(id)) this.state.dismissedIssues.push(id);
      return this.render();
    }
    if (action === "restore-issues") {
      this.state.dismissedIssues = [];
      return this.render();
    }
    if (action === "set-creation-type") {
      this.state.creationType = el.dataset.type;
      if (this.state.creationType === "normal") {
        this.state.startingXp = this.state.background?.xp ?? 3000;
        this.state.startingMoney = 1200;
        this.state.startingGrowths = 0;
        this.state.reputation = 0;
        this.state.swordShards = 0;
        this.state.abyssShards = 0;
      } else {
        this._applyHighLevelPreset(this.state.highLevelTarget || "3-4");
      }
      return this.render();
    }
    if (action === "select-race") {
      const race = this.catalog.races.find((r) => r.uuid === el.dataset.uuid);
      if (!race) return;
      this.state.race = race;
      this.state.raceDice = { ...race.dice };
      this.state.background = null;
      this.state.classes=[]; this.state.featSlots={}; this.state.extraFeats=[]; this.state.equipment=[];
      this.state.abilities=createDefaultState().abilities; this.state.bases=createDefaultState().bases; this.rolledSets=[];
      this._syncRaceLanguages(race);
      return this.render();
    }
    if (action === "select-birth") {
      const births = birthsForRace(this.state.race?.name ?? "");
      const birth = births.find((b) => b.id === el.dataset.birthId);
      if (!birth) return;
      this.state.background = birth;
      this.state.featSlots={}; this.state.extraFeats=[];
      if(birth.custom) this._applyBackgroundClasses([]);
      if (!birth.custom) {
        this.state.bases = { skill: birth.skill, body: birth.body, mind: birth.mind };
        for(const key of Object.keys(this.state.bases)) if(typeof this.state.bases[key]==="string"){
          const die=await new Roll("2d6").evaluate(); this.state.bases[key]=die.total;
          await die.toMessage?.({flavor:"Background "+key+" roll"});
        }
        if (this.state.creationType === "normal") this.state.startingXp = birth.xp;
        else this._applyHighLevelPreset(this.state.highLevelTarget || "3-4");
        this._applyBackgroundClasses(birth.classes ?? []);
      }
      return this.render();
    }
    if (action === "set-ability-mode") {
      this.state.abilityMode = el.dataset.mode;
      return this.render();
    }
    if (action === "roll-one") {
      const k = el.dataset.key;
      const parsed = parseRaceDice(this.state.raceDice[k]);
      const roll = await new Roll(parsed.formula).evaluate();
      this.state.abilities[k].roll = roll.total;
      await roll.toMessage?.({flavor:"Creation "+k.toUpperCase()+" roll"});
      return this.render();
    }
    if (action === "roll-all") {
      for (const k of ABIL_KEYS) {
        const parsed = parseRaceDice(this.state.raceDice[k]);
        const roll = await new Roll(parsed.formula).evaluate();
        this.state.abilities[k].roll = roll.total;
        await roll.toMessage?.({flavor:"Creation "+k.toUpperCase()+" roll"});
      }
      return this.render();
    }
    if (action === "roll-3-sets") {
      this.rolledSets = [];
      for (let s = 0; s < 3; s++) {
        const vals = {};
        let total = 0;
        for (const k of ABIL_KEYS) {
          const parsed = parseRaceDice(this.state.raceDice[k]);
          const roll = await new Roll(parsed.formula).evaluate();
          vals[k] = roll.total;
          await roll.toMessage?.({flavor:"Creation set "+(s+1)+" "+k.toUpperCase()});
          total += roll.total;
        }
        this.rolledSets.push({ index: s + 1, vals, total });
      }
      return this.render();
    }
    if (action === "apply-avg-growth") {
      const mode = el.dataset.mode;
      const row = HIGH_LEVEL_TABLE.find((r) => r.id === String(this.state.highLevelTarget));
      const dist = row?.averageGrowths?.[mode];
      if (Array.isArray(dist)) {
        ABIL_KEYS.forEach((k, i) => { this.state.abilities[k].growth = dist[i] ?? 0; });
      }
      return this.render();
    }
    if (action === "pick-rolled-set") {
      const idx = Number(el.dataset.index);
      const set = this.rolledSets[idx];
      if (!set) return;
      for (const k of ABIL_KEYS) this.state.abilities[k].roll = set.vals[k];
      return this.render();
    }
    if (action === "class-inc" || action === "class-dec") {
      const name = el.dataset.name;
      const skill = this.catalog.skills.find((s) => s.name === name);
      if (!skill) return;
      let entry = this.state.classes.find((c) => c.name.toLowerCase() === name.toLowerCase());
      if (!entry && action === "class-inc") {
        entry = { uuid: skill.uuid, name: skill.name, img: skill.img, exptable: skill.exptable, skilltype: skill.skilltype, level: 0, freeLevel: 0,system:skill.system,flags:skill.flags };
        this.state.classes.push(entry);
      }
      if (!entry) return;
      entry.level = Math.max(entry.freeLevel??0, Math.min(15, entry.level + (action === "class-inc" ? 1 : -1)));
      if (entry.level === 0 && !entry.freeLevel) {
        this.state.classes = this.state.classes.filter((c) => c !== entry);
      }
      for(const lv of Object.keys(this.state.featSlots)) if(!unlockedFeatSlots(computeDerivedStats(this.state).advLevel).includes(Number(lv))) delete this.state.featSlots[lv];
      return this.render();
    }
    if (action === "clear-feat-slot") {
      delete this.state.featSlots[Number(el.dataset.level)];
      return this.render();
    }
    if (action === "add-extra-feat") {
      if(!game.user.isGM)return ui.notifications.warn("Class bonus feats are granted by CE.");
      const sel = this.element.querySelector("[data-extra-feat-select]");
      const uuid = sel?.value;
      const feat = this.catalog.feats.find((f) => f.uuid === uuid);
      if (feat && !this.state.extraFeats.some((f) => f.uuid === feat.uuid)) {
        this.state.extraFeats.push({ ...feat });
      }
      return this.render();
    }
    if (action === "remove-extra-feat") {
      const idx = Number(el.dataset.index);
      this.state.extraFeats.splice(idx, 1);
      return this.render();
    }
    if (action === "add-language") {
      const input = this.element.querySelector("[data-new-lang]");
      const name = String(input?.value ?? "").trim();
      if (name && !this.state.languages.some((l) => l.name.toLowerCase() === name.toLowerCase())) {
        this.state.languages.push({ name, speak: true, read: true, source: "Custom" });
      }
      return this.render();
    }
    if (action === "remove-language") {
      this.state.languages.splice(Number(el.dataset.index), 1);
      return this.render();
    }
    if (action === "buy-item") {
      const item = this.catalog.equipment.find((e) => e.uuid === el.dataset.uuid);
      if (!item) return;
      const free = !!game.user.isGM && !!this.filters.equipFreeMode;
      const existing = this.state.equipment.find((e) => e.uuid === item.uuid && e.free === free);
      if (existing) existing.qty += 1;
      else {
        this.state.equipment.push({
          uuid: item.uuid,
          name: item.name,
          type: item.type,
          img: item.img,
          price: item.price,
          qty: 1,
          free,
          equipped: false,
          system:item.system,flags:item.flags,reqstr:item.reqstr,category:item.category,usage:item.usage,rank:item.rank,
          defense: item.defense,
          dodge: item.dodge,
        });
      }
      return this.render();
    }
    if (action === "remove-equipment") {
      this.state.equipment.splice(Number(el.dataset.index), 1);
      return this.render();
    }
    if (action === "toggle-equip") {
      const eq = this.state.equipment[Number(el.dataset.index)];
      if (eq&&["weapon","armor","accessory"].includes(eq.type)) eq.equipped = !eq.equipped;
      return this.render();
    }
    if (action === "roll-history") {
      const pick = HISTORY_PROMPTS[Math.floor(Math.random() * HISTORY_PROMPTS.length)];
      this.state.details.history = this.state.details.history ? `${this.state.details.history}\n${pick}` : pick;
      return this.render();
    }
    if (action === "roll-motivation") {
      this.state.details.motivation = MOTIVATION_PROMPTS[Math.floor(Math.random() * MOTIVATION_PROMPTS.length)];
      return this.render();
    }
    if (action === "finish-character") {
      return this._commitToFoundry();
    }
  }

  _handleField(ev, el) {
    const field = el.dataset.field;
    const val = el.type === "checkbox" ? el.checked : el.value;

    if (field === "name") this.state.name = val;
    else if(field==="overrideReason"&&game.user.isGM)this.state.overrideReason=val;
    else if (field === "highLevelTarget") {
      this.state.highLevelTarget = String(val || "3-4");
      this._applyHighLevelPreset(this.state.highLevelTarget);
      return this.render();
    } else if (["startingXp", "xpCorrection", "startingMoney", "startingGrowths", "reputation", "swordShards", "abyssShards", "pointBuyBudget"].includes(field)) {
      if(!game.user.isGM)return;
      this.state[field] = Number(val) || 0;
      return this.render();
    } else if (field.startsWith("base.")) {
      this.state.bases[field.split(".")[1]] = Number(val) || 0;
      return this.render();
    } else if (field.startsWith("ab.")) {
      const [, k, prop] = field.split(".");
      this.state.abilities[k][prop] = val === "" ? "" : Number(val);
      return this.render();
    } else if (field === "vagrantFeats") {
      this.state.vagrantFeats = !!val;
      return this.render();
    } else if (field.startsWith("featSlot.")) {
      const lv = Number(field.split(".")[1]);
      const feat = this.catalog.feats.find((f) => f.uuid === val);
      if (feat) this.state.featSlots[lv] = { ...feat };
      else delete this.state.featSlots[lv];
      return this.render();
    } else if (field.startsWith("lang.")) {
      const [, idxStr, prop] = field.split(".");
      const lang = this.state.languages[Number(idxStr)];
      if (lang) lang[prop] = !!val;
    } else if (field.startsWith("details.")) {
      this.state.details[field.split(".")[1]] = val;
    }
  }

  _applyHighLevelPreset(tierId) {
    const row = HIGH_LEVEL_TABLE.find((r) => r.id === String(tierId));
    if (!row) return;
    const bgBaseXp = this.state.background?.xp ?? 3000;
    this.state.startingXp = bgBaseXp + row.additionalXp;
    this.state.startingMoney = row.gamel;
    this.state.startingGrowths = row.growths;
    this.state.reputation = row.rep;
    this.state.swordShards = row.swordShards;
    this.state.abyssShards = row.abyssShards;
  }

  _applyBackgroundClasses(bgClasses) {
    // Reconcile old free classes instead of silently granting extra XP.
    this.state.classes=this.state.classes.map(c=>({...c,level:c.level-(c.freeLevel??0),freeLevel:0})).filter(c=>c.level>0);
    for (const bc of bgClasses) {
      const skill = this.catalog.skills.find((s) => s.name.toLowerCase() === bc.name.toLowerCase());
      let entry = this.state.classes.find((c) => c.name.toLowerCase() === bc.name.toLowerCase());
      if(!skill) {ui.notifications.warn("Missing required class: "+bc.name+". Refresh catalog before creating.");continue;}
      if (!entry) {
        entry = {
          uuid: skill.uuid,
          name: skill?.name ?? bc.name,
          img: skill?.img ?? "icons/svg/book.svg",
          exptable: skill?.exptable ?? expTableFor({ name: bc.name }),
          skilltype: skill?.skilltype ?? "otherskill",
          level: bc.level,
          freeLevel: bc.level,system:skill.system,flags:skill.flags,
        };
        this.state.classes.push(entry);
      } else {
        entry.freeLevel = bc.level;
        entry.level += bc.level;
      }
    }
  }

  _syncRaceLanguages(race) {
    const kept = this.state.languages.filter((l) => l.source !== "Race" && l.source !== "All PCs");
    const name=String(race.name??"").toLowerCase();
    const fixed={human:["Trade Common"],elf:["Trade Common","Elvish"],shadow:["Trade Common","Shadow"],dwarf:["Trade Common","Dwarven"],fluorite:["Trade Common"],abyssborn:["Trade Common"]};
    for(const language of fixed[name]??[])if(!kept.some(l=>l.name.toLowerCase()===language.toLowerCase()))kept.push({name:language,speak:true,read:true,source:"Race"});
    // Descriptive race prose is NOT a list of language names; player selects remaining languages manually.
    this.state.languages = kept;
  }

  async _commitToFoundry() {
    if(this.actor) return ui.notifications.warn("Existing actors are not supported in the creator. Use Level Up.");
    if(this._committing)return;
    this._committing=true;
    let actor=null;
    try {
      const ce=requireCoreRules();
      if(!ce.applyRace||!ce.equipToSlot||!ce.slotAccepts||!ce.ensureDefaultChecks)throw new Error("Updated CE race and equipment APIs unavailable.");
      const issues=evaluateIssues(this.state,computeDerivedStats(this.state));
      const blocked=blockingIssues(issues);
      if(blocked.length){
        if(!game.user.isGM)throw new Error(blocked.map(i=>i.message).join("; "));
        if(!String(this.state.overrideReason??"").trim())throw new Error("Resolve all errors or enter a GM homebrew override reason: "+blocked.map(i=>i.message).join("; "));
        if(!await foundry.applications.api.DialogV2.confirm({window:{title:"Approve rule deviations"},content:"Create this new character with the explicitly recorded GM override?",rejectClose:false}))return;
      }
      const uuids=[this.state.race?.uuid,...this.state.classes.filter(c=>c.level>0).map(c=>c.uuid),...Object.values(this.state.featSlots).map(f=>f?.uuid),...this.state.extraFeats.map(f=>f.uuid),...this.state.equipment.map(e=>e.uuid)];
      const resolved=await resolveUuids(uuids);
      if(uuids.some(u=>!u||!resolved[u]))throw new Error("One or more catalog entries cannot be resolved. Refresh catalog and re-select.");
      const expected=[[this.state.race,"race"],...this.state.classes.filter(c=>c.level>0).map(c=>[c,"skill"]),...Object.values(this.state.featSlots).map(f=>[f,"combatability"]),...this.state.extraFeats.map(f=>[f,"combatability"]),...this.state.equipment.map(e=>[e,e.type])];
      for(const [entry,type] of expected){
        const doc=resolved[entry.uuid];
        if(doc.type!==type||doc.name!==entry.name)throw new Error("Catalog identity changed for "+entry.name+". Refresh and re-select.");
        entry.system=doc.system;entry.flags=doc.flags;
      }
      // The resolved documents are authoritative even when catalog changed during a wizard session.
      const postErrors=blockingIssues(evaluateIssues(this.state,computeDerivedStats(this.state)));
      if(postErrors.some(i=>!blocked.some(b=>b.id===i.id)))throw new Error("Catalog rules changed; review the new validation errors before creating.");
      const actorUpdate=buildActorUpdateData(this.state);
      const items=buildEmbeddedItemsData(this.state,resolved,{strict:true});
      const raceObj=structuredClone(resolved[this.state.race.uuid]);delete raceObj._id;
      if(raceObj.type!=="race")throw new Error("Invalid race item.");
      // Create a new actor only. No existing actor is ever mutated or deleted by this workflow.
      actor=await Actor.create({name:actorUpdate.name,type:"character",img:actorUpdate.img,flags:{"sw25-ce":{managedRacialChecks:true}}},{sw25SkipDefaultChecks:true});
      await ce.ensureDefaultChecks(actor);
      const [race]=await actor.createEmbeddedDocuments("Item",[raceObj],{sw25SkipRaceApply:true,sw25Slot:true});
      await ce.applyRace(actor,race);
      const equipment=items.filter(i=>["weapon","armor","accessory"].includes(i.type));
      const desired=equipment.map(i=>i.system.equip);
      for(const gear of equipment)gear.system.equip=false;
      const created=await actor.createEmbeddedDocuments("Item",items,{sw25Slot:true});
      delete actorUpdate["system.hp.value"];delete actorUpdate["system.mp.value"];
      await actor.update(actorUpdate);
      // Intentionally equip only selected gear through CE's slot writer, never by setting flags alone.
      const gearDocs=created.filter(i=>["weapon","armor","accessory"].includes(i.type));
      for(let j=0;j<gearDocs.length;j++)if(desired[j]){
        const gear=gearDocs[j],slots=actor.system.equipSlots??{};
        const choices=["mainHand","offHand","armor","shield","head","face","ear","neck","back","rhand","lhand","waist","feet"];
        const slot=choices.find(k=>!slots[k]&&ce.slotAccepts(k,gear) && !(k==="offHand"&&(/2H/.test(gear.system?.usage??"")||/2H/.test(actor.items.get(slots.mainHand)?.system?.usage??""))));
        if(!slot || !await ce.equipToSlot(actor,slot,gear,{quiet:true}))ui.notifications.warn(gear.name+" was stowed: no compatible free slot.");
      }
      for(const cls of created.filter(i=>i.type==="skill"))await game.sw25.rules.syncGrants(actor,cls,{prompt:true});
      // After CE has prepared the actual actor, fill HP and MP using its derived maxima.
      await actor.update({"system.hp.value":Number(actor.system.hp.max)||0,"system.mp.value":Number(actor.system.mp.max)||0});
      ui.notifications.info(`Created character "${actor.name}". Review any unclaimed class choices on the sheet.`);
      this.close();actor.sheet?.render(true);
    }catch(err){
      console.error("sw25-ce-charbuilder | Failed to create character:",err);
      if(actor){this.actor=actor;this.close();actor.sheet?.render(true);}
      ui.notifications.error(actor?"Creation stopped. Partial NEW actor preserved for review; no existing actors altered: "+err.message:err.message);
    }finally{this._committing=false;}
  }
}
