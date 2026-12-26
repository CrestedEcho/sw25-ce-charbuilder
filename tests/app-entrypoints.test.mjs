import test from "node:test";
import assert from "node:assert/strict";

test("both module entry points use the ApplicationV2 lifecycle and report render failures",async()=>{
 const api={};const messages=[];let fail=false;
 globalThis.foundry={applications:{api:{ApplicationV2:class{
   get state(){return 0;}
   async render(options){assert.deepEqual(options,{force:true});if(fail)throw new Error("test render failure");await this._prepareContext();return this;}
 },HandlebarsApplicationMixin:X=>X}}};
 globalThis.Hooks={once:(event,fn)=>{if(event==="init")fn();},on:()=>{}};
 globalThis.game={user:{isGM:true},items:[],packs:[],sw25:{characterRules:{validateEquipment:()=>[],validateClasses:()=>[],validateFeats:()=>[]}},modules:new Map([["sw25-ce-charbuilder",api]])};
 globalThis.ui={notifications:{error:m=>messages.push(m),warn:m=>messages.push(m)}};
 try {
   await import("../scripts/main.mjs");
   const created=await api.api.openCreator();
   assert.equal(created.state,0);
   assert.ok(created.builderState);
   const actor={id:"fixture",type:"character",name:"Fixture",isOwner:true,system:{attributes:{totalexp:3000},abilities:{}},items:[{id:"s",name:"Fighter",type:"skill",system:{skilllevel:1,exptable:"A"}}],flags:{}};
   const leveled=await api.api.openLevelUp(actor);
   assert.equal(leveled.state,0);
   assert.ok(leveled.builderState.classes.length);
   fail=true;
   await api.api.openCreator();
   assert.match(messages.at(-1),/Character Creator could not open: test render failure/);
   await api.api.openLevelUp(actor);
   assert.match(messages.at(-1),/Level Up could not open: test render failure/);
 }finally{for(const key of ["foundry","Hooks","game","ui"])delete globalThis[key];}
});
