import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
function load(file,deps={}) {
  const exports={};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
    {exports,require:name=>deps[name]||{}});
  return exports;
}
const math=load("lib/cashMath.ts");
const logic=load("lib/expenseModel.ts",{"@/lib/cashMath":math});
let allowed=false,reads=0;
const {getExpenseDetail,parseExpenses}=load("lib/expenseDetail.ts",{
  "@/lib/cashMath":math,"@/lib/expenseModel":logic,
  "next/cache":{unstable_noStore:()=>{}},
  "@/lib/auth":{requireOwnerSession:async()=>{if(!allowed)throw Error("private")}},
  "@/lib/googleSheets":{readOwnerHistory:async k=>{reads++;assert.equal(k,"expenseDetail");return fixture;}}
});
const h="edition asOf property scenario category subject monthlyUSD coverage source detail included key".split(" ");
const fixture=[h];
for(const scenario of math.plans){
  for(const [i,property] of math.addresses.entries()){
    const rows=i===0?["Operations management maintenance","Tax localTax","Mortgage mortgage","Utilities water sewer electric waste gas","Reference historicalDebt"]:
    ["Operations management leasing ownerBenefit repairs cleaning general ordinaryHvac lawn plumbing rekey electrical","AC ac","Mortgage principal interest escrow","Utilities utilities","Reference utilityHistory"];
    for(const fields of rows){
      const [category,...keys]=fields.split(" ");
      for(const key of keys)fixture.push(["2026-01-01 08:00","2026-01-01T13:00:00Z",property,scenario,category,key,10,"Test","Test","Test",category!=="Reference",key]);
    }
  }
}
await assert.rejects(getExpenseDetail(),/private/);
assert.equal(reads,0);allowed=true;
const result=await getExpenseDetail();
assert.ok(result);
const now=new Date("2026-03-01");
assert.equal(parseExpenses([...fixture,fixture[1]],now),null);
assert.equal(parseExpenses(fixture.slice(0,-2),now),null);
for(const [index,value] of [[2,"other"],[6,"10"],[6,0.001],[10,"TRUE"],[11,"invalid"]]){
  const data=structuredClone(fixture);data[1][index]=value;
  assert.equal(parseExpenses(data,now),null);
}
const lines=result.lines.filter(r=>r.scenario===math.plans[0]&&r.property===math.addresses[0]);
lines.push({category:"Operations",key:"lawn",included:false,cents:null});
const base={rent:25000,otherIncome:10000};
const calc=e=>logic.calculate(base,lines,e);
assert.equal(calc({}).costs,9000);
assert.equal(calc({lawn:"3.50"}).remaining,650);
assert.equal(calc({lawn:"3.50"}).costs,9000);
assert.equal(calc({lawn:"15"}).net,25500);
assert.equal(calc({lawn:"15",maintenance:"20"}).net,25000);
assert.equal(calc({maintenance:"0",historicalDebt:"100"}).net,27000);
assert.equal(calc({management:"-1"}),null);
const court=result.lines.filter(r=>r.scenario===math.plans[0]&&r.property===math.addresses[1]);
assert.equal(logic.calculate(base,court,{ac:"0",utilities:"0"}).net-logic.calculate(base,court,{}).net,2000);
console.log("Expense detail session, schema, costs, payment exclusion, allocation, AC and utility checks passed.");
const rate={...base,grossRent:30000};
assert.equal(logic.calculate(rate,lines,{rate:"50"}).rent,15000);
assert.equal(logic.calculate(rate,lines,{rate:"101"}),null);
assert.equal(logic.calculate(rate,lines,{debtTotal:"15",utilityTotal:"20",extra:"10"}).costs,7500);
assert.equal(logic.calculate(rate,lines,{rent:"123",otherIncome:"50"}).income,17300);
const panel=fs.readFileSync("components/ExpensePlanner.tsx","utf8");
assert.doesNotMatch(panel,/<details[^>]*\bopen\b/);
for(const anchor of ["monthly-projections","expense-planner","what-if","expenses-by-property"]) assert.ok(panel.includes('id="'+anchor+'"'));
const cashPanel=fs.readFileSync("components/CashPanel.tsx","utf8");
assert.doesNotMatch(cashPanel,/CourtneyPayoff|CashScenario|Recorded results|Sensitivity/);
console.log("Passed estimator totals, rent changes, compact disclosures and anchor checks.");
