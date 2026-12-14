import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
function load(name, modules = {}) {
  const { outputText } = ts.transpileModule(readFileSync("app/daily-brief/" + name, "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports, URL, require(k) {
      if (Object.hasOwn(modules, k)) return modules[k];
      assert.ok(["react", "react/jsx-runtime", "lucide-react"].includes(k));
      return require(k);
    }
  });
  return exports;
}

const model = load("model.ts");
const { BriefReader } = load("BriefReader.tsx", {
  "./model": model,
  "./brief.module.css": {},
  "next/link": ({children}) => React.createElement("a", null, children),
  "next/navigation": {useRouter: () => ({refresh() {}})}
});
const checkedAt = "2026-12-13T17:31:00Z";
const prior = {
  edition: "2026-12-12 18:30", publishedAt: "2026-12-12T23:30:00Z", slot: "18:30",
  sections: ["Finance", "Decisions", "Utilities", "Calendar"].map(title => ({
    title, items: [{ subject: title + " summary", detail: "<script>noHtml()</script>", status: "Waiting", section: title,
      unit: "1", property: "Example", due: "", owner: "", nextAction: "Verify", evidence: "Sheet", asOf: "2026-12-12T23:30:00Z" }]
  }))
};
const feed = { checkedAt, state: "ready", editions: [prior], latest: prior };
const render = props => renderToStaticMarkup(React.createElement(BriefReader, {feed, ...props}));
for (const [now, due] of [
  ["2026-01-01T05:00:00Z", "2025-12-31 18:30"],
  ["2026-03-08T10:29:00Z", "2026-03-07 18:30"],
  ["2026-03-08T10:30:00Z", "2026-03-08 06:30"],
  ["2026-11-01T17:30:00Z", "2026-11-01 12:30"],
  ["2026-12-13T23:30:00Z", "2026-12-13 18:30"]
]) assert.equal(model.editionModel({...feed, checkedAt: now}).due, due);
const report = render({});
assert.match(report, /2026-12-13 12:30 ET edition is missing/);
assert.ok(report.indexOf("Calendar summary") < report.indexOf("Utilities summary"));
assert.ok(report.indexOf("Utilities summary") < report.indexOf("Finance summary"));
assert.match(report, /Unit 1/);
assert.doesNotMatch(report, /<script>/);
assert.match(report, /&lt;script&gt;/);
const saved = render({feed:{...feed,source:"snapshot",issue:"Source offline."}});
for (const word of ["Saved edition only.", "Source offline.", "This saved copy predates", "Saved copy · 2026-12-12", "Unknown"]) assert.ok(saved.includes(word),word);
assert.doesNotMatch(saved,/edition is missing/);
const home = render({compact:true});
for (const text of ["Full brief", "6:30 AM", "12:30 PM", "6:30 PM", "Upcoming", "Missing"]) assert.ok(home.includes(text));
for (const state of ["empty", "unavailable"]) {
  const fallback = render({feed: {state, checkedAt, latest: null, editions: []}});
  assert.ok(fallback.includes(state === "empty" ? "No published" : "source unavailable"));
  assert.doesNotMatch(fallback, /Example|Unit 1/);
}
const adHoc = {...prior, edition: "2026-12-13 12:31", slot: "12:31"};
const latest = {...feed, latest: adHoc, editions: [adHoc, prior]};
assert.equal(model.editionModel(latest).stale, false);
assert.match(render({feed:latest, requested: prior.edition}), /Viewing an earlier edition/);
assert.match(render({feed:latest, requested:"invalid"}), /This edition is unavailable/);

assert.doesNotMatch(report, /Decisions summary/);
assert.match(report, /No decisions ready/);
const owner = {...prior.sections[0].items[0], status:"Ready for owner", section:"Owner Approval", subject:"Issue communication", owner:"003 Owner Approval",
  due:"No external deadline", detail:"Inspect the two pages | Cost $0 | Consequence delivery after approval",
  nextAction:"Approve, hold or reject this communication", evidence:"https://drive.google.com/file/d/placeholder/view"};
const active = {...owner, status:"Blocked", section:"Pending Agent Work", subject:"Payment check", owner:"005 Finance",
  detail:"Waiting for receipt", nextAction:"Check the statement", evidence:"Office"};
const local = {...owner, subject:"Local evidence", evidence:"outputs/private.pdf"};
const verified = {...active, section:"Completed Today",subject:"Verified closeout",nextAction:"",status:"Completed",due:"2026-12-13",asOf:"2026-12-13T17:30:00Z"};
const bi = {...active,section:"Business Intelligence",subject:"Portfolio outlook",nextAction:"Review summary",status:"Review"};
const rows = [owner, active, bi, verified, {...active, subject:" payment  CHECK "}, local, {...owner,subject:"Closed record",status:"Completed"}];
const edition = {...adHoc, sections:[...new Set(rows.map(r=>r.section))].map(title=>({title,items:rows.filter(r=>r.section===title)}))};
const queueFeed = {...feed,latest:edition,editions:[edition]};
for (const compact of [false,true]) {
  const html = render({feed:queueFeed,compact});
  assert.equal((html.match(/<details open/g) ?? []).length,0);
  for (const term of ["Owner Approval","Agent Work","Completed Today","Verified closeout","Business Intelligence","Portfolio outlook", "Review private evidence", "$0","No external deadline","Approve, hold or reject",
    "Pending Agent Work","005 Finance","Waiting for receipt","Check the statement","Private Office copy","private.pdf"]) assert.ok(html.includes(term),term);
  assert.doesNotMatch(html,/Closed record|outputs\/|file:\/\//);
  assert.equal(html.split("Check the statement").length,2);
}
assert.equal(model.workQueues(rows,"2026-12-13").finished.length,1);
assert.equal(model.workQueues([{...verified,evidence:""}],"2026-12-13").finished.length,0);
assert.equal(model.workQueues([{...verified,due:"2026-12-12"}],"2026-12-13").finished.length,0);
assert.equal(model.workQueues([verified],"2026-12-14").finished.length,0);
assert.equal(model.workQueues(rows).pending,2);
assert.equal(model.workQueues(rows).approvals.length,1);
for (const bad of [{due:""},{detail:""},{owner:""},{detail:"Inspect draft | Cost TBD | Consequence delivery"},
  {nextAction:"Review"},{evidence:"javascript:alert(1)"},{evidence:"https://drive.google.com.example.com/file/d/id/view"},
  {status:"Review"},{status:"Approved"},{section:"Approvals"}]) {
  assert.equal(model.workQueues([{...owner,...bad}]).approvals.length,0);
}
assert.equal(model.workQueues([active,{...active,status:"Closed",asOf:checkedAt}]).pending,0);
assert.equal(model.workQueues([active,{...active,unit:"2"}]).pending,2);
assert.equal(model.workQueues([{...active,status:"Review",section:"Finance"}]).pending,0);
// Exercise the actual rendered guided slides with each selected state.
const sections = [
  ...edition.sections, ...prior.sections.filter(s => s.title !== "Decisions"),
  {title:"Staff",items:[{...active,section:"Staff",subject:"001 Command Center"}]}
];
const full = {...edition,sections};
const fullFeed = {...feed,latest:full,editions:[full]};
const order = ["Staff roll call","Calendar","Utilities","Finance","Agent Work","Business Intelligence","Owner Approval"];
for (const compact of [true,false]) {
  const markup = render({feed:fullFeed,compact});
  const summaries = [...markup.matchAll(/<summary>(.*?)<\/summary>/g)].map(m=>m[1].replace(/<[^>]*>/g,""));
  const sequence = compact ? order.slice(-3) : order;
  const indices = sequence.map(label=>summaries.findIndex(line=>line.startsWith(label)));
  assert.ok(indices.every((index,i)=>index>=0 && (!i || index > indices[i-1])));
}
for (const [page,label] of order.entries()) {
  const {BriefReader: Slide} = load("BriefReader.tsx", {
    "./model":model, "./brief.module.css":{}, "next/link":()=>null,
    "next/navigation":{useRouter:()=>({})},
    react:{...React,useState:value=>[value===null?page:value,()=>{}]}
  });
  const html = renderToStaticMarkup(React.createElement(Slide,{feed:fullFeed}));
  assert.ok(html.includes((page+1)+" of "+order.length+" · "+label));
  assert.equal(html.includes("Portfolio outlook"), label==="Business Intelligence");
  assert.equal(html.includes("Issue communication"), label==="Owner Approval");
  assert.equal(html.includes("Verified closeout"), label==="Agent Work");
  assert.equal(html.includes("Finish"), label==="Owner Approval");
  if (page > 0 && page <= 3) assert.ok(html.includes(label+" summary"));
}
const staff = Array.from({length:14}, (_, i) => ({section:"Staff", subject:String(i+1).padStart(3,"0")+" Role"}));
assert.deepEqual(Array.from(model.staffRoster([...staff, staff[1]]), s => s.row), staff);
assert.equal(model.staffRoster(staff.slice(1))[0].row, undefined);
for (const file of ["app/page.tsx","app/daily-brief/page.tsx"]) {
  const route = readFileSync(file, "utf8");
  assert.ok(route.includes("await requireOwnerSession()") && route.indexOf("await requireOwnerSession()") < route.indexOf("<DailyBriefPanel"));
  assert.ok(route.includes("force-dynamic"));
}
console.log("Brief UI passed: owner gate, DST and date boundaries, schedule, stale/empty/error, history, order, escaping, three dropdowns, completed dates and deduplication.");
