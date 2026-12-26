import {
  EXP_TABLE_A,
  EXP_TABLE_B,
  CLASS_TABLE_BY_NAME,
  MAGIC_CLASSES,
  FEAT_LEVELS,
} from "../../data/rules-data.mjs";

/** Normalize a class's EXP table ("A" or "B"). */
export function expTableFor(cls) {
  const raw = String(cls?.exptable ?? cls?.system?.exptable ?? "").trim().toUpperCase();
  if (raw === "A" || raw === "B") return raw;
  const name = String(cls?.name ?? "").trim().toLowerCase();
  return CLASS_TABLE_BY_NAME[name] ?? "B";
}

/** Incremental XP cost to go from (level - 1) to level (1..15). */
export function levelStepCost(table, level) {
  const lv = Math.max(0, Math.min(15, Math.floor(Number(level) || 0)));
  if (lv <= 0) return 0;
  const shared=globalThis.game?.sw25?.characterRules?.cumulativeClassXp;
  if(shared) return shared(table,lv)-shared(table,lv-1);
  return (table === "A" ? EXP_TABLE_A : EXP_TABLE_B)[lv] ?? 0;
}

/** Total XP cost to raise a class from `fromLevel` (default 0) to `toLevel`. */
export function classExpCost(table, toLevel, fromLevel = 0) {
  const lo = Math.max(0, Math.min(15, Math.floor(Number(fromLevel) || 0)));
  const hi = Math.max(lo, Math.min(15, Math.floor(Number(toLevel) || 0)));
  let total = 0;
  for (let lv = lo + 1; lv <= hi; lv++) total += levelStepCost(table, lv);
  return total;
}

/** Highest class level across all classes = Adventurer Level. */
export function adventurerLevel(classes = []) {
  return classes.reduce((max, c) => Math.max(max, Math.max(0, Math.floor(Number(c?.level) || 0))), 0);
}

/** Sum of all magic-user class levels = Magic User Level (for MP). */
export function magicUserLevel(classes = []) {
  return classes.reduce((sum, c) => {
    const lv = Math.max(0, Math.floor(Number(c?.level) || 0));
    if (lv <= 0) return sum;
    const isMagic =
      c?.skilltype === "magicuserskill" ||
      c?.system?.skilltype === "magicuserskill" ||
      MAGIC_CLASSES.has(String(c?.name ?? "").trim().toLowerCase());
    return isMagic ? sum + lv : sum;
  }, 0);
}

/** Number of Combat Feat learning slots unlocked at `advLevel` (1 per odd Adventurer Level). */
export function unlockedFeatSlots(advLevel) {
  const lv = Math.max(0, Math.floor(Number(advLevel) || 0));
  return FEAT_LEVELS.filter((req) => req <= lv);
}

/**
 * Total XP spent on classes in Character Creation, honoring any free Background starting levels.
 * Each class entry: { name, level, exptable, freeLevel? }.
 */
export function totalCreationXpSpent(classes = []) {
  return classes.reduce((sum, c) => {
    const lv = Math.max(0, Math.floor(Number(c?.level) || 0));
    const free = Math.max(0, Math.floor(Number(c?.freeLevel) || 0));
    if (lv <= free) return sum;
    return sum + classExpCost(expTableFor(c), lv, free);
  }, 0);
}

/**
 * Incremental XP cost for a Level-Up session (post-creation).
 * Each entry has { name, baseLevel, targetLevel, exptable }.
 * Prior levels are never refunded below baseLevel.
 */
export function totalLevelUpXpCost(entries = []) {
  return entries.reduce((sum, e) => {
    const base = Math.max(0, Math.floor(Number(e?.baseLevel) || 0));
    const target = Math.max(base, Math.floor(Number(e?.targetLevel) || 0));
    if (target <= base) return sum;
    return sum + classExpCost(expTableFor(e), target, base);
  }, 0);
}

/** CE stores total earned XP, including the cost of the free starting classes. */
export function cumulativeCreationBudget(state={}) {
  const freeCost=(state.classes??[]).reduce((sum,c)=>sum+classExpCost(expTableFor(c),c.freeLevel??0),0);
  return Number(state.startingXp||0)+Number(state.xpCorrection||0)+freeCost;
}
export function cumulativeSpent(classes=[]){return classes.reduce((sum,c)=>sum+classExpCost(expTableFor(c),c.level??c.baseLevel??0),0);}
