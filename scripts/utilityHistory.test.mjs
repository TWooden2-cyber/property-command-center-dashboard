import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const exports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync("lib/utilityModel.ts","utf8"), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText,{exports});
const {providers,columns,parseUtilities,summarize}=exports;
const now=new Date("2026-03-01T03:30:00Z");
const row=(provider,m=1,cost=10)=>[2026,m,provider,"Example",cost,1,4,"kWh","Test","Fixture",now.toISOString(),"Verified"];
const base=providers.map(p=>row(p));
const extra=row(providers[0],2,0);
const sample=(...rows)=>parseUtilities([columns,...rows],[],now);
const report=(...rows)=>summarize(sample(...rows),"Example",2026);
const full=report(...base,extra,[2025,...extra.slice(1)], [...extra.slice(0,3),"External",...extra.slice(4)]);
assert.equal(full.timeline.length,2);
assert.equal(full.count,6);
assert.equal(full.known,50);
assert.equal(full.fees,6);
assert.equal(full.average,50);
assert.equal(full.timeline[1].cost,0);
assert.equal(report(...base,base[0]).average,null);
assert.equal(report(...base,base[0]).known,40);
assert.equal(report(...base.slice(1)).timeline[1].cost,null);
assert.equal(report().known,null);
for (const [idx,value] of [[0,"2026"],[1,3],[2,"unknown"],[3,""],[4,-1],[4,1.234],[4,"unavailable"],[6,Infinity],[7,""],[9,""],[10,"invalid"],[11,"Partial"]]) {
  const bill=[...extra]; bill[idx]=value;
  assert.equal(sample(bill).bills.length,0);
}
const partial=[...extra]; partial[4]="";partial[11]="Partial";
assert.equal(report(partial).known,null);
assert.equal(report(partial).timeline[1].records[0].usage,4);
assert.equal(parseUtilities([["bad"],extra],[],now).bills.length,0);
console.log("Passed utility coverage, matching, period, duplicate, malformed and missing data checks.");
