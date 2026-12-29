import { ABIL_KEYS, DEFAULT_POINT_BUY_BUDGET } from "../../data/rules-data.mjs";
import { verifyBackgroundSelection, requireBackgroundClasses } from "./background-catalog.mjs";
import { computeDerivedStats } from "./derived.mjs";
import { expTableFor, totalLevelUpXpCost, cumulativeSpent, unlockedFeatSlots, adventurerLevel } from "./exp.mjs";

const FLAG_SCOPE = "sw25-ce-charbuilder";

/** Create a clean initial wizard state. */
export function createDefaultState(overrides = {}) {
  return {
    actorId: null,
    name: "",
    img: "icons/svg/mystery-man.svg",
    creationType: "normal", // "normal" | "highlevel"
    highLevelTarget: "3-4",
    startingXp: 3000,
    xpCorrection: 0,
    startingMoney: 1200,
    startingGrowths: 0,
    reputation: 0,
    swordShards: 0,
    abyssShards: 0,
    race: null, // { uuid, name, img, dice, languages, restricted, abilities, enhanced, startingItems, description }
    raceDice: { dex: "2d", agi: "2d", str: "2d", vit: "2d", int: "2d", mnd: "2d" },
    background: null, // { id, name, xp, skill, body, mind, classes, custom? }
    bases: { skill: 7, body: 7, mind: 7 },
    abilityMode: "dice", // "dice" | "pointbuy"
    pointBuyBudget: DEFAULT_POINT_BUY_BUDGET,
    abilities: Object.fromEntries(ABIL_KEYS.map((k) => [k, { roll: "", growth: 0, bonus: 0 }])),
    classes: [], // [{ uuid, name, img, exptable, skilltype, level, freeLevel }]
    vagrantFeats: false,
    featSlots: {}, // { 1: { uuid, name, img, ... }, 3: ... }
    extraFeats: [], // [{ uuid, name, img, ... }]
    languages: [{ name: "Trade Common", speak: true, read: true, source: "Race" }],
    equipment: [], // [{ uuid, name, type, img, price, qty, free, equipped, system }]
    details: {
      age: "",
      gender: "",
      faith: "",
      rank: "None",
      history: "",
      motivation: "",
      biography: "",
    },
    xpLog: [],
    dismissedIssues: [],
    ...overrides,
  };
}

/** Build the sw25-ce Character Actor update data from wizard state. */
export function buildActorUpdateData(state) {
  const derived = computeDerivedStats(state);
  const update = {
    name: String(state.name || "New Adventurer").trim(),
    img: state.img || "icons/svg/mystery-man.svg",
    "system.race": state.race?.name ?? "",
    "system.money": derived.moneyRemaining,
    "system.attributes.age": state.details?.age ?? "",
    "system.attributes.gender": state.details?.gender ?? "",
    "system.attributes.born": state.background?.name ?? "",
    "system.attributes.faith": state.details?.faith ?? "",
    "system.attributes.honer.rank": state.details?.rank && state.details.rank !== "None" ? state.details.rank : "-",
    "system.attributes.honer.value": Number(state.reputation) || 0,
    "system.attributes.totalexp": derived.xpTotal,
    "system.hp.value": derived.hp,
    "system.mp.value": derived.mp,
    "system.background": [state.details?.history, state.details?.motivation].filter(Boolean).join("\n\n"),
    "system.biography": state.details?.biography ?? "",
    [`flags.${FLAG_SCOPE}.state`]: { creationType:state.creationType, selectedRace:state.race?.name, background:state.background?.name, ...(state.background?.uuid?{backgroundUuid:state.background.uuid,backgroundBirthId:state.background.birthId,backgroundChoice:state.background.optionIndex}:{}), overrideReason:state.overrideReason??"" },
    [`flags.${FLAG_SCOPE}.xpLog`]: [...(state.xpLog ?? [])],
  };

  for (const k of ABIL_KEYS) {
    const ab = derived.abilities[k];
    update[`system.abilities.${k}.racevalue`] = ab.base;
    update[`system.abilities.${k}.dice`] = ab.diceRaw;
    update[`system.abilities.${k}.valuebase`] = ab.roll === "" ? 0 : ab.rollNum;
    update[`system.abilities.${k}.valuegrowth`] = ab.growth;
    update[`system.abilities.${k}.valuemodify`] = ab.bonus;
  }
  return update;
}

/** Refuse class budget/category changes after the user chose a source.
 * The preview's top-level exptable and skilltype are cached metadata, not
 * authority. A changed source requires another catalog selection/review.
 */
export function verifyResolvedClassMetadata(entry,doc) {
  if(doc?.type!=="skill"||doc.name!==entry.name)throw Error("Catalog class identity changed for "+entry.name+". Refresh and re-select.");
  const table=d=>String(d??"").trim().toUpperCase();
  const skilltype=d=>String(d??"").trim()||"otherskill";
  const sourceTable=table(doc.system?.exptable),sourceType=skilltype(doc.system?.skilltype);
  if((entry.system?.exptable!=null&&table(entry.system.exptable)!==sourceTable)||
     (entry.exptable!=null&&expTableFor(entry)!==expTableFor(doc))||
     (entry.system?.skilltype!=null&&skilltype(entry.system.skilltype)!==sourceType)||
     (entry.skilltype!=null&&skilltype(entry.skilltype)!==sourceType))
    throw Error("Class XP table or category changed for "+entry.name+". Refresh and re-select the class/background before creating.");
}
/**
 * Build the list of embedded Item creation payloads (skills, combat feats, languages, equipment, shards)
 * from wizard state. Race item itself is created separately (or first) so sw25-ce's applyRace hook
 * attaches racial abilities & startingItems cleanly.
 */
export function buildEmbeddedItemsData(state, resolvedDocs = {}, {strict=false}={}) {
  const items = [];
  const cloneDoc = (uuid, fallback) => {
    const src = uuid && resolvedDocs[uuid] ? JSON.parse(JSON.stringify(resolvedDocs[uuid])) : null;
    if (src) {
      delete src._id;
      src.system ??= {};
      return src;
    }
    if(strict) throw new Error("Could not resolve required catalog item "+(fallback.name??uuid));
    return fallback;
  };

  // Reference only: base attributes, classes and XP are calculated below /
  // actor update. Embedding the native document must not apply the birth
  // from scratch again.
  if(state.background?.uuid){
    const doc=resolvedDocs[state.background.uuid];
    verifyBackgroundSelection(state.background,doc,state.race);
    requireBackgroundClasses(state.background,state.classes??[]);
    const background=structuredClone(doc);
    delete background._id;delete background.folder;delete background._stats;delete background.uuid;delete background._key;
    background.flags??={};
    background.flags["sw25-ce"]={...(background.flags["sw25-ce"]??{}),backgroundChoice:state.background.optionIndex,backgroundApplied:true};
    background.flags.core={...(background.flags.core??{}),sourceId:state.background.uuid};
    items.push(background);
  }

  // Classes (skill items)
  for (const c of state.classes ?? []) {
    if ((Number(c.level) || 0) <= 0) continue;
    const authoritative=c.uuid&&resolvedDocs[c.uuid];
    if(strict&&authoritative)verifyResolvedClassMetadata(c,authoritative);
    const item = cloneDoc(c.uuid, {
      name: c.name,
      type: "skill",
      img: c.img || "icons/svg/book.svg",
      system: { exptable: expTableFor(c), skilltype: c.skilltype || "otherskill" },
    });
    item.system.skilllevel = Number(c.level);
    item.system.exptable = expTableFor(authoritative||c);
    if(authoritative?.system?.skilltype)item.system.skilltype=authoritative.system.skilltype;
    else if (c.skilltype) item.system.skilltype = c.skilltype;
    items.push(item);
  }

  // Slotted Combat Feats
  for (const [lvStr, feat] of Object.entries(state.featSlots ?? {})) {
    if (!feat || !unlockedFeatSlots(adventurerLevel(state.classes)).includes(Number(lvStr))) continue;
    const item = cloneDoc(feat.uuid, {
      name: feat.name,
      type: "combatability",
      img: feat.img || "icons/svg/sword.svg",
      system: {},
    });
    item.system.featSource = "slot";
    item.system.featLevel = Number(lvStr);
    item.system.equip = true;
    items.push(item);
  }

  // Extra Combat Feats (outside slots)
  for (const feat of state.extraFeats ?? []) {
    if (!feat) continue;
    const item = cloneDoc(feat.uuid, {
      name: feat.name,
      type: "combatability",
      img: feat.img || "icons/svg/sword.svg",
      system: {},
    });
    item.system.featSource = "";
    item.system.featLevel = 0;
    items.push(item);
  }

  // Languages
  for (const lang of state.languages ?? []) {
    if (!lang?.name || (!lang.speak && !lang.read)) continue;
    items.push({
      name: lang.name,
      type: "language",
      img: "icons/svg/scroll.svg",
      system: { conversation: !!lang.speak, reading: !!lang.read },
    });
  }

  // Purchased / Taken Equipment
  for (const eq of state.equipment ?? []) {
    const qty = Math.max(1, Math.floor(Number(eq.qty) || 1));
    const item = cloneDoc(eq.uuid, {
      name: eq.name,
      type: eq.type || "item",
      img: eq.img || "icons/svg/item-bag.svg",
      system: { price: Number(eq.price) || 0, quantity: qty },
    });
    if (item.system.quantity !== undefined || item.type === "item" || item.type === "consumable") {
      item.system.quantity = qty;
    }
    if (["weapon", "armor", "accessory"].includes(item.type)) {
      item.system.equip = !!eq.equipped;
    }
    items.push(item);
  }

  // Sword Shards & Abyss Shards as backpack items when > 0
  if (Number(state.swordShards) > 0) {
    items.push({ name: "Sword Shard", type: "item", system: { quantity: Number(state.swordShards), price: 0 } });
  }
  if (Number(state.abyssShards) > 0) {
    items.push({ name: "Abyss Shard", type: "item", system: { quantity: Number(state.abyssShards), price: 0 } });
  }

  return items;
}

/** Extract initial Level-Up session state from an existing sw25-ce Character Actor. */
export function buildLevelUpStateFromActor(actor) {
  const sys = actor?.system ?? {};
  const totalExp = Number(sys.attributes?.totalexp) || 0;

  const items = [...(actor?.items ?? [])];
  const skills = items
    .filter((i) => i.type === "skill")
    .map((i) => ({
      itemId: i.id ?? i._id,
      uuid: i.flags?.core?.sourceId ?? "",
      name: i.name,
      img: i.img,
      exptable: expTableFor(i),
      skilltype: i.system?.skilltype ?? "",
      baseLevel: Number(i.system?.skilllevel) || 1,
      targetLevel: Number(i.system?.skilllevel) || 1,
    }));

  const useExp = cumulativeSpent(skills);
  const existingSlotLevels = new Set(
    items
      .filter((i) => i.type === "combatability" && i.system?.featSource === "slot")
      .map((i) => Number(i.system?.featLevel) || 0),
  );

  return {
    actorId: actor?.id ?? actor?._id ?? null,
    actorName: actor?.name ?? "Character",
    totalExp,
    useExp,
    xpDelta: 0,
    xpReason: "",
    classes: skills,
    newClasses: [], // [{ uuid, name, img, exptable, skilltype, baseLevel: 0, targetLevel: 1 }]
    newFeats: {}, // { [slotLevel]: { uuid, name, img } }
    existingSlotLevels: [...existingSlotLevels],
    growths: Object.fromEntries(ABIL_KEYS.map((k) => [k, 0])),
    xpLog: [...(actor?.flags?.[FLAG_SCOPE]?.xpLog ?? [])],
    snapshot: levelSnapshot(actor),
  };
}

/** Compute the Actor update & Item mutations for applying a Level-Up session. */
export function buildLevelUpMutations(luState, actor) {
  const allEntries = [...(luState.classes ?? []), ...(luState.newClasses ?? [])];
  const spentNow = totalLevelUpXpCost(allEntries);
  const xpDelta = Number(luState.xpDelta) || 0;
  const nextTotalExp = (Number(luState.totalExp) || 0) + xpDelta;
  const nextUseExp = (Number(luState.useExp) || 0) + spentNow;

  const actorUpdate = {
    "system.attributes.totalexp": nextTotalExp,
  };

  for (const k of ABIL_KEYS) {
    const add = Math.max(0, Math.floor(Number(luState.growths?.[k]) || 0));
    if (add > 0) {
      const cur = Number(actor?.system?.abilities?.[k]?.valuegrowth) || 0;
      actorUpdate[`system.abilities.${k}.valuegrowth`] = cur + add;
    }
  }

  const log = [...(luState.xpLog ?? [])];
  const stamp = new Date().toISOString().slice(0, 10);
  if (xpDelta !== 0) {
    log.push({ date: stamp, type: "xp", delta: xpDelta, reason: luState.xpReason || "XP adjustment" });
  }
  const leveled = allEntries.filter((e) => e.targetLevel > e.baseLevel);
  if (leveled.length) {
    log.push({
      date: stamp,
      type: "levelup",
      spent: spentNow,
      summary: leveled.map((e) => `${e.name} ${e.baseLevel}→${e.targetLevel}`).join(", "),
    });
  }
  if(Object.values(luState.growths??{}).some(v=>v>0))log.push({date:stamp,type:"growth",allocations:{...luState.growths},reason:luState.xpReason});
  if(luState.overrideReason)log.push({date:stamp,type:"override",reason:luState.overrideReason});
  actorUpdate[`flags.${FLAG_SCOPE}.xpLog`] = log;

  const itemUpdates = (luState.classes ?? [])
    .filter((c) => c.itemId && c.targetLevel > c.baseLevel)
    .map((c) => ({ _id: c.itemId, "system.skilllevel": c.targetLevel }));

  const itemCreates = [];
  for (const nc of luState.newClasses ?? []) {
    if (nc.targetLevel <= 0) continue;
    itemCreates.push({
      kind: "skill",
      uuid: nc.uuid,
      name: nc.name,
      img: nc.img,
      exptable: expTableFor(nc),
      skilltype: nc.skilltype,
      level: nc.targetLevel,
    });
  }
  for (const [lvStr, feat] of Object.entries(luState.newFeats ?? {})) {
    if (!feat||!unlockedFeatSlots(adventurerLevel(allEntries.map(c=>({level:c.targetLevel})))).includes(Number(lvStr)) || luState.existingSlotLevels?.includes(Number(lvStr))) continue;
    itemCreates.push({
      kind: "combatability",
      uuid: feat.uuid,
      name: feat.name,
      img: feat.img,
      featLevel: Number(lvStr),
    });
  }

  return { spentNow, nextTotalExp, nextUseExp, xpLeft: nextTotalExp - nextUseExp, actorUpdate, itemUpdates, itemCreates };
}

/** Snapshot current progression before opening the panel; unrelated inventory is never replaced. */
export function levelSnapshot(actor){
 const s=actor?.system??{};
 return JSON.stringify({
  xp:Number(s.attributes?.totalexp)||0,
  classes:[...(actor?.items??[])].filter(i=>i.type==="skill").map(i=>[i.id??i._id,i.name,i.system?.skilllevel,i.system?.exptable]).sort(),
  feats:[...(actor?.items??[])].filter(i=>i.type==="combatability").map(i=>[i.id??i._id,i.name,i.system?.featSource,i.system?.featLevel]).sort(),
  growths:Object.fromEntries(ABIL_KEYS.map(k=>[k,Number(s.abilities?.[k]?.valuegrowth)||0])),
  log:actor?.flags?.[FLAG_SCOPE]?.xpLog??[]
 });
}
