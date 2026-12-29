import { ABIL_KEYS, DEFAULT_POINT_BUY_BUDGET, HIGH_LEVEL_TABLE, POINT_BUY_HUMAN_ADVENTURER } from "../../data/rules-data.mjs";
import { pointBuySummary } from "./abilities.mjs";
import { coreRules,nativeItems } from "./ce-bridge.mjs";
import { parseRaceDice } from "./abilities.mjs";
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

  // Non-dismissing errors are checked again at commit. Native core validation is authoritative.
  for (const k of ABIL_KEYS) {
    const a=state.abilities?.[k]??{}, d=parseRaceDice(state.raceDice?.[k]);
    if(a.roll!=null && a.roll!=="" && (!Number.isInteger(Number(a.roll)) || Number(a.roll)<d.count+d.constant || Number(a.roll)>6*d.count+d.constant))push("roll-"+k,"error","abilities","Invalid rolled ability "+k.toUpperCase()+".");
    if(!Number.isInteger(Number(a.growth??0))||Number(a.growth??0)<0 || (state.creationType==="normal"&&Number(a.growth??0)>0))push("growth-"+k,"error","abilities","Invalid growth amount "+k.toUpperCase()+".");
    if(!Number.isInteger(Number(a.bonus??0)) || Number(a.bonus??0)!==0)push("bonus-"+k,"error","abilities","Manual ability bonus requires GM override.");
  }
  for(const v of Object.values(state.bases??{})) if(v===""||!Number.isInteger(Number(v))||Number(v)<0)push("base-invalid","error","abilities","Roll or choose valid numeric background base scores.");
  if(!state.background?.name)push("background-required","error","race","Select a background.");
  for(const required of state.background?.classes??[]) if(!(state.classes??[]).some(c=>c.name===required.name&&c.level>=required.level&&(!state.background?.uuid||(c.uuid===required.uuid&&Number(c.freeLevel)===required.level))))push("background-class-"+required.name,"error","classes",required.name+" is required by this background.");
  const preset=HIGH_LEVEL_TABLE.find(x=>x.id===state.highLevelTarget);
  const high=state.creationType==="highlevel";
  const maxLevel=high?Number(String(state.highLevelTarget).match(/-(\d+)/)?.[1]??15):2;
  const minLevel=high?Number(String(state.highLevelTarget).match(/^\d+/)?.[0]??1):1;
  if(derived.advLevel<minLevel || derived.advLevel>maxLevel)push("creation-tier","error","classes","Adventurer level is outside the selected creation tier.");
  const expectedXP=Number(state.background?.xp??3000)+(high?Number(preset?.additionalXp??0):0);
  if(Number(state.startingXp)!==expectedXP || Number(state.xpCorrection)!==0 || Number(state.startingMoney)!==(high?preset?.gamel:1200) || Number(state.startingGrowths)!==(high?preset?.growths:0) || Number(state.reputation)!==(high?preset?.rep:0) || Number(state.abyssShards)!==(high?preset?.abyssShards:0) || Number(state.swordShards)!==0)push("creation-budget","error","start","Changing preset campaign resources requires GM override.");
  if(state.background?.reference||(state.background?.uuid&&state.background.status!=="2.5"))push("reference-background","error","race","This reference/review background requires explicit GM approval.");
  if(state.background?.uuid&&state.background?.missingClasses?.length)push("missing-background-class","error","classes","Missing linked background classes: "+state.background.missingClasses.join(", "));
  if(state.background?.custom)push("custom-background","error","race","Custom backgrounds require GM approval.");
  if(state.background && !state.background.custom) {
    const bases=["skill","body","mind"];
    for(const k of bases)if(typeof state.background[k]==="number"&&Number(state.bases[k])!==state.background[k])push("background-base-"+k,"error","abilities","Changing a fixed birth base requires GM override.");
    const rolled=bases.filter(k=>typeof state.background[k]==="string");
    if(rolled.length&&state.abilityMode==="pointbuy"){
      const costs=rolled.map(k=>POINT_BUY_HUMAN_ADVENTURER[String(state.bases[k])]);
      if(costs.some(c=>c===undefined)||costs.reduce((s,c)=>s+c,0)>0)push("human-adventurer-points","error","abilities","Human Adventurer background base point-buy exceeds its separate budget.");
    }
  }
  if(state.abilityMode==="pointbuy" && Number(state.pointBuyBudget)!==DEFAULT_POINT_BUY_BUDGET)push("point-budget-custom","error","abilities","Changing the point-buy budget requires GM override.");
  if(state.vagrantFeats)push("vagrant-campaign","error","classes","Vagrant feat access requires GM-confirmed campaign rules.");
  if((state.equipment??[]).some(e=>!Number.isInteger(Number(e.qty))||Number(e.qty)<1))push("quantity-invalid","error","equipment","Inventory quantities must be positive integers.");
  if((state.equipment??[]).some(e=>e.equipped&&Number(e.qty)>1&&["weapon","armor","accessory"].includes(e.type)))push("quantity-gear","error","equipment","Multiple copies of a gear item must be selected/equipped individually on the sheet.");
  if(state.race?.name && !state.languages?.length)push("missing-languages","error","classes","Review race and class language choices.");
  for(const e of state.equipment??[])if(e.equipped&&!["weapon","armor","accessory"].includes(e.type))push("invalid-gear","error","equipment",e.name+" is not equipable.");
  if(state.name?.trim()==="")push("name-required","error","start","Enter a character name.");


  const picked=Object.entries(state.featSlots??{}).filter(([,f])=>f);
  for(const [lv,f] of picked)if(!slots.includes(Number(lv)))push("feat-stale-"+lv,"error","classes",f.name+" is in a locked slot.");
  if(new Set(picked.map(([,f])=>f.name)).size!==picked.length)push("feat-duplicate","error","classes","Duplicate combat feat selections.");
  if(state.extraFeats?.length)push("extra-feat","error","classes","Manual extra feats do not grant a CE slot; use the system's class grants or GM tools.");
  if((state.equipment??[]).some(e=>e.free))push("free-gear","error","equipment","Free gear requires explicit GM override.");
  const api=coreRules(), items=nativeItems(state);
  if(api){
    const abilityMap=Object.fromEntries(Object.entries(derived.abilities??{}).map(([k,a])=>[k,{...a,value:a.score}]));
    for(const i of api.validateEquipment(items,abilityMap)) push(i.id,i.severity??"error","equipment",i.message);
    for(const i of api.validateFeats(items)) push(i.id,i.severity??"error","classes",i.message);
    for(const i of api.validateClasses(items)) push(i.id,i.severity??"error","classes",i.message);
  } else {
    const fencer=(state.classes??[]).some(c=>c.name==="Fencer"&&c.level>0)&&!(state.classes??[]).some(c=>["Fighter","Battle Dancer","Grappler"].includes(c.name)&&c.level>0);
    const str=Number(derived.abilities?.str?.score??0),lim=fencer?Math.ceil(str/2):str;
    for(const e of state.equipment??[])if(e.equipped!==false&&["weapon","armor"].includes(e.type)&&Number(e.system?.reqstr??e.reqstr)>lim)push("equipment-strength-"+e.name,"error","equipment",e.name+" exceeds effective Strength "+lim+".");
  }
  const active = issues.filter((i) => !i.dismissed);
  return {
    all: issues,
    active,
    errorCount: active.filter((i) => i.severity === "error").length,
    warnCount: active.filter((i) => i.severity === "warn").length,
  };
}

/** Rule deviations are allowed only by a GM who knowingly confirms at the actual commit. */
export function blockingIssues(result) {return result.all.filter(i=>i.severity==="error");}

/** Validate a level-up against actual actor documents and CE shared rules. */
export function validateLevelUp(lu,actor,mutations,api=coreRules()) {
  const errors=[];
  const push=message=>errors.push(message);
  const isInt=v=>Number.isInteger(Number(v));
  if(!isInt(lu.xpDelta))push("XP adjustment must be an integer.");
  if(mutations.xpLeft<0)push("Not enough earned XP.");
  if(mutations.nextTotalExp<0)push("Total XP cannot be negative.");
  const all=[...(lu.classes??[]),...(lu.newClasses??[])];
  if(all.some(c=>!isInt(c.targetLevel)||c.targetLevel<c.baseLevel||c.targetLevel>15))push("Invalid class target level.");
  if(new Set(all.map(c=>c.name.toLowerCase())).size!==all.length)push("Duplicate class selections.");
  const slots=unlockedFeatSlots(Math.max(0,...all.map(c=>c.targetLevel)));
  for(const [lv,f] of Object.entries(lu.newFeats??{}))if(f&&(!slots.includes(Number(lv))||lu.existingSlotLevels?.includes(Number(lv))))push("Invalid or occupied combat feat slot "+lv+".");
  if(Object.values(lu.growths??{}).some(v=>!isInt(v)||Number(v)<0))push("Growth must be a nonnegative integer.");
  const items=[...(actor?.items??[])].map(i=>({name:i.name,type:i.type,flags:i.flags,system:{...i.system},id:i.id??i._id}));
  for(const c of lu.classes??[]){const i=items.find(x=>x.id===c.itemId);if(i)i.system.skilllevel=c.targetLevel;}
  for(const c of lu.newClasses??[])items.push({name:c.name,type:"skill",flags:c.flags,system:{...c.system,skilllevel:c.targetLevel,exptable:c.exptable,skilltype:c.skilltype}});
  for(const [lv,f] of Object.entries(lu.newFeats??{}))if(f)items.push({name:f.name,type:"combatability",flags:f.flags,system:{...f.system,featSource:"slot",featLevel:Number(lv),equip:true}});
  if(api)for(const i of [...api.validateClasses(items),...api.validateFeats(items)])if(i.severity==="error")push(i.message);
  return [...new Set(errors)];
}
