import test from "node:test";
import assert from "node:assert/strict";
import {loadCatalog,clearCatalogCache} from "../scripts/compendium-loader.mjs";
import {catalogBirthsForRace,verifyBackgroundSelection,requireBackgroundClasses} from "../scripts/rules/background-catalog.mjs";
import {createDefaultState,buildActorUpdateData,buildEmbeddedItemsData} from "../scripts/rules/actor-export.mjs";
import {computeDerivedStats} from "../scripts/rules/derived.mjs";
import {evaluateIssues,blockingIssues} from "../scripts/rules/validation.mjs";
const SYS="sw25-ce";
const CONTENT="sw25-compendium";
const SKILL="Compendium."+CONTENT+".sw-classes.Item.fighter";
const BARD="Compendium."+CONTENT+".sw-classes.Item.bard";
const BG="Compendium."+CONTENT+".sw-backgrounds.Item.h1";
const race={name:"Human",flags:{[SYS]:{slug:"human"}}};
const classDoc=(name,uuid,exptable="A")=>({type:"skill",name,uuid,system:{exptable,skilltype:"otherskill"}});
const row=(patch={},uuid=BG)=>({type:"background",uuid,name:"Human — Warrior (Core I)",system:{title:"Warrior",raceName:"Human",raceKeys:["human"],birthId:"human-1",table:"Core I",roll:"3",source:"CR I p. 69",status:"2.5",base:{skill:6,body:0,mind:7},unspentXp:2000,classOptions:[[{name:"Fighter",uuid:SKILL,level:1}],[{name:"Bard",uuid:BARD,level:1}]],...patch}});
const pack=(collection,entries)=>({collection,documentName:"Item",metadata:{label:collection},async getIndex({fields}) {assert.ok(fields.includes("system.classOptions"));return entries;}});
async function catalog(items=[],packs=[]){
  globalThis.game={items,packs};clearCatalogCache();
  try{return await loadCatalog();}finally{clearCatalogCache();delete globalThis.game;}
}
test("native alternate rows share source document; exact world birthId override and distinct IDs, zero preserved",async()=>{
 const other=row({birthId:"human-2",title:"Another",unspentXp:1500},BG+"other");
 const override=row({title:"Homebrew warrior",unspentXp:0},"Item.world");
 const worldFighter=classDoc("Fighter","Item.world-class","B");
 const c=await catalog([override,worldFighter],[pack("homebrew.bg",[row({title:"Other pack"},BG+"otherpack")]),pack(CONTENT+".sw-backgrounds",[row(),other]),pack(CONTENT+".sw-classes",[classDoc("Fighter",SKILL),classDoc("Bard",BARD,"B")])]);
 const {births,notice}=catalogBirthsForRace(c,race);
 assert.equal(notice,"");assert.equal(births.length,5);
 assert.deepEqual(births.slice(0,2).map(b=>[b.id,b.uuid,b.name,b.xp,b.body,b.classes[0].uuid,b.missingClasses.length]),[
  ["human-1-0","Item.world","Homebrew warrior",0,0,SKILL,0],["human-1-1","Item.world","Homebrew warrior",0,0,BARD,0]]);
 assert.equal(c.skills.find(s=>s.name==="Fighter").uuid,"Item.world-class");
 const noOverride=await catalog([], [pack("homebrew.bg",[row({title:"Other pack"},BG+"otherpack")]),pack(CONTENT+".sw-backgrounds",[row()])]);
 assert.equal(catalogBirthsForRace(noOverride,race).births[0].uuid,BG);
});
test("installed pack without exact race offers only custom; unavailable pack uses legacy fallback",async()=>{
 let c=await catalog([], [pack(CONTENT+".sw-backgrounds",[row()])]);
 assert.deepEqual(catalogBirthsForRace(c,{name:"Human Variant"}).births.map(b=>b.id),["custom"]);
 assert.match(catalogBirthsForRace(c,{name:"Human Variant"}).notice,/No matching native/);
 assert.equal(catalogBirthsForRace(c,{name:"Human Variant",flags:{[SYS]:{slug:"human"}}}).births.length,3);
 c=await catalog();
 const fallback=catalogBirthsForRace(c,race);
 assert.match(fallback.notice,/unavailable/);assert.ok(fallback.births.some(b=>b.name==="Adventurer"&&!b.uuid&&b.skill==="2d"));
 c=await catalog([], [pack(CONTENT+".sw-backgrounds",[])]);
 assert.equal(catalogBirthsForRace(c,race).births.length,1);
});
test("Human rolled bases, no-class option and review status maintained; missing linked classes block",async()=>{
 const ad=row({birthId:"human-0",title:"Adventurer",base:{skill:"2d",body:"2d6",mind:"2d"},classOptions:[[]],status:"legacy/reference"},BG+"ad");
 const missing=row({birthId:"human-2",classOptions:[[{name:"Warlock",uuid:"",level:1}]],status:"review"},BG+"missing");
 const c=await catalog([], [pack(CONTENT+".sw-backgrounds",[ad,missing])]);
 const [a,b]=catalogBirthsForRace(c,race).births;
 assert.deepEqual([a.skill,a.body,a.mind,a.classes,a.reference],["2d","2d","2d",[],true]);
 assert.deepEqual(b.missingClasses,["Warlock"]);assert.throws(()=>requireBackgroundClasses(b,[],c),/Warlock/);
 const state=createDefaultState({race,background:a,name:"Review"});
 assert.ok(blockingIssues(evaluateIssues(state,computeDerivedStats(state))).some(i=>i.id==="reference-background"));
});
test("new actor embeds only the chosen authoritative Background reference; zero and XP preserved, no double class grant",async()=>{
 const original=row();original._id="bad";original.folder="folder";original._stats={systemId:SYS};
 const c=await catalog([], [pack(CONTENT+".sw-backgrounds",[original]),pack(CONTENT+".sw-classes",[classDoc("Fighter",SKILL),classDoc("Bard",BARD,"B")])]);
 const choice=catalogBirthsForRace(c,race).births[0];
 const state=createDefaultState({race,name:"New Hero",background:choice,bases:{skill:6,body:0,mind:7},startingXp:choice.xp,classes:[{name:"Fighter",uuid:SKILL,level:1,freeLevel:1,exptable:"A"}]});
 assert.equal(computeDerivedStats(state).xpTotal,3000);
 const resolved={[BG]:original,[SKILL]:classDoc("Fighter",SKILL)};
 const items=buildEmbeddedItemsData(state,resolved,{strict:true});
 const ref=items.find(i=>i.type==="background");assert.ok(ref);assert.equal(ref.system.birthId,"human-1");assert.equal(ref.system.base.body,0);
 assert.equal(ref.flags[SYS].backgroundChoice,0);assert.equal(ref.flags[SYS].backgroundApplied,true);assert.equal(ref.flags.core.sourceId,BG);
 for(const k of ["_id","_stats","folder"])assert.equal(Object.hasOwn(ref,k),false);
 assert.equal(items.filter(i=>i.type==="skill").length,1);assert.equal(items.find(i=>i.type==="skill").system.skilllevel,1);
 const update=buildActorUpdateData(state);assert.equal(update["system.attributes.totalexp"],3000);assert.equal(update["system.abilities.str.racevalue"],0);
 assert.throws(()=>buildEmbeddedItemsData(state,{...resolved,[BG]:row({unspentXp:3000})},{strict:true}),/identity/);
 assert.throws(()=>verifyBackgroundSelection({...choice,optionIndex:1},original,race),/alternative/);
 assert.throws(()=>verifyBackgroundSelection(choice,original,{name:"Elf"}),/race changed/);
 assert.throws(()=>requireBackgroundClasses(choice,[{name:"Fighter",uuid:"Item.world",level:1,freeLevel:1}],c),/exact class/);
});
import {HIGH_LEVEL_TABLE} from "../data/rules-data.mjs";
test("actual wizard selection applies native free class, rolled Human bases and high-level XP without adding a second class",async()=>{
 const ad=row({birthId:"human-0",title:"Adventurer",base:{skill:"2d",body:"2d",mind:"2d"},unspentXp:3000,classOptions:[[]]},BG+"ad");
 const c=await catalog([], [pack(CONTENT+".sw-backgrounds",[row(),ad]),pack(CONTENT+".sw-classes",[classDoc("Fighter",SKILL),classDoc("Bard",BARD,"B")])]);
 let rolls=0;
 const old={foundry:globalThis.foundry,game:globalThis.game,Roll:globalThis.Roll,ui:globalThis.ui};
 try{
 globalThis.foundry={applications:{api:{ApplicationV2:class{render(){}},HandlebarsApplicationMixin:X=>X}}};
 globalThis.game={user:{isGM:true}};
 globalThis.ui={notifications:{warn:()=>{}}};
 globalThis.Roll=class{constructor(formula){assert.equal(formula,"2d6");} async evaluate(){rolls++;this.total=7;return this;}};
 const {CharacterCreatorApp}=await import("../scripts/apps/creator-app.mjs");
 const app=new CharacterCreatorApp();
 app.catalog=c;app.builderState.race=race;app.builderState.creationType="highlevel";
 const evt={preventDefault(){}};
 await app._handleAction(evt,{dataset:{action:"select-birth",birthId:"human-1-0"}});
 assert.equal(app.builderState.background.uuid,BG);
 assert.deepEqual(app.builderState.bases,{skill:6,body:0,mind:7});
 assert.equal(app.builderState.startingXp,2000+HIGH_LEVEL_TABLE[0].additionalXp);
 assert.deepEqual(app.builderState.classes.map(({name,uuid,level,freeLevel})=>({name,uuid,level,freeLevel})),[{name:"Fighter",uuid:SKILL,level:1,freeLevel:1}]);
 await app._handleAction(evt,{dataset:{action:"select-birth",birthId:"human-1-1"}});
 assert.deepEqual(app.builderState.classes.map(c=>c.name),["Bard"]);
 await app._handleAction(evt,{dataset:{action:"select-birth",birthId:"human-0-0"}});
 assert.equal(rolls,3);assert.deepEqual(app.builderState.bases,{skill:7,body:7,mind:7});
 assert.equal(app.builderState.startingXp,3000+HIGH_LEVEL_TABLE[0].additionalXp);
 assert.equal(app.builderState.classes.length,0);
 }finally{Object.assign(globalThis,old);}
});
test("malformed native base ranges and repeated class links are not applied",async()=>{
 const baseBad=row({birthId:"human-4",base:{skill:41,body:0,mind:7}},BG+"bad");
 const xpBad=row({birthId:"human-5",unspentXp:true},BG+"xpbad");
 const duplicate=row({birthId:"human-6",classOptions:[[{name:"Fighter",uuid:SKILL,level:1},{name:"Fighter",uuid:SKILL,level:1}]]},BG+"dup");
 const c=await catalog([], [pack(CONTENT+".sw-backgrounds",[baseBad,xpBad,duplicate]),pack(CONTENT+".sw-classes",[classDoc("Fighter",SKILL)])]);
 assert.equal(c.backgrounds.length,1);
 const b=catalogBirthsForRace(c,race).births[0];assert.deepEqual(b.missingClasses,["Fighter"]);
 assert.throws(()=>requireBackgroundClasses(b,[{name:"Fighter",uuid:SKILL,level:1,freeLevel:1}],c),/exact class/);
});
test("commit rejects stale class XP table/category even with GM override before creating actor; export refuses stale native source",async()=>{
 const nativeRace={...race,uuid:"Item.human",type:"race",system:{}};
 const original=row();
 const oldSkill=classDoc("Fighter",SKILL,"A");
 const c=await catalog([], [pack(CONTENT+".sw-backgrounds",[original]),pack(CONTENT+".sw-classes",[oldSkill,classDoc("Bard",BARD,"B")])]);
 const choice=catalogBirthsForRace(c,nativeRace).births[0];
 const state=createDefaultState({name:"Fresh Hero",race:nativeRace,background:choice,bases:{skill:6,body:0,mind:7},startingXp:2000,overrideReason:"GM test",classes:[{name:"Fighter",uuid:SKILL,level:1,freeLevel:1,exptable:"A",skilltype:"otherskill",system:oldSkill.system}]});
 const old={game:globalThis.game,foundry:globalThis.foundry,Actor:globalThis.Actor,fromUuid:globalThis.fromUuid,ui:globalThis.ui};
 let creates=0;
 try{
  const notices=[];
  globalThis.foundry={applications:{api:{ApplicationV2:class{render(){}},HandlebarsApplicationMixin:X=>X,DialogV2:{confirm:async()=>true}}}};
  globalThis.game={user:{isGM:true},sw25:{characterRules:{
    previewCharacter:(s)=>({abilities:Object.fromEntries(Object.entries(s.abilities).map(([k,a])=>[k,{value:a.racevalue+a.valuebase,mod:1}])),advLevel:1,magicLevel:0,hp:12,mp:10,fortitude:2,willpower:2,defense:0,evasion:0,xpSpent:1000,xpRemaining:2000}),
    validateEquipment:()=>[],validateClasses:()=>[],validateFeats:()=>[],applyRace:async()=>{},equipToSlot:async()=>{},slotAccepts:()=>true,ensureDefaultChecks:async()=>{}
  }}};
  globalThis.ui={notifications:{error:m=>notices.push(m),warn:m=>notices.push(m)}};
  globalThis.Actor={create(){creates++;throw Error("must not create on stale metadata");}};
  const {CharacterCreatorApp}=await import("../scripts/apps/creator-app.mjs");
  for(const changed of [{...oldSkill,system:{...oldSkill.system,exptable:"B"}},{...oldSkill,system:{...oldSkill.system,skilltype:"magicuserskill"}}]){
    globalThis.fromUuid=async uuid=>({toObject:()=>({[BG]:original,[SKILL]:changed,[nativeRace.uuid]:nativeRace})[uuid]});
    const creator=new CharacterCreatorApp();creator.catalog=c;creator.builderState=structuredClone(state);
    await creator._commitToFoundry();
    assert.match(notices.at(-1),/Class XP table or category changed for Fighter/);
    assert.throws(()=>buildEmbeddedItemsData(state,{[BG]:original,[SKILL]:changed},{strict:true}),/Class XP table or category changed/);
  }
  assert.equal(creates,0);
 }finally{Object.assign(globalThis,old);}
});
