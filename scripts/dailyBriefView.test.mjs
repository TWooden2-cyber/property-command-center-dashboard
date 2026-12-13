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
    exports, require(k) {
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
    title, items: [{ subject: title + " summary", detail: "<script>noHtml()</script>", status: "Review", section: title,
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
for (const [status, filter] of [["Blocked", "Overdue & carryover"], ["Review", "Decisions"], ["Completed", "Completed"]]) {
  assert.equal(model.matches({section:"Maintenance", status}, filter), true);
}
assert.equal(model.matches({section:"Approvals", status:"Completed"}, "Decisions"), false);
const staff = Array.from({length:14}, (_, i) => ({section:"Staff", subject:String(i+1).padStart(3,"0")+" Role"}));
assert.deepEqual(Array.from(model.staffRoster([...staff, staff[1]]), s => s.row), staff);
assert.equal(model.staffRoster(staff.slice(1))[0].row, undefined);
for (const file of ["app/page.tsx","app/daily-brief/page.tsx"]) {
  const route = readFileSync(file, "utf8");
  assert.ok(route.includes("await requireOwnerSession()") && route.indexOf("await requireOwnerSession()") < route.indexOf("<DailyBriefPanel"));
  assert.ok(route.includes("force-dynamic"));
}
console.log("Brief UI passed: owner gate, DST and date boundaries, schedule, stale/empty/error, history, order, escaping and filters.");
