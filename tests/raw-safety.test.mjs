import test from "node:test";
import assert from "node:assert/strict";
import {birthsForRace} from "../data/rules-data.mjs";
import {computeDerivedStats} from "../scripts/rules/derived.mjs";
import {createDefaultState,buildActorUpdateData,buildEmbeddedItemsData,buildLevelUpStateFromActor,buildLevelUpMutations,levelSnapshot} from "../scripts/rules/actor-export.mjs";
import {evaluateIssues,blockingIssues,validateLevelUp} from "../scripts/rules/validation.mjs";
import {pointBuyCostForRoll} from "../scripts/rules/abilities.mjs";

const build=(overrides={})=>createDefaultState({name:"Test only",race:{name:"Human"},background:{name:"Warrior",xp:3000,classes:[]},classes:[{name:"Fighter",exptable:"A",level:2}],featSlots:{1:{name:"Aimed Attack I"}},abilities:Object.fromEntries(["dex","agi","str","vit","int","mnd"].map(k=>[k,{roll:7,growth:0,bonus:0}])),...overrides});
test("noncaster MP and CE pp defense fallback",()=>{
 const d=computeDerivedStats(build({equipment:[{name:"Cloth Armor",type:"armor",equipped:true,system:{pp:2}}]}));
 assert.equal(d.mp,14); assert.equal(d.defense,2);
});
test("background zero and class alternatives are preserved",()=>{
 const fl=birthsForRace("Fluorite").find(b=>b.name==="Sorcerer");
 assert.equal(fl.body,0);
 const merc=birthsForRace("Human").filter(b=>b.name==="Mercenary");
 assert.deepEqual(merc.map(b=>b.classes[0].name).sort(),["Fighter","Grappler"]);
 const human=birthsForRace("Human").find(b=>b.name==="Adventurer");
 assert.deepEqual([human.skill,human.body,human.mind],["2d","2d","2d"]);
});
test("CE XP cumulative ledger avoids persisting used XP; manual bonus roundtrips",()=>{
 const state=build({startingXp:2000,classes:[{name:"Fighter",level:2,freeLevel:1,exptable:"A"}]});
 state.abilities.int.bonus=1;
 const d=computeDerivedStats(state),u=buildActorUpdateData(state);
 assert.deepEqual([d.xpTotal,d.xpSpent,d.xpRemaining],[3000,2000,1000]);
 assert.equal(u["system.attributes.totalexp"],3000);
 assert.equal(Object.hasOwn(u,"system.attributes.useexp"),false);
 assert.equal(u["system.abilities.int.valuemodify"],1);
});
test("missing catalog references fail strictly, stale slots do not export and stowed gear stays stowed",()=>{
 const state=build({featSlots:{1:{name:"Aimed Attack I"},3:{name:"Power Strike I"}},equipment:[{uuid:"w",name:"Sword",type:"weapon",equipped:false}]});
 assert.throws(()=>buildEmbeddedItemsData(state,{}, {strict:true}),/resolve/);
 const items=buildEmbeddedItemsData(state,{w:{name:"Sword",type:"weapon",system:{equip:true}}});
 assert.deepEqual(items.filter(x=>x.type==="combatability").map(x=>x.system.featLevel),[1]);
 assert.equal(items.find(x=>x.type==="weapon").system.equip,false);
});
test("unaffordable level up and unavailable slots are rejected; source spent XP ignored",()=>{
 const actor={id:"a",type:"character",isOwner:true,system:{attributes:{totalexp:2000,useexp:9900},abilities:{}},items:[{id:"s",type:"skill",name:"Fighter",system:{skilllevel:2,exptable:"A"}}],flags:{}};
 const lu=buildLevelUpStateFromActor(actor);
 assert.equal(lu.useExp,2000);
 lu.classes[0].targetLevel=3;lu.newFeats[5]={name:"Power Strike"};
 const m=buildLevelUpMutations(lu,actor);
 assert.equal(m.xpLeft,-1500);
 assert.equal(m.itemCreates.length,0);
 assert.ok(validateLevelUp(lu,actor,m).some(e=>/earned XP/.test(e)));
 assert.equal(Object.hasOwn(m.actorUpdate,"system.attributes.useexp"),false);
 actor.system.attributes.totalexp=3000;
 assert.notEqual(levelSnapshot(actor),lu.snapshot);
});
test("fractional ability, normal growth and unapproved resource changes block RAW creation",()=>{
 assert.equal(pointBuyCostForRoll("2d",7.9),null);
 const state=build({startingXp:9000});state.abilities.dex.roll=7.5;state.abilities.int.growth=1;
 const all=blockingIssues(evaluateIssues(state,computeDerivedStats(state))).map(i=>i.id);
 assert.ok(all.includes("roll-dex"));assert.ok(all.includes("growth-int"));assert.ok(all.includes("creation-budget"));
});
test("shared CE derived preview receives native documents with flags and rules",()=>{
 const state=build({race:{name:"Fluorite",system:{rules:[{key:"mp.bonus",value:15}]},flags:{"sw25-ce":{slug:"fluorite"}}}});
 globalThis.game={sw25:{characterRules:{previewCharacter:(sys,items)=>{
  assert.equal(sys.attributes.totalexp,3000);
  assert.equal(items[0].type,"race"); assert.equal(items[0].system.rules[0].value,15);
  return {abilities:Object.fromEntries(Object.keys(sys.abilities).map(k=>[k,{value:14,mod:2}])),advLevel:2,magicLevel:1,hp:20,mp:45,fortitude:4,willpower:4,defense:2,evasion:0,xpSpent:2000,xpRemaining:1000};
 }}}};
 try{assert.equal(computeDerivedStats(state).mp,45);}finally{delete globalThis.game;}
});
test("entry point cannot overwrite existing actor or apply unapproved level-up",async()=>{
 globalThis.foundry={applications:{api:{ApplicationV2:class{get state(){return 0;} close(){}},HandlebarsApplicationMixin:X=>X}}};
 const notifications=[];globalThis.ui={notifications:{warn:x=>notifications.push(x),error:x=>notifications.push(x)}};
 globalThis.game={user:{isGM:false},sw25:{characterRules:{previewCharacter(){},validateEquipment:()=>[],validateClasses:()=>[],validateFeats:()=>[]}}};
 try{
   const {CharacterCreatorApp}=await import("../scripts/apps/creator-app.mjs");
   const {LevelUpApp}=await import("../scripts/apps/levelup-app.mjs");
   const actor={id:"x",name:"Existing",type:"character",isOwner:true,flags:{},system:{attributes:{totalexp:2000},abilities:{}},items:[{id:"s",name:"Fighter",type:"skill",system:{skilllevel:2,exptable:"A"}}],
    deleteEmbeddedDocuments(){throw Error("must not delete!");},createEmbeddedDocuments(){throw Error("must not create!");},updateEmbeddedDocuments(){throw Error("must not update!");},update(){throw Error("must not update!");}};
   const creator=new CharacterCreatorApp({actor}); await creator._commitToFoundry();
   assert.match(notifications.at(-1),/Existing actors/);
   const lu=new LevelUpApp({actor});lu.builderState.classes[0].targetLevel=3;
   await lu._applyToActor();assert.match(notifications.at(-1),/Not enough earned XP/);
 }finally{delete globalThis.game;delete globalThis.foundry;delete globalThis.ui;}
});

test("valid level-up only writes selected class and cumulative ledger; does not replace inventory",async()=>{
 globalThis.foundry={applications:{api:{ApplicationV2:class{get state(){return 0;} close(){}},HandlebarsApplicationMixin:X=>X}}};
 const notices=[];globalThis.ui={notifications:{info:x=>notices.push(x),warn:x=>notices.push(x),error:x=>notices.push(x)}};
 globalThis.game={user:{isGM:false},sw25:{characterRules:{previewCharacter(){},validateEquipment:()=>[],validateClasses:()=>[],validateFeats:()=>[]},rules:{syncGrants:async()=>{}}}};
 try{
   const {LevelUpApp}=await import("../scripts/apps/levelup-app.mjs");
   const sword={id:"w",name:"Keep sword",type:"weapon",system:{equip:true}};
   const fighter={id:"s",name:"Fighter",type:"skill",system:{skilllevel:2,exptable:"A"}};
   const actor={id:"safe",name:"Existing",type:"character",isOwner:true,flags:{},system:{attributes:{totalexp:5000},abilities:{}},items:[fighter,sword],
     deleteEmbeddedDocuments(){throw Error("must not delete!");},createEmbeddedDocuments(){throw Error("must not create!");},
     async updateEmbeddedDocuments(_kind,updates){assert.deepEqual(updates,[{_id:"s","system.skilllevel":3}]);fighter.system.skilllevel=3;},
     async update(patch){assert.equal(patch["system.attributes.totalexp"],5000);assert.equal(patch["system.attributes.useexp"],undefined);assert.ok(patch["flags.sw25-ce-charbuilder.lastOperation"]);}};
   const lu=new LevelUpApp({actor});lu.builderState.classes[0].targetLevel=3;await lu._applyToActor();
   assert.equal(fighter.system.skilllevel,3);assert.equal(actor.items[1],sword);assert.equal(sword.system.equip,true);
   assert.match(notices.at(-1),/Applied level-up/);
 }finally{delete globalThis.game;delete globalThis.foundry;delete globalThis.ui;}
});

test("ApplicationV2 read-only state stays intact while both wizard contexts prepare",async()=>{
  globalThis.foundry={applications:{api:{ApplicationV2:class{get state(){return 0;}},HandlebarsApplicationMixin:X=>X}}};
  globalThis.game={user:{isGM:true},items:[],packs:[]};
  try {
    const {CharacterCreatorApp}=await import("../scripts/apps/creator-app.mjs");
    const {LevelUpApp}=await import("../scripts/apps/levelup-app.mjs");
    const creator=new CharacterCreatorApp();
    assert.equal(creator.state,0);
    const createContext=await creator._prepareContext();
    assert.equal(createContext.state,creator.builderState);
    assert.equal(createContext.step,"start");
    const actor={id:"fixture",type:"character",name:"Fixture",isOwner:true,system:{attributes:{totalexp:3000},abilities:{}},items:[{id:"s",name:"Fighter",type:"skill",system:{skilllevel:1,exptable:"A"}}],flags:{}};
    const levelup=new LevelUpApp({actor});
    assert.equal(levelup.state,0);
    const context=await levelup._prepareContext();
    assert.equal(context.state,levelup.builderState);
    assert.equal(context.currentClasses[0].targetLevel,1);
  }finally{delete globalThis.foundry;delete globalThis.game;}
});
