import { ABIL_KEYS, DEFAULT_POINT_BUY_BUDGET } from "../../data/rules-data.mjs";
import { pointBuySummary } from "./abilities.mjs";
import { unlockedFeatSlots } from "./exp.mjs";

/**
 * Evaluate soft rule issues for the current character state.
 * Issues NEVER block finishing creation — each can be dismissed individually for homebrew.
 */
export function evaluateIssues(state = {}, derived = {}) {
  const dismissed = new Set(state.dismissedIssues ?? []);
  const issues = [];
  const push = (id, severity, step, message) => {
    issues.push({ id, severity, step, message, dismissed: dismissed.has(id) });
  };

  if (!String(state.name ?? "").trim()) {
    push("missing-name", "warn", "start", "Character has no name yet.");
  }
  if (!state.race?.name) {
    push("missing-race", "error", "race", "No race selected yet.");
  }
  if (!state.background?.name) {
    push("missing-background", "warn", "race", "No background selected yet.");
  }

  // Abilities
  const missingRolls = ABIL_KEYS.filter((k) => state.abilities?.[k]?.roll === "" || state.abilities?.[k]?.roll == null);
  if (missingRolls.length) {
    push("missing-rolls", "error", "abilities", `Ability rolls missing for: ${missingRolls.map((k) => k.toUpperCase()).join(", ")}.`);
  }

  if (state.abilityMode === "pointbuy") {
    const pb = pointBuySummary(state.abilities, state.raceDice, state.pointBuyBudget ?? DEFAULT_POINT_BUY_BUDGET);
    if (pb.invalid.length) {
      push("pointbuy-range", "error", "abilities", `Point Buy value out of range for: ${pb.invalid.map((k) => k.toUpperCase()).join(", ")}.`);
    }
    if (pb.overBy > 0) {
      push("pointbuy-over", "error", "abilities", `Point Buy total (${pb.spent > 0 ? "+" : ""}${pb.spent}) exceeds cap (${pb.budget}).`);
    }
  }

  // High-level growths
  if (state.creationType === "highlevel") {
    const allowed = Number(state.startingGrowths) || 0;
    const spent = Number(derived.totalGrowthsSpent) || 0;
    if (spent > allowed) {
      push("growth-over", "error", "abilities", `Ability growths spent (${spent}) exceed High-Level allowance (${allowed}).`);
    } else if (spent < allowed) {
      push("growth-left", "warn", "abilities", `${allowed - spent} High-Level ability growths still unallocated.`);
    }
  }

  // Classes & XP
  if (!derived.advLevel) {
    push("no-classes", "error", "classes", "No classes learned yet (Adventurer Level 0).");
  }
  if (derived.xpRemaining < 0) {
    push("xp-over", "error", "classes", `XP overspent by ${Math.abs(derived.xpRemaining)} XP.`);
  }

  // Restricted classes check (soft warning based on race.system.restricted text)
  const restricted = String(state.race?.restricted ?? "").trim().toLowerCase();
  if (restricted && restricted !== "none" && !/no class restriction/i.test(restricted)) {
    for (const c of state.classes ?? []) {
      const cname = String(c?.name ?? "").trim().toLowerCase();
      if (cname && restricted.includes(cname)) {
        push(`restricted-${cname}`, "error", "classes", `${state.race.name} normally cannot learn ${c.name}.`);
      }
    }
  }

  // Odd-level combat feat slots
  const slots = unlockedFeatSlots(derived.advLevel);
  const emptySlots = slots.filter((lv) => !state.featSlots?.[lv]);
  if (emptySlots.length) {
    push("empty-feat-slots", "warn", "classes", `Unfilled Combat Feat slot(s) at AL ${emptySlots.join(", ")}.`);
  }

  // Equipment money
  if (derived.moneyRemaining < 0) {
    push("money-over", "error", "equipment", `Equipment cost exceeds starting Gamel by ${Math.abs(derived.moneyRemaining)} G.`);
  }

  const active = issues.filter((i) => !i.dismissed);
  return {
    all: issues,
    active,
    errorCount: active.filter((i) => i.severity === "error").length,
    warnCount: active.filter((i) => i.severity === "warn").length,
  };
}
