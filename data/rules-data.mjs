import { BACKGROUNDS_DATA } from "./backgrounds-data.mjs";
import { RULES_TABLES } from "./rules-tables-data.mjs";

// Incremental EXP step costs per level 1..15 derived from cumulative RULES_TABLES.expTables
function toStepCosts(cumulative) {
  const steps = [0];
  for (let i = 1; i < cumulative.length; i++) steps.push(cumulative[i] - cumulative[i - 1]);
  return steps;
}

export const EXP_TABLE_A = toStepCosts(RULES_TABLES.expTables.A);
export const EXP_TABLE_B = toStepCosts(RULES_TABLES.expTables.B);

export const CLASS_TABLE_BY_NAME = {
  fighter: "A", grappler: "A", "battle dancer": "A",
  sorcerer: "A", conjurer: "A", priest: "A", "fairy tamer": "A", magitech: "A", artificer: "A", daemon: "A", daemonologist: "A", druid: "A", abyssgazer: "A", "abyss gazer": "A", bibliomancer: "A",
  fencer: "B", marksman: "B", shooter: "B",
  scout: "B", ranger: "B", sage: "B", enhancer: "B", bard: "B", rider: "B", alchemist: "B", geomancer: "B", warleader: "B", darkhunter: "B", "dark hunter": "B", tactician: "B",
};

export const MAGIC_CLASSES = new Set([
  "sorcerer", "conjurer", "priest", "fairy tamer", "magitech", "artificer", "daemon", "daemonologist", "druid", "abyssgazer", "abyss gazer", "bibliomancer",
]);

export const EVASION_CLASSES = new Set(["fighter", "fencer", "grappler", "battle dancer"]);

export const ABIL_KEYS = ["dex", "agi", "str", "vit", "int", "mnd"];
export const ABIL_META = [
  { key: "dex", letter: "A", label: "DEX", group: "skill", groupLabel: "Skill" },
  { key: "agi", letter: "B", label: "AGI", group: "skill", groupLabel: "Skill" },
  { key: "str", letter: "C", label: "STR", group: "body",  groupLabel: "Body"  },
  { key: "vit", letter: "D", label: "VIT", group: "body",  groupLabel: "Body"  },
  { key: "int", letter: "E", label: "INT", group: "mind",  groupLabel: "Mind"  },
  { key: "mnd", letter: "F", label: "MND", group: "mind",  groupLabel: "Mind"  },
];

// Official Epic Treasury (ET) p.64 Point Buy tables: sum of chosen A-F costs must be <= 0.
export const POINT_BUY_1D = RULES_TABLES.pointBuy.af1d;
export const POINT_BUY_2D = RULES_TABLES.pointBuy.af2d;
export const POINT_BUY_HUMAN_ADVENTURER = RULES_TABLES.pointBuy.humanAdventurer2d;
export const DEFAULT_POINT_BUY_BUDGET = 0;

// Official Core Rulebook III (CR III) p.73 High-Level Creation + Average Growth presets
export const HIGH_LEVEL_TABLE = RULES_TABLES.highLevelCreation.rows.map((row, idx) => ({
  id: row.label,
  index: idx,
  label: row.label,
  growths: row.growths,
  additionalXp: row.additionalXp,
  xp: 3000 + row.additionalXp, // Base 3,000 + additional XP (background base XP replaces 3,000 when chosen)
  gamel: row.money,
  rep: row.reputation,
  abyssShards: row.abyssShards,
  swordShards: 0,
  averageGrowths: row.averageGrowths ?? {},
}));

export const FEAT_LEVELS = RULES_TABLES.normalCreation.featSlotLevels;

export const ADVENTURER_RANKS = [
  "None", "Dagger", "Rapier", "Broad Sword", "Great Sword", "Flamberge",
  "Tartaros", "Saint", "Hero", "Legend", "Myth",
];

// Index all 41 races / 570 Birth & Background entries from backgrounds-data.mjs
const RACE_BG_MAP = new Map();
for (const [raceName, entries] of Object.entries(BACKGROUNDS_DATA.races ?? {})) {
  RACE_BG_MAP.set(raceName.toLowerCase(), entries.flatMap((e, idx) => {
    const options = (e.startingClasses ?? []).reduce((acc, entry)=>acc.flatMap(prefix=>String(entry).split(/\s+or\s+/i).map(c=>[...prefix,{name:c,level:1}])),[[]]);
    const base = v => Number.isFinite(Number(v)) && v !== "" && v != null ? Number(v) : String(v ?? "2d");
    return options.map((classes, option) => ({
    id: `${raceName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idx}-${option}`,
    table: e.table || "",
    roll: e.roll || "",
    name: e.name,
    xp: Number(e.startingXp ?? 2000),
    skill: base(e.base?.skill),
    body: base(e.base?.body),
    mind: base(e.base?.mind),
    classes,
  })); }));
}

/** Return all Birth & Background entries for a given race name, plus a Custom option. */
export function birthsForRace(raceName = "") {
  const key = String(raceName ?? "").trim().toLowerCase();
  let matched = RACE_BG_MAP.get(key);
  if (!matched && key) {
    // Prefix / substring fallback (e.g. "Nightmare (Human)" -> "nightmare")
    for (const [k, list] of RACE_BG_MAP.entries()) {
      if (key.startsWith(k) || k.startsWith(key)) {
        matched = list;
        break;
      }
    }
  }
  const base = matched ?? [
    { id: "adventurer", table: "Standard", roll: "-", name: "Adventurer", xp: 3000, skill: 7, body: 7, mind: 7, classes: [] },
  ];
  return [
    ...base,
    { id: "custom", table: "Custom", roll: "-", name: "Custom Background", xp: 3000, skill: 7, body: 7, mind: 7, classes: [], custom: true },
  ];
}

export const CLASS_NEEDED_ITEMS = {
  sorcerer: ["Implement (Staff/Wand/Grimoire)"],
  conjurer: ["Implement (Staff/Wand/Grimoire)"],
  priest: ["Holy Symbol"],
  "fairy tamer": ["Fairy Gems"],
  magitech: ["Magisphere (Small/Medium/Large)"],
  artificer: ["Magisphere (Small/Medium/Large)"],
  marksman: ["Ranged Weapon", "Ammunition"],
  shooter: ["Ranged Weapon", "Ammunition"],
  scout: ["Scout's Tools"],
  ranger: ["Herbs / Healing Potions"],
  bard: ["Musical Instrument"],
  alchemist: ["Alchemist's Kit", "Material Cards"],
};

export const HISTORY_PROMPTS = [
  "Survived a monster raid on your hometown as a child.",
  "Studied under a retired adventurer who vanished on one last job.",
  "Discovered a strange relic in a Magitech ruin.",
  "Owe a life debt to a travelling merchant caravan.",
  "Left a strict guild apprenticeship to see the wider world.",
  "Won a famous tavern wager that started your adventuring career.",
];

export const MOTIVATION_PROMPTS = [
  "Earn enough Gamel to rebuild what was lost.",
  "Uncover the truth behind an ancient ruin.",
  "Prove your strength against the greatest monsters of Raxia.",
  "Protect travellers along the dangerous frontier roads.",
  "Master a rare school of magic or martial technique.",
  "See every kingdom and collect stories worth telling.",
];
