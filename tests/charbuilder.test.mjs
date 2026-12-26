import test from "node:test";
import assert from "node:assert/strict";

import { birthsForRace, HIGH_LEVEL_TABLE } from "../data/rules-data.mjs";
import {
  classExpCost,
  adventurerLevel,
  magicUserLevel,
  unlockedFeatSlots,
  totalCreationXpSpent,
  totalLevelUpXpCost,
} from "../scripts/rules/exp.mjs";
import { parseRaceDice, pointBuyCostForRoll, pointBuySummary, computeAbilities } from "../scripts/rules/abilities.mjs";
import { computeDerivedStats } from "../scripts/rules/derived.mjs";
import { evaluateIssues } from "../scripts/rules/validation.mjs";
import {
  createDefaultState,
  buildActorUpdateData,
  buildEmbeddedItemsData,
  buildLevelUpStateFromActor,
  buildLevelUpMutations,
} from "../scripts/rules/actor-export.mjs";

test("EXP tables A & B cumulative and incremental math match CR I", () => {
  assert.equal(classExpCost("A", 1), 1000);
  assert.equal(classExpCost("A", 2), 2000);
  assert.equal(classExpCost("A", 3), 3500);
  assert.equal(classExpCost("A", 15), 80000);
  assert.equal(classExpCost("B", 1), 500);
  assert.equal(classExpCost("B", 2), 1500);
  assert.equal(classExpCost("B", 3), 2500);
  assert.equal(classExpCost("B", 15), 67000);
  // Free background Lv 1 Fighter raised to Lv 2 costs only step 2 (1000 XP)
  assert.equal(totalCreationXpSpent([{ name: "Fighter", exptable: "A", level: 2, freeLevel: 1 }]), 1000);
});

test("Level-Up XP math never refunds committed levels", () => {
  const spent = totalLevelUpXpCost([
    { name: "Fighter", exptable: "A", baseLevel: 2, targetLevel: 3 }, // +1500
    { name: "Scout", exptable: "B", baseLevel: 0, targetLevel: 2 },   // +1500
  ]);
  assert.equal(spent, 3000);
});

test("Adventurer Level, Magic User Level, and odd-level Combat Feat slots", () => {
  const classes = [
    { name: "Fighter", level: 3 },
    { name: "Sorcerer", level: 2 },
    { name: "Priest", level: 1 },
  ];
  assert.equal(adventurerLevel(classes), 3);
  assert.equal(magicUserLevel(classes), 3);
  assert.deepEqual(unlockedFeatSlots(5), [1, 3, 5]);
});

test("Race dice parser and ET p.64 Point Buy (sum <= 0)", () => {
  assert.deepEqual(parseRaceDice("2d+6"), { count: 2, constant: 6, formula: "2d6+6", raw: "2d+6" });
  assert.equal(pointBuyCostForRoll("2d", 7), 0);
  assert.equal(pointBuyCostForRoll("2d", 10), 20);
  assert.equal(pointBuyCostForRoll("2d+6", 13), 0); // 13 - 6 = 7 -> 0 pts
  assert.equal(pointBuyCostForRoll("1d", 1), -15);

  const ok = pointBuySummary(
    { dex: { roll: 9 }, agi: { roll: 5 }, str: { roll: 7 }, vit: { roll: 7 }, int: { roll: 7 }, mnd: { roll: 7 } },
    { dex: "2d", agi: "2d", str: "2d", vit: "2d", int: "2d", mnd: "2d" },
  );
  assert.equal(ok.spent, 0);
  assert.equal(ok.valid, true);

  const over = pointBuySummary(
    { dex: { roll: 12 }, agi: { roll: 12 }, str: { roll: 7 }, vit: { roll: 7 }, int: { roll: 7 }, mnd: { roll: 7 } },
    { dex: "2d", agi: "2d", str: "2d", vit: "2d", int: "2d", mnd: "2d" },
  );
  assert.equal(over.valid, false);
  assert.equal(over.overBy, 140);
});

test("Births & Backgrounds loaded for all 41 races + CR III High-Level presets", () => {
  const humanBirths = birthsForRace("Human");
  assert.ok(humanBirths.length > 5);
  assert.equal(humanBirths[humanBirths.length - 1].custom, true);
  assert.ok(birthsForRace("Grassrunner").length > 2);
  assert.ok(HIGH_LEVEL_TABLE.length >= 10);
  assert.ok(Array.isArray(HIGH_LEVEL_TABLE[0].averageGrowths.balanced));
});

test("Derived stats compute HP, MP (including Grassrunner 0-MP), Fort, Will, Evasion, Movement", () => {
  const state = createDefaultState({
    name: "Alistair",
    race: { name: "Human" },
    bases: { skill: 7, body: 7, mind: 7 },
    abilities: {
      dex: { roll: 7, growth: 0, bonus: 0 },
      agi: { roll: 8, growth: 0, bonus: 0 }, // 15 -> +2
      str: { roll: 9, growth: 0, bonus: 0 },
      vit: { roll: 11, growth: 0, bonus: 0 }, // 18 -> +3
      int: { roll: 7, growth: 0, bonus: 0 },
      mnd: { roll: 11, growth: 0, bonus: 0 }, // 18 -> +3
    },
    classes: [
      { name: "Fighter", exptable: "A", level: 2, freeLevel: 0 },
      { name: "Sorcerer", exptable: "A", level: 1, freeLevel: 0 },
    ],
    equipment: [{ name: "Soft Leather", type: "armor", price: 150, qty: 1, equipped: true, defense: 3, dodge: 0 }],
  });
  const d = computeDerivedStats(state);
  assert.equal(d.advLevel, 2);
  assert.equal(d.hp, 2 * 3 + 18); // 24
  assert.equal(d.mp, 1 * 3 + 18); // 21
  assert.equal(d.fortitude, 2 + 3); // 5
  assert.equal(d.willpower, 2 + 3); // 5
  assert.equal(d.evasion, 2 + 2); // 4
  assert.equal(d.defense, 3);
  assert.equal(d.moveNormal, 15);
  assert.equal(d.moveFull, 45);
  assert.equal(d.xpRemaining, 0); // 3000 - (2000 + 1000)
  assert.equal(d.moneyRemaining, 1050);

  // Grassrunner always 0 MP
  const gr = computeDerivedStats({ ...state, race: { name: "Grassrunner" } });
  assert.equal(gr.mp, 0);
});

test("Soft Issues panel catches overspend and supports dismissal", () => {
  const state = createDefaultState({
    startingXp: 1000,
    classes: [{ name: "Fighter", exptable: "A", level: 2, freeLevel: 0 }],
    dismissedIssues: ["missing-name"],
  });
  const d = computeDerivedStats(state);
  const res = evaluateIssues(state, d);
  assert.ok(res.active.some((i) => i.id === "xp-over"));
  assert.ok(!res.active.some((i) => i.id === "missing-name"));
});

test("Actor export & Level-Up mutation builders produce valid sw25-ce payloads", () => {
  const state = createDefaultState({
    name: "Lyra",
    race: { name: "Elf" },
    background: { name: "Magician" },
    bases: { skill: 9, body: 4, mind: 11 },
    abilities: {
      dex: { roll: 7, growth: 1, bonus: 0 },
      agi: { roll: 7, growth: 0, bonus: 0 },
      str: { roll: 6, growth: 0, bonus: 0 },
      vit: { roll: 6, growth: 0, bonus: 0 },
      int: { roll: 9, growth: 0, bonus: 0 },
      mnd: { roll: 9, growth: 0, bonus: 0 },
    },
    classes: [{ name: "Sorcerer", exptable: "A", skilltype: "magicuserskill", level: 2, freeLevel: 1 }],
    featSlots: { 1: { name: "Metamagic/Targets" } },
  });
  const upd = buildActorUpdateData(state);
  assert.equal(upd.name, "Lyra");
  assert.equal(upd["system.race"], "Elf");
  assert.equal(upd["system.abilities.dex.racevalue"], 9);
  assert.equal(upd["system.abilities.dex.valuebase"], 7);
  assert.equal(upd["system.abilities.dex.valuegrowth"], 1);
  assert.equal(upd["system.attributes.useexp"], undefined);
  assert.equal(upd["system.attributes.totalexp"], 4000);

  const items = buildEmbeddedItemsData(state);
  assert.ok(items.some((i) => i.type === "skill" && i.name === "Sorcerer" && i.system.skilllevel === 2));
  assert.ok(items.some((i) => i.type === "combatability" && i.system.featSource === "slot" && i.system.featLevel === 1));
  assert.ok(items.some((i) => i.type === "language" && i.name === "Trade Common"));

  // Level-Up from existing actor
  const fakeActor = {
    id: "abc",
    name: "Lyra",
    system: {
      attributes: { totalexp: 4500, useexp: 2000 },
      abilities: { dex: { valuegrowth: 1 }, agi: { valuegrowth: 0 }, str: { valuegrowth: 0 }, vit: { valuegrowth: 0 }, int: { valuegrowth: 0 }, mnd: { valuegrowth: 0 } },
    },
    items: [{ id: "sk1", type: "skill", name: "Sorcerer", system: { skilllevel: 2, exptable: "A" } }],
    flags: {},
  };
  const lu = buildLevelUpStateFromActor(fakeActor);
  lu.xpDelta = 1500;
  lu.xpReason = "Session 2";
  lu.classes[0].targetLevel = 3; // +1500 XP
  lu.growths.int = 1;
  lu.newFeats[3] = { name: "Magic Convergence" };

  const mut = buildLevelUpMutations(lu, fakeActor);
  assert.equal(mut.spentNow, 1500);
  assert.equal(mut.nextTotalExp, 6000);
  assert.equal(mut.nextUseExp, 3500);
  assert.equal(mut.xpLeft, 2500);
  assert.equal(mut.actorUpdate["system.abilities.int.valuegrowth"], 1);
  assert.equal(mut.itemUpdates[0]["system.skilllevel"], 3);
  assert.equal(mut.itemCreates[0].kind, "combatability");
  assert.equal(mut.itemCreates[0].featLevel, 3);
});
