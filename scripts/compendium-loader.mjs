import { summarizeBackground } from "./rules/background-catalog.mjs";
import { expTableFor } from "./rules/exp.mjs";

const EQUIP_TYPES = new Set(["weapon", "armor", "accessory", "item", "consumable"]);

let _cache = null;

/** Clear the compendium catalog cache (e.g. if the user unlocks or adds new items). */
export function clearCatalogCache() {
  _cache = null;
}

function summarizeRace(doc, sourceLabel) {
  const sys = doc.system ?? {};
  return {
    uuid: doc.uuid,
    system: sys,
    flags: doc.flags ?? {},
    name: doc.name,
    img: doc.img || "icons/svg/mystery-man.svg",
    source: sourceLabel,
    dice: {
      dex: sys.dice?.dex || "2d",
      agi: sys.dice?.agi || "2d",
      str: sys.dice?.str || "2d",
      vit: sys.dice?.vit || "2d",
      int: sys.dice?.int || "2d",
      mnd: sys.dice?.mnd || "2d",
    },
    languages: sys.languages || "",
    restricted: sys.restricted || "",
    abilities: sys.abilities || "",
    enhanced: sys.enhanced || "",
    startingItems: Array.isArray(sys.startingItems) ? sys.startingItems : [],
    description: sys.description || "",
  };
}

function summarizeSkill(doc, sourceLabel) {
  const sys = doc.system ?? {};
  return {
    uuid: doc.uuid,
    system: sys,
    flags: doc.flags ?? {},
    name: doc.name,
    img: doc.img || "icons/svg/book.svg",
    source: sourceLabel,
    exptable: expTableFor(doc),
    skilltype: sys.skilltype || "otherskill",
    description: sys.description || "",
  };
}

function summarizeFeat(doc, sourceLabel) {
  const sys = doc.system ?? {};
  return {
    uuid: doc.uuid,
    system: sys,
    flags: doc.flags ?? {},
    name: doc.name,
    img: doc.img || "icons/svg/sword.svg",
    source: sourceLabel,
    type: sys.type || "",
    cond: sys.cond || "",
    premise: sys.premise || "",
    vagrant: /vagrant/i.test(`${sourceLabel} ${sys.cond || ""} ${sys.premise || ""} ${doc.name}`),
    description: sys.description || "",
  };
}

function summarizeEquipment(doc, sourceLabel) {
  const sys = doc.system ?? {};
  return {
    uuid: doc.uuid,
    system: sys,
    flags: doc.flags ?? {},
    name: doc.name,
    type: doc.type,
    img: doc.img || "icons/svg/item-bag.svg",
    source: sourceLabel,
    price: Number(sys.price) || 0,
    reqstr: Number(sys.reqstr) || 0,
    rank: String(sys.rank || "").toUpperCase(),
    category: String(sys.category || doc.type || ""),
    defense: Number(sys.pp ?? sys.defense) || 0,
    usage: sys.usage ?? "",
    dodge: Number(sys.dodge) || 0,
    power: Number(sys.power) || 0,
    description: sys.description || "",
  };
}

/**
 * Load all Races, Classes (skills), Combat Feats (combatability), and Equipment
 * dynamically from world Items + all loaded Item compendiums.
 */
export async function loadCatalog(force = false) {
  if (_cache && !force) return _cache;

  const races = new Map();
  const skills = new Map();
  const feats = new Map();
  const equipment = new Map();
  const backgrounds=new Map(),skillsByUuid=new Map();
  let backgroundPackAvailable=false;

  const ingest = (doc, sourceLabel) => {
    if(doc.type==="background"){
      const bg=summarizeBackground(doc,sourceLabel);
      if(bg&&!backgrounds.has(bg.birthId))backgrounds.set(bg.birthId,bg);
      return;
    }
    if(doc.type==="skill"&&doc.uuid)skillsByUuid.set(doc.uuid,summarizeSkill(doc,sourceLabel));
    const key = `${doc.type}::${String(doc.name || "").trim().toLowerCase()}`;
    if (doc.type === "race" && !races.has(key)) races.set(key, summarizeRace(doc, sourceLabel));
    else if (doc.type === "skill" && !skills.has(key)) skills.set(key, summarizeSkill(doc, sourceLabel));
    else if (doc.type === "combatability" && !feats.has(key)) feats.set(key, summarizeFeat(doc, sourceLabel));
    else if (EQUIP_TYPES.has(doc.type) && !equipment.has(key)) equipment.set(key, summarizeEquipment(doc, sourceLabel));
  };

  // 1. World Items first (so GM homebrew overrides compendium entries cleanly)
  for (const item of game.items ?? []) {
    ingest(item, "World");
  }

  // 2. All Item compendium packs
  const packs=Array.from(game.packs??[]);
  const official=p=>String(p.collection??"")==="sw25-compendium.sw-backgrounds";
  // World-homebrew birthId override remains first. Within compendia the
  // designated content pack precedes other packs (without changing item precedence).
  packs.sort((a,b)=>Number(official(b))-Number(official(a)));
  for (const pack of packs) {
    if (pack.documentName !== "Item") continue;
    const label = pack.metadata?.label || pack.collection;
    if(String(pack.collection??"").split(".").at(-1)==="sw-backgrounds")backgroundPackAvailable=true;
    try {
      const index = await pack.getIndex({
        fields: [
          "type",
          "img",
          "flags.sw25-ce",
          "system.rules",
          "system.autoFeats",
          "system.usage",
          "system.accpart",
          "system.pp",
          "system.dice",
          "system.languages",
          "system.restricted",
          "system.abilities",
          "system.enhanced",
          "system.startingItems",
          "system.exptable",
          "system.skilltype",
          "system.type",
          "system.cond",
          "system.premise",
          "system.price",
          "system.reqstr",
          "system.rank",
          "system.category",
          "system.defense",
          "system.dodge",
          "system.power",
          "system.description",
          "system.title","system.raceName","system.raceKeys","system.birthId","system.table","system.roll",
          "system.source","system.status","system.base","system.unspentXp","system.classOptions",
        ],
      });
      for (const entry of index) {
        if(entry.type==="background")backgroundPackAvailable=true;
        const uuid = entry.uuid || `Compendium.${pack.collection}.Item.${entry._id}`;
        ingest({ ...entry, uuid }, label);
      }
    } catch (err) {
      console.warn(`sw25-ce-charbuilder | Skipping pack ${pack.collection}:`, err);
    }
  }

  const byName = (a, b) => a.name.localeCompare(b.name);
  _cache = {
    races: [...races.values()].sort(byName),
    skills: [...skills.values()].sort(byName),
    feats: [...feats.values()].sort(byName),
    equipment: [...equipment.values()].sort(byName),
    backgrounds:[...backgrounds.values()],backgroundPackAvailable,skillsByUuid,
  };
  return _cache;
}

/** Resolve full Item documents (plain objects) by UUID for clean embedding on Actor creation. */
export async function resolveUuids(uuids = []) {
  const unique = [...new Set(uuids.filter(Boolean))];
  const out = {};
  await Promise.all(
    unique.map(async (uuid) => {
      try {
        const doc = await fromUuid(uuid);
        if (doc) out[uuid] = doc.toObject();
      } catch (err) {
        console.warn(`sw25-ce-charbuilder | Could not resolve ${uuid}:`, err);
      }
    }),
  );
  return out;
}
