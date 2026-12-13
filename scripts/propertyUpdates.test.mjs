import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

let access=false, reads=0;
const now="2026-01-01T10:00:00Z";
const row={property:"3103 Courtney Lane",unit:"A",subject:"Review",section:"Maintenance",owner:"004",evidence:"Reference",asOf:now};
const feed=(...items)=>({state:"ready",latest:{edition:"2026-01-01 05:00",sections:[{items}]}});
const deps={
  "server-only":{}, "react":{cache:f=>f},"next/cache":{unstable_noStore:()=>{}},
  "@/lib/auth":{requireOwnerSession:async()=>{if(!access)throw Error("private")}},
  "@/lib/googleSheets":{readOwnerHistory:async name=>{assert.equal(name,"updates");reads++;return []}},
  "@/lib/dailyBrief":{parseDailyBrief:()=>feed(row),getDailyBrief:async()=>feed()}
};
const exports={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync("lib/propertyUpdates.ts","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText,{exports,require:name=>deps[name]});
const {propertySections,getPropertySections}=exports;
await assert.rejects(getPropertySections("Maintenance"),/private/);
assert.equal(reads,0);
access=true;
assert.equal((await getPropertySections("Maintenance")).groups[1].rows.length,1);
const result=propertySections("Maintenance",feed(row,{...row,property:"228 Reifert St"}, {...row,unit:"D"},{...row,section:"Operations"}),feed({...row,property:"Courtney Lane"}));
assert.equal(result.groups[0].rows.length,1);
assert.equal(result.groups[1].rows.length,2);
assert.equal(result.groups[1].briefRows.length,0);
assert.equal(propertySections("Legal",feed(row)).groups[1].rows.length,0);
assert.equal(propertySections("Maintenance",feed({...row,property:"wrong"})).edition,null);
assert.equal(propertySections("Maintenance",feed({...row,evidence:""})).edition,null);
assert.equal(propertySections("Maintenance",{state:"unavailable"},feed({...row,property:"228 Reifert"})).groups[0].briefRows.length,1);
const redirect=fs.readFileSync("app/reports/page.tsx","utf8");
assert.ok(redirect.indexOf("await requireOwnerSession()")<redirect.indexOf('redirect("/rent-collection#courtney-cash")'));
assert.ok(!fs.readFileSync("components/LuxuryShell.tsx","utf8").includes('href: "/reports"'));
console.log("Passed private access, property grouping, cross-check, gaps, redirect and nav tests.");
