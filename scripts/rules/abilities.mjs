import { ABIL_KEYS, ABIL_META, POINT_BUY_1D, POINT_BUY_2D, DEFAULT_POINT_BUY_BUDGET } from "../../data/rules-data.mjs";

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Parse a race creation dice string like "2d", "1d6+6", "2d+6" into { count, constant, formula }. */
export function parseRaceDice(raw = "") {
  const s = String(raw ?? "").trim().toLowerCase().replace(/\s+/g, "");
  if (!s) return { count: 2, constant: 0, formula: "2d6", raw: "" };
  const m = /^(\d*)d(?:6)?([+-]\d+)?$/.exec(s);
  if (!m) return { count: 2, constant: 0, formula: s, raw: s };
  const count = Math.max(1, Number(m[1] || 1));
  const constant = Number(m[2] || 0);
  const formula = `${count}d6${constant > 0 ? `+${constant}` : constant < 0 ? `${constant}` : ""}`;
  return { count, constant, formula, raw: s };
}

/** ET p.64 Point Buy cost for a single ability's roll value (including race constant). Returns null if out of range. */
export function pointBuyCostForRoll(diceRaw, totalRoll) {
  const { count, constant } = parseRaceDice(diceRaw);
  if (!Number.isInteger(Number(totalRoll))) return null;
  const rawDie = Number(totalRoll) - constant;
  const table = count === 1 ? POINT_BUY_1D : count === 2 ? POINT_BUY_2D : null;
  if (!table) return null;
  const key = String(rawDie);
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : null;
}

/** ET p.64 Point Buy summary across A-F: valid when sum of chosen costs <= cap (default 0). */
export function pointBuySummary(abilities = {}, diceMap = {}, budget = DEFAULT_POINT_BUY_BUDGET) {
  let spent = 0;
  const invalid = [];
  for (const k of ABIL_KEYS) {
    const roll = abilities?.[k]?.roll;
    if (roll === "" || roll == null) continue;
    const cost = pointBuyCostForRoll(diceMap?.[k] ?? "2d", roll);
    if (cost == null) invalid.push(k);
    else spent += cost;
  }
  const cap = num(budget);
  return {
    budget: cap,
    spent,
    remaining: cap - spent,
    overBy: Math.max(0, spent - cap),
    valid: invalid.length === 0 && spent <= cap,
    invalid,
  };
}

/** Compute full ability scores & modifiers: Score = Base + Roll + Growth + Bonus; Mod = floor(Score / 6). */
export function computeAbilities(state = {}) {
  const bases = state.bases ?? { skill: 7, body: 7, mind: 7 };
  const raw = state.abilities ?? {};
  const dice = state.raceDice ?? {};
  const out = {};
  for (const meta of ABIL_META) {
    const entry = raw[meta.key] ?? {};
    const base = num(bases[meta.group]);
    const roll = num(entry.roll);
    const growth = num(entry.growth);
    const bonus = num(entry.bonus);
    const score = base + roll + growth + bonus;
    const mod = Math.floor(score / 6);
    const parsed = parseRaceDice(dice[meta.key] ?? "2d");
    out[meta.key] = {
      ...meta,
      base,
      roll: entry.roll === "" || entry.roll == null ? "" : roll,
      rollNum: roll,
      growth,
      bonus,
      score,
      mod,
      diceRaw: dice[meta.key] ?? "2d",
      diceFormula: parsed.formula,
      diceCount: parsed.count,
      diceConstant: parsed.constant,
      minRoll: parsed.count + parsed.constant,
      maxRoll: parsed.count * 6 + parsed.constant,
    };
  }
  return out;
}
