/** Native Background documents, one per source row; each class alternative
 * becomes a separate wizard choice while preserving the single document UUID. */
import { birthsForRace } from "../../data/rules-data.mjs";
const SYS="sw25-ce";
const str=v=>String(v??"").trim();
export const normalizeRaceKey=v=>str(v).normalize("NFKC").toLowerCase().replace(/[\s_-]+/g,"-");
export function raceKeysFor(race){
  const flags=race?.flags?.[SYS]??{};
  return new Set([race?.name,flags.slug,flags.data?.slug].map(normalizeRaceKey).filter(Boolean));
}
export function matchesRace(race,keys){
  const selected=raceKeysFor(race);
  return Array.isArray(keys)&&keys.some(k=>selected.has(normalizeRaceKey(k)));
}
const validInt=(v,max)=>(typeof v==="number"||typeof v==="string"&&/^\d+$/.test(str(v)))&&Number.isInteger(Number(v))&&Number(v)>=0&&Number(v)<=max;
const baseValue=v=>/^2d(?:6)?$/i.test(str(v))?"2d":validInt(v,40)?Number(v):null;
const xpValue=v=>validInt(v,100000)?Number(v):null;
function normalizeClass(c){
  const name=str(c?.name),uuid=str(c?.uuid),level=Number(c?.level);
  return {name,uuid,level};
}
export function summarizeBackground(doc,sourceLabel=""){
  const s=doc?.system??{};
  if(doc?.type!=="background"||!str(s.birthId)||s.birthId!==str(s.birthId)||!str(doc.uuid)||!str(s.title)||!Array.isArray(s.raceKeys)||!s.raceKeys.length)return null;
  if(!Array.isArray(s.classOptions)||!s.classOptions.length||s.classOptions.some(a=>!Array.isArray(a)))return null;
  const skill=baseValue(s.base?.skill),body=baseValue(s.base?.body),mind=baseValue(s.base?.mind),xp=xpValue(s.unspentXp);
  if([skill,body,mind,xp].some(v=>v===null))return null;
  return {uuid:doc.uuid,documentName:str(doc.name),name:str(s.title),birthId:str(s.birthId),raceName:str(s.raceName),
    raceKeys:s.raceKeys.map(str),table:str(s.table),roll:str(s.roll),source:str(s.source),catalogSource:sourceLabel,status:str(s.status),
    skill,body,mind,xp,classOptions:s.classOptions.map(a=>a.map(normalizeClass))};
}
/** Authoritative comparison for resolved document identity (all choices). */
export function backgroundFingerprint(row){
  if(!row)return null;
  return JSON.stringify([row.uuid,row.documentName,row.name,row.birthId,row.raceName,row.raceKeys,row.table,row.roll,row.source,row.status,row.skill,row.body,row.mind,row.xp,row.classOptions]);
}
export function classForBackground(c,catalog){
  if(c.uuid){
    const s=catalog.skillsByUuid?.get?.(c.uuid)??catalog.skills?.find(s=>s.uuid===c.uuid);
    return s&&s.name===c.name?s:null;
  }
  return null;
}
export function nativeBirthOptions(row,catalog){
  return row.classOptions.map((classes,optionIndex)=>{
    const seen=new Set();
    const missingClasses=classes.filter(c=>{
      const key=c.name.toLowerCase(),duplicate=seen.has(key);seen.add(key);
      return duplicate||!c.name||c.level!==1||!classForBackground(c,catalog);
    }).map(c=>c.name||"(unidentified class)");
    return {...row,id:row.birthId+"-"+optionIndex,optionIndex,classes,missingClasses,reference:row.status!=="2.5",fingerprint:backgroundFingerprint(row)};
  });
}
const bundledEdition=table=>{
  const code=String(table??"").match(/^Table \d+ \(([^)]+)\)$/)?.[1];
  if(["CR I","CR II","CR III","ML","BM","AR","OPB","BR","BS"].includes(code))return "2.5";
  if(["CG","IB","RGB","LL","BB","BT"].includes(code))return "legacy/reference";
  return "review";
};
const customBirth=()=>({id:"custom",table:"Custom",roll:"-",name:"Custom Background",xp:3000,skill:7,body:7,mind:7,classes:[],custom:true});
/** Native pack installed: do not fill absent races with bundled entries.
 * Absent pack: the historical dataset remains a compatibility fallback,
 * and world-native exact birth IDs replace bundled rows where available. */
export function catalogBirthsForRace(catalog={},race){
  if(!race?.name)return {births:[],notice:""};
  const native=(catalog.backgrounds??[]).filter(b=>matchesRace(race,b.raceKeys));
  const options=native.flatMap(b=>nativeBirthOptions(b,catalog));
  if(catalog.backgroundPackAvailable){
    return {births:[...options,customBirth()],notice:options.length?"":"No matching native Backgrounds were found for this race. Choose a GM-approved custom background or verify the installed compendium."};
  }
  const overridden=new Set(native.map(b=>b.birthId));
  const fallback=birthsForRace(race.name).filter(b=>!b.custom&&!overridden.has(b.id.replace(/-\d+$/,"")));
  return {births:[...options,...fallback.map(b=>({...b,bundled:true,status:bundledEdition(b.table),reference:bundledEdition(b.table)!=="2.5",
    missingClasses:(b.classes??[]).filter(c=>!catalog.skills?.some(s=>s.name.toLowerCase()===c.name.toLowerCase())).map(c=>c.name)})),customBirth()],
    notice:"Native Background compendium unavailable. Bundled legacy compatibility data is shown; install the matching content pack for linked Background items."};
}
/** Refuse stale, swapped or tampered documents even for a GM override. */
export function verifyBackgroundSelection(selection,doc,race){
  if(!selection?.uuid)return null;
  const row=summarizeBackground({...doc,uuid:selection.uuid});
  if(!row||backgroundFingerprint(row)!==selection.fingerprint||!matchesRace(race,row.raceKeys))throw Error("Background catalog identity or race changed. Refresh and re-select the background.");
  if(!Number.isInteger(selection.optionIndex)||selection.id!==row.birthId+"-"+selection.optionIndex)throw Error("Background class alternative changed. Re-select the background.");
  const option=row.classOptions[selection.optionIndex];
  if(!option||JSON.stringify(option)!==JSON.stringify(selection.classes))throw Error("Background class alternative changed. Re-select the background.");
  // Fingerprint protects authoritative row; compare the public selected values
  // separately in case wizard state changed independent of its snapshot.
  for(const k of ["birthId","name","skill","body","mind","xp","status"])if(selection[k]!==row[k])throw Error("Background source values changed. Re-select the background.");
  return row;
}
export function requireBackgroundClasses(selection,classes,catalog=null){
  if(!selection)return;
  if(!selection.uuid){
    const missing=(selection.classes??[]).find(c=>!classes.some(a=>a.name.toLowerCase()===c.name.toLowerCase()&&Number(a.level)>=c.level));
    if(missing)throw Error("Background requires the class "+missing.name+". Resolve or choose a different background.");
    return;
  }
  const seen=new Set();
  const missing=(selection.classes??[]).find(c=>{
    const key=String(c.name??"").toLowerCase(),duplicate=seen.has(key);seen.add(key);
    return duplicate||!c.uuid||!c.name||c.level!==1||(catalog&&!classForBackground(c,catalog))||!classes.some(a=>a.name===c.name&&a.uuid===c.uuid&&Number(a.level)>=c.level&&Number(a.freeLevel)===c.level);
  });
  if(missing)throw Error("Background requires the exact class "+(missing.name||"(unidentified)")+". Resolve or choose a different background.");
}
