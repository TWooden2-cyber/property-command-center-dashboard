import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function tsModule(file,deps={}) {
  const exports={};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
  }).outputText,{exports,require:name=>deps[name]||{}});
  return exports;
}
const math=tsModule("lib/cashMath.ts");
const brief=tsModule("lib/dailyBrief.ts");
const header="edition asOf section property unit status subject detail nextAction owner due evidence key monthlyUSD coverage".split(" ");
const now=new Date("2026-01-02T16:00:00Z");
const item=(section,property,key,value)=>["2026-01-01 09:00","2026-01-01T14:00:00Z",section,property,"","Test",key,"","","005","","Fixture",key,value,"Test"];
const rows=[header];
for (const p of [...math.addresses,math.portfolio]){
  const factor=p===math.portfolio?2:1;
  for (const plan of math.plans) for(const [key,amount] of Object.entries({grossRent:200,rent:175.25,otherIncome:10,mortgage:120,expenses:35,utilities:40,net:-9.75})) rows.push(item(plan,p,key,amount*factor));
  rows.push(item("Utilities",p,"utilities",40*factor));
  if(factor===1) rows.push(item("Utilities",p,"combined",40));
}
let reads=0,access=false;
const {parseCashFeed,getCashFeed}=tsModule("lib/cashFeed.ts",{
  "@/lib/auth":{requireOwnerSession:async()=>{if(!access) throw Error("private")}},
  "next/cache":{unstable_noStore:()=>{}},
  "@/lib/googleSheets":{readOwnerHistory:async name=>{reads++;assert.equal(name,"cash");return rows;}},
  "@/lib/dailyBrief":brief,"@/lib/cashMath":math
});
await assert.rejects(getCashFeed(),/private/);
assert.equal(reads,0);
access=true;
assert.ok(await getCashFeed());
const feed=parseCashFeed(rows,now);
const base=feed.scenarios[0].byProperty[0];
assert.equal(math.adjust(base,{}).net,-975);
assert.equal(math.adjust(base,{rate:"100",mortgage:"110.00",utilities:"35",extra:"3.50"}).net,2650);
assert.equal(math.adjust(base,{rate:"0"}).rent,0);
assert.equal(math.adjust(base,{rate:"33.33"}).rent,6666);
for(const change of [{rate:"101"},{extra:"-1"},{utilities:"."},{mortgage:"1.234"}])assert.equal(math.adjust(base,change),null);
assert.equal(feed.scenarios[0].byProperty[2].net,-1950);
assert.equal(parseCashFeed([...rows,rows[1]],now),null);
assert.equal(parseCashFeed(rows.slice(0,-1),now),null);
for(const [i,idx,amount] of [[1,13,200.003],[2,13,100],[3,13,""],[4,3,"other"],[5,13,-1],[16,13,50]]){
  const copy=structuredClone(rows);copy[i][idx]=amount;
  assert.equal(parseCashFeed(copy,now),null);
}
console.log("Passed session, verified basis, precision, missing input, duplicate, totals, utilities and scenario checks.");
assert.equal(math.afterPayoff(base,1000).net,25);
assert.equal(math.afterPayoff(base,1000).operating,6500);
assert.equal(base.net,-975);
for (const amount of [null,0,0.5,-100,3501]) assert.equal(math.afterPayoff(base,amount),null);
const payload=item("Assumptions",math.addresses[1],"",10);
payload[6]="Courtney HVAC installment adjustment";
assert.equal(parseCashFeed([...rows,payload],now).scenarios[0].byProperty[1].net,-975);
assert.equal(parseCashFeed([...rows,payload,payload],now),null);
console.log("Passed AC adjustment, unchanged source costs and duplicate controls.");
