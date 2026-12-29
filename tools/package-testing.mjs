/**
 * Generate a separately installable Foundry test module from stable-namespaced
 * source. Keep ordinary development files reusable for production promotion.
 *
 * Usage: node tools/package-testing.mjs <new-output-directory> <test-version>
 *
 * Test staging includes regression fixtures; the release workflow archives
 * only runtime assets. No stable branch, manifest or installed world is edited.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const output=path.resolve(process.argv[2]??"");
const version=process.argv[3]??"";
assert.match(version,/^0\.2\.0-testing\.\d+$/);
assert(process.argv[2] && !fs.existsSync(output),"Output directory must not exist");
const testId="sw25-ce-charbuilder-test";
const systemId="sw25-ce-test";
const manifestURL="https://raw.githubusercontent.com/CrestedEcho/sw25-ce-charbuilder/testing-manifest/module.json";
const downloadURL=`https://github.com/CrestedEcho/sw25-ce-charbuilder/releases/download/testing-v${version}/module.zip`;
fs.mkdirSync(output,{recursive:true});
for(const entry of ["module.json","README.md","data","lang","scripts","styles","templates","tests"]){
  fs.cpSync(path.join(root,entry),path.join(output,entry),{recursive:true,errorOnExist:true});
}
function translate(s){
  return s.replaceAll("sw25-ce-charbuilder",testId)
    .replace(/\bsw25-ce\b(?!-charbuilder|-test)/g,systemId)
    .replaceAll("sw25-compendium","sw25-compendium-test");
}
function walk(dir){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const p=path.join(dir,entry.name);
    if(entry.isDirectory()) walk(p);
    else if(/\.(mjs|hbs|css|json)$/.test(p)) fs.writeFileSync(p,translate(fs.readFileSync(p,"utf8")));
  }
}
for(const entry of ["data","lang","scripts","styles","templates","tests"]) walk(path.join(output,entry));
const p=path.join(output,"module.json");
const m=JSON.parse(fs.readFileSync(p,"utf8"));
m.id=testId;
m.title="Sword World 2.5 CE Testing — Character Creator & Level-Up";
m.description="Experimental testing companion for the separate Sword World 2.5 CE Testing system. Enable only in disposable sw25-ce-test worlds.";
m.version=version;
m.compatibility={minimum:"14",verified:"14"};
m.relationships.systems=[{id:systemId,type:"system",compatibility:{minimum:"3.0.0-testing.15"}}];
m.manifest=manifestURL;
m.download=downloadURL;
fs.writeFileSync(p,JSON.stringify(m,null,2)+"\n");
// Guard before calling the native API or registering a stable-world UI.
// Fail the release if source changes invalidate an expected patch location.
function patch(file,changes){
  const p=path.join(output,file);
  let text=fs.readFileSync(p,"utf8");
  for(const [before,after,expected=1] of changes){
    const count=text.split(before).length-1;
    assert.equal(count,expected,`Expected ${expected} occurrence(s) of "${before}" in ${file}; re-audit test packaging`);
    text=text.replaceAll(before,after);
  }
  fs.writeFileSync(p,text);
}
const stableWarning='if(!game.sw25?.characterRules) return ui.notifications.warn("This builder requires its matching CE development system.");';
patch("scripts/main.mjs",[
  ['const MODULE_ID = "sw25-ce-charbuilder-test";','const MODULE_ID = "sw25-ce-charbuilder-test";\nconst SYSTEM_ID = "sw25-ce-test";\nconst isTestingSystem = () => globalThis.game?.system?.id === SYSTEM_ID;'],
  [stableWarning,'if(!isTestingSystem() || !game.sw25?.characterRules) return ui.notifications.warn("This builder is for the separate CE Testing system, not stable CE.");',3],
  ['Hooks.once("init", () => {','Hooks.once("init", () => {\n  if (!isTestingSystem()) return;'],
  ['Hooks.on("renderActorDirectory", (app, html) => {','Hooks.on("renderActorDirectory", (app, html) => {\n  if (!isTestingSystem()) return;'],
  ['Hooks.on("getActorSheetHeaderButtons", (sheet, buttons) => {','Hooks.on("getActorSheetHeaderButtons", (sheet, buttons) => {\n  if (!isTestingSystem()) return;'],
  ['Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {','Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {\n  if (!isTestingSystem()) return;'],
]);
patch("scripts/compendium-loader.mjs",[
  ['if (pack.documentName !== "Item") continue;',
   'if (pack.documentName !== "Item") continue;\n    // Do not read the stable system or content packs even if manually exposed.\n    const namespace = String(pack.collection ?? "").split(".")[0];\n    if (namespace === "sw25-ce" || namespace === "sw25-compendium" || pack.metadata?.system === "sw25-ce") continue;'],
]);
patch("tests/app-entrypoints.test.mjs",[
  ["globalThis.game={user:","globalThis.game={system:{id:'sw25-ce-test'},user:"],
  ["fail=true;",'game.system.id="sw25-ce";\n   await api.api.openCreator();\n   assert.match(messages.at(-1),/separate CE Testing system/);\n   await api.api.openLevelUp(actor);\n   assert.match(messages.at(-1),/separate CE Testing system/);\n   game.system.id="sw25-ce-test";\n   fail=true;'],
]);
// Explicit namespace/compendium isolation test, present only in test staging.
fs.writeFileSync(path.join(output,"tests/testing-isolation.test.mjs"),`
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {loadCatalog, clearCatalogCache} from "../scripts/compendium-loader.mjs";

test("testing manifest and catalog stay separate from stable packages",async()=>{
 const m=JSON.parse(readFileSync(new URL("../module.json",import.meta.url)));
 assert.equal(m.id,"sw25-ce-charbuilder-test");
 assert.deepEqual(m.relationships.systems.map(x=>x.id),["sw25-ce-test"]);
 const calls=[];
 const pack=(collection,system,name)=>({documentName:"Item",collection,metadata:{system},
   async getIndex(options){calls.push(collection);assert.ok(options.fields.includes("flags.sw25-ce-test"));return [{_id:"fixture",type:"race",name,system:{},flags:{"sw25-ce-test":{slug:"fixture"}}}]}});
 globalThis.game={items:[],packs:[pack("sw25-ce.races","sw25-ce","Stable System Race"),
   pack("sw25-compendium.sw-races",undefined,"Stable Compendium Race"),
   pack("other.stable","sw25-ce","Other Stable Race"),
   pack("sw25-compendium-test.sw-races","sw25-ce-test","Testing Race"),
   pack("homebrew.races",undefined,"Homebrew Race")]};
 try{
  clearCatalogCache();const catalog=await loadCatalog();
  assert.deepEqual(calls,["sw25-compendium-test.sw-races","homebrew.races"]);
  assert.deepEqual(catalog.races.map(r=>r.name),["Homebrew Race","Testing Race"]);
  assert.ok(catalog.races.every(r=>r.flags["sw25-ce-test"]?.slug==="fixture"));
 }finally{clearCatalogCache();delete globalThis.game;}
});
`);
fs.writeFileSync(path.join(output,"README.md"),fs.readFileSync(path.join(root,"TESTING.md"),"utf8"));
console.log(`Prepared ${testId} ${version}: ${output}`);
