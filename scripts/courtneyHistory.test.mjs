import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const exports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync("lib/courtneyHistory.ts","utf8"), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText,{exports});
const {courtneyHistory,fields}=exports;
const now=new Date("2026-12-13T12:00:00Z");
const records=Array.from({length:13},(_,i)=>[i?2026:2025,i||12,"3103 Courtney Lane",0,i===12?200:1,0,0,1,0,1,"","month","example",now.toISOString(),i===12?"Partial":"Verified"]);
const report=(...more)=>courtneyHistory([fields,...records,...more],now);
assert.equal(report().completed[0].label,"Dec 2025");
assert.equal(report().latest.label,"Dec 2026");
assert.equal(report().totals[0].amount,12);
assert.equal(report().totals[1].amount,0);
assert.equal(report().totals[3].amount,null);
assert.equal(report(records[1]).totals[0].amount,11);
assert.equal(report([2026,1,"other",0,2]).totals[0].amount,12);
assert.equal(courtneyHistory([fields],now),null);
assert.equal(courtneyHistory([fields,...records.slice(0,-1)],now).stale,true);
console.log("Passed statement isolation, matching, gaps, stale and cross-year checks.");
