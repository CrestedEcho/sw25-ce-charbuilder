import { EVASION_CLASSES } from "../../data/rules-data.mjs";
import { computeAbilities } from "./abilities.mjs";
import { adventurerLevel, magicUserLevel, totalCreationXpSpent, cumulativeCreationBudget, cumulativeSpent } from "./exp.mjs";

import { coreRules,nativeItems,nativeSystem } from "./ce-bridge.mjs";

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Compute all live derived sidebar stats + human-readable formula breakdowns. */
export function computeDerivedStats(state = {}) {
  const abilities = computeAbilities(state);
  const classes = state.classes ?? [];
  const advLevel = adventurerLevel(classes);
  const mgLevel = magicUserLevel(classes);
  const raceName = String(state.race?.name ?? "").trim().toLowerCase();
  const isGrassrunner = raceName.includes("grassrunner");

  const feats = [...(state.featSlots ? Object.values(state.featSlots) : []), ...(state.extraFeats ?? [])].filter(Boolean);
  const hasToughness = feats.some((f) => /toughness/i.test(String(f?.name ?? ""))) ||
    classes.some((c) => /fighter/i.test(String(c?.name ?? "")) && num(c.level) >= 7);

  const hpBase = advLevel * 3 + abilities.vit.score;
  const hpBonus = hasToughness ? 15 : 0;
  const hp = hpBase + hpBonus;
  const hpBreakdown = `Adv Lv ${advLevel} × 3 (${advLevel * 3}) + VIT ${abilities.vit.score}${hpBonus ? ` + Toughness ${hpBonus}` : ""} = ${hp}`;

  const raceBonus= /fluorite/i.test(raceName);
  const mp = isGrassrunner ? 0 : mgLevel * 3 + abilities.mnd.score + (raceBonus?15:0);
  const mpBreakdown = isGrassrunner
    ? "Grassrunner: always 0 MP"
    : `Magic Lv ${mgLevel} × 3 (${mgLevel * 3}) + MND ${abilities.mnd.score} = ${mp}`;

  const fortitude = advLevel + abilities.vit.mod;
  const fortitudeBreakdown = `Adv Lv ${advLevel} + VIT mod ${abilities.vit.mod} = ${fortitude}`;

  const willpower = advLevel + abilities.mnd.mod + (/shadow/i.test(raceName)?4:0);
  const willpowerBreakdown = `Adv Lv ${advLevel} + MND mod ${abilities.mnd.mod} = ${willpower}`;

  // Evasion: highest Fighter/Fencer/Grappler/Battle Dancer level + AGI mod + armor/shield evasion mods
  const bestEvClass = classes.reduce((best, c) => {
    const lv = num(c?.level);
    const isEv = EVASION_CLASSES.has(String(c?.name ?? "").trim().toLowerCase());
    return isEv && lv > best.level ? { name: c.name, level: lv } : best;
  }, { name: "", level: 0 });

  const eq = state.equipment ?? [];
  const armorDefense = eq.reduce((sum, item) => {
    if (item.type !== "armor") return sum;
    return sum + num(item.system?.pp ?? item.system?.defense ?? item.defense) * (item.equipped !== false ? 1 : 0);
  }, 0);
  const armorDodge = eq.reduce((sum, item) => {
    if (item.type !== "armor") return sum;
    return sum + num(item.system?.dodge ?? item.dodge) * (item.equipped !== false ? 1 : 0);
  }, 0);

  const evasion = bestEvClass.level > 0 ? bestEvClass.level + abilities.agi.mod + armorDodge : 0;
  const evasionBreakdown = bestEvClass.level > 0
    ? `${bestEvClass.name} ${bestEvClass.level} + AGI mod ${abilities.agi.mod}${armorDodge ? ` + Gear ${armorDodge}` : ""} = ${evasion}`
    : "No evasion class (Fighter/Fencer/Grappler/Battle Dancer)";

  const defense = armorDefense+(raceBonus?2:0);
  const defenseBreakdown = armorDefense ? `Equipped Armor/Shield Defense = ${armorDefense}` : "No equipped armor/shield";

  const moveNormal = abilities.agi.score;
  const moveFull = abilities.agi.score * 3;

  const xpTotal = cumulativeCreationBudget(state);
  const xpSpent = cumulativeSpent(classes);
  const xpRemaining = xpTotal - xpSpent;

  const moneyTotal = num(state.startingMoney);
  const moneySpent = eq.reduce((sum, item) => sum + (item.free ? 0 : num(item.price) * Math.max(1, num(item.qty || 1))), 0);
  const moneyRemaining = moneyTotal - moneySpent;

  const totalGrowthsSpent = Object.values(abilities).reduce((sum, a) => sum + a.growth, 0);

  const fallback = {
    abilities,
    advLevel,
    mgLevel,
    hp,
    hpBreakdown,
    mp,
    mpBreakdown,
    fortitude,
    fortitudeBreakdown,
    willpower,
    willpowerBreakdown,
    evasion,
    evasionBreakdown,
    defense,
    defenseBreakdown,
    moveLimited: 3,
    moveNormal,
    moveFull,
    xpTotal,
    xpSpent,
    xpRemaining,
    moneyTotal,
    moneySpent,
    moneyRemaining,
    totalGrowthsSpent,
  };
  const preview=coreRules()?.previewCharacter;
  if (!preview) return fallback; // offline pure tests / legacy compatibility only; commits require CE API
  const actual=preview(nativeSystem(state,abilities,xpTotal),nativeItems(state));
  const labels={hp:"HP",mp:"MP",defense:"Defense",evasion:"Evasion",fortitude:"Fortitude",willpower:"Willpower"};
  const breakdown=Object.fromEntries(Object.keys(labels).map(k=>[k+"Breakdown", "CE rules engine: "+labels[k]+" "+actual[k]]));
  return {...fallback,...actual,...breakdown,mgLevel:actual.magicLevel,abilities:Object.fromEntries(Object.entries(abilities).map(([k,a])=>[k,{...a,score:actual.abilities[k].value,mod:actual.abilities[k].mod}]))};
}
