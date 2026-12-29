/** Optional cross-repo integration audit of the actual native Background catalog.
 * Usage: node tools/audit-background-content.mjs CONTENT_ROOT [BUILDER_ROOT] [MODULE_ID]
 * A staged builder and staged content source may be tested the same way.
 */
import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
const [root,builderRoot=".",moduleId="sw25-compendium"]=process.argv.slice(2);
if(!root)throw Error("Specify the companion content repository or stage directory.");
const mod=relative=>import(pathToFileURL(path.resolve(builderRoot,relative)));
const {loadCatalog,clearCatalogCache}=await mod("scripts/compendium-loader.mjs");
const {catalogBirthsForRace,nativeBirthOptions}=await mod("scripts/rules/background-catalog.mjs");
function pack(name,type){
  const collection=moduleId+"."+name;
  const entries=fs.readdirSync(path.join(root,"_source",name)).filter(f=>f.endsWith(".json")).map(f=>JSON.parse(fs.readFileSync(path.join(root,"_source",name,f),"utf8"))).filter(d=>d.type===type).map(d=>({...d,uuid:"Compendium."+collection+".Item."+d._id}));
  return {entries,documentName:"Item",collection,metadata:{label:name},getIndex:async()=>entries};
}
const packs=[pack("sw-backgrounds","background"),pack("sw-classes","skill"),pack("sw-races","race")];
globalThis.game={items:[],packs};
clearCatalogCache();
const catalog=await loadCatalog();
assert.equal(catalog.backgroundPackAvailable,true);
assert.equal(catalog.backgrounds.length,packs[0].entries.length,"Every actual source Background must be accepted");
const known=new Set(),choices=new Set(),missing=[],counts={};
for(const race of catalog.races){
  const {births}=catalogBirthsForRace(catalog,race);
  for(const b of births.filter(b=>b.uuid)){
    known.add(b.birthId);choices.add(b.id);
  }
}
for(const row of catalog.backgrounds){
  assert.ok(known.has(row.birthId),"No race matched row "+row.birthId);
  counts[row.status]=(counts[row.status]??0)+1;
  for(const b of nativeBirthOptions(row,catalog)){
    assert.ok(choices.has(b.id));
    if(b.missingClasses.length){
      assert.notEqual(row.status,"2.5","Current canonical background cannot have missing class links");
      missing.push({id:b.id,classes:b.missingClasses});
    }
  }
}
console.log(JSON.stringify({rows:catalog.backgrounds.length,choices:choices.size,counts,missing},null,2));
