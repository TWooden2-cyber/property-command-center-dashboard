import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import assert from "node:assert/strict";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const {outputText} = ts.transpileModule(readFileSync("lib/agentActivity.ts","utf8"), { compilerOptions: {module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}});
const snapshot = require("../lib/agentActivitySnapshot.json");
const fixture = [Object.keys(snapshot[0]), ...snapshot.map(x=>Object.values(x))];
const exports = {};
const injected = {
  "server-only":{}, "next/cache":{}, "googleapis":{}, "@/lib/auth":{}, "@/lib/googleSheets":{},
  "./agentActivitySnapshot.json":snapshot
};
vm.runInNewContext(outputText,{exports,require:k=>{assert(Object.hasOwn(injected,k));return injected[k]}});
const now = Date.now();
const parse = rows=>exports.parseAgentActivity(rows, now);
assert.equal(parse(fixture).length,14);
assert.equal(parse([fixture[0],...fixture.slice(1).reverse()])[0].id,"001");
for (const [row,column,val] of [[0,0,"wrong"],[1,0,"002"],[1,1,"different"],[2,2,"Running"],[3,3,"=FORMULA()"],[4,4,"2999-01-01T00:00:00.000Z"],[5,5,"unexpected"],[6,6,"unapproved-ref"],[7,7,"private notes"]]) {
  const bad=structuredClone(fixture);
  bad[row][column]=val;
  assert.throws(()=>parse(bad));
}
assert.throws(()=>parse(fixture.slice(0,-1)));
console.log("14 registered roles and 10 rejection cases passed.");
if (process.argv.includes("--live")) {
  require("@next/env").loadEnvConfig(process.cwd());
  const {google}=require("googleapis");
  const env=process.env;
  const auth=new google.auth.JWT({email:(env.GOOGLE_SHEETS_CLIENT_EMAIL||env.GOOGLE_SERVICE_ACCOUNT_EMAIL).trim(),key:(env.GOOGLE_SHEETS_PRIVATE_KEY||env.GOOGLE_PRIVATE_KEY).replace(/\\n/g,"\n").trim(),scopes:["https://www.googleapis.com/auth/spreadsheets.readonly"]});
  try {
    const {data}=await google.sheets({version:"v4",auth}).spreadsheets.values.get({spreadsheetId:env.GOOGLE_SHEETS_SPREADSHEET_ID||env.GOOGLE_SHEET_ID,range:"'PMOS Agent Activity'!A1:H16",valueRenderOption:"FORMULA"},{timeout:9000,retry:false});
    const live=parse(data.values);
    assert.equal(live.length,14);
    console.log("Live read passed. Roles:",live.length,"Newest timestamp:",live.map(x=>x.updatedAt).sort().at(-1));
  }catch{throw new Error("Could not verify activity projection. No credentials or raw cell values logged.");}
}
