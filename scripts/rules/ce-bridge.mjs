// Boundary between wizard selection data and the CE-native rules engine.
export const coreRules=()=>globalThis.game?.sw25?.characterRules;
export function nativeItems(state={}) {
  const items=[];
  const native=(row,type,patch={})=>({name:row.name,type,flags:row.flags??{},system:{...(row.system??{}),...patch}});
  if(state.race)items.push(native(state.race,"race",{restricted:state.race.restricted}));
  for(const c of state.classes??[])if(c.level>0)items.push(native(c,"skill",{skilllevel:c.level,skilltype:c.skilltype,exptable:c.exptable}));
  for(const [lv,f] of Object.entries(state.featSlots??{}))if(f)items.push(native(f,"combatability",{featSource:"slot",featLevel:Number(lv),equip:true}));
  for(const e of state.equipment??[])items.push(native(e,e.type,{equip:!!e.equipped,pp:e.system?.pp??e.defense,reqstr:e.system?.reqstr??e.reqstr,dodge:e.system?.dodge??e.dodge,category:e.system?.category??e.category,usage:e.system?.usage??e.usage,rank:e.system?.rank??e.rank,quantity:e.qty}));
  return items;
}
export function nativeSystem(state,abilities,totalxp) {
  return {race:state.race?.name,attributes:{totalexp:totalxp},abilities:Object.fromEntries(Object.entries(abilities).map(([k,a])=>[k,{racevalue:a.base,valuebase:a.rollNum,valuegrowth:a.growth,valuemodify:a.bonus}]))};
}
export function requireCoreRules(){
  const api=coreRules();
  if(!api?.previewCharacter||!api?.validateEquipment||!api?.validateFeats||!api?.validateClasses)throw new Error("This builder requires the updated CE character rules API. Install the matching system development build first.");
  return api;
}
