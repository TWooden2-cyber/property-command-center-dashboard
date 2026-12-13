import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = fs.readFileSync("lib/dailyBrief.ts", "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
});
const headers = "edition asOf section property unit status subject detail nextAction owner due evidence".split(" ");
const row = ["2026-12-13 09:17", "2026-12-13T14:17:00Z", "Finance", "Test", "1", "Review", "Example"];
const noon = ["2026-12-13 12:30", "2026-12-13T12:30:00-05:00", "Calendar", "", "", "Complete", "Example"];
const now = new Date("2026-12-13T17:30:00Z");
let loggedIn = false, reads = 0;
let data = [headers, row];
const exports = {};
const deps = {
  "server-only": {},
  "next/cache": { unstable_noStore() {} },
  "@/lib/auth": { requireOwnerSession: async () => { if (!loggedIn) throw Error("Redirect"); } },
  "@/lib/googleSheets": { readDailyBriefRows: async () => {
    reads++;
    if (!data) throw Error("sensitive backend details");
    return data;
  }}
};
const env = {};
vm.runInNewContext(outputText, { exports, process: { env }, require: name => deps[name] });
const { parseDailyBrief, getDailyBrief, getUnitFinanceUpdates } = exports;
await assert.rejects(getDailyBrief, /Redirect/);
assert.equal(reads, 0);
loggedIn = true;
assert.equal(parseDailyBrief([headers], now).state, "empty");
assert.equal(parseDailyBrief([headers.slice(1), row], now).state, "unavailable");
assert.equal(parseDailyBrief([headers, row, ["2026-12-13 11:00"]], now).state, "unavailable");
assert.equal(parseDailyBrief([headers, row, ["2026-12-13 09:17", "2026-12-13T07:00:00", ...row.slice(2)]], now).state, "unavailable");
assert.equal(parseDailyBrief([headers, row, noon], new Date(+now - 1)).latest.slot, "09:17");
const feed = parseDailyBrief([headers, row, noon, [], row, [...row.slice(0, 4), "2", ...row.slice(5)]], now);
assert.equal(feed.editions.length, 2);
assert.equal(feed.latest.slot, "12:30");
assert.equal(feed.editions[1].sections[0].items.length, 2);
const summer = ["2026-07-01 06:30", "2026-07-01T10:30:00Z", ...row.slice(2)];
assert.equal(parseDailyBrief([headers, summer], new Date("2026-07-01T10:30:00Z")).latest.slot, "06:30");
assert.equal(parseDailyBrief([headers, summer], new Date("2026-07-01T10:29:59Z")).latest, null);
data = [headers, ["2000-01-01 09:17","2000-01-01T14:17:00Z",...row.slice(2)]];
assert.equal((await getUnitFinanceUpdates()).items.length, 1);
data.push(["2000-01-01 12:30","2000-01-01T17:30:00Z",...noon.slice(2)]);
assert.equal((await getUnitFinanceUpdates()).items.length, 0);
data = null;
const failed = await getDailyBrief();
assert.equal(failed.state, "unavailable");
assert.equal(failed.latest, null);
assert(!JSON.stringify(failed).includes("sensitive"));
console.log("Daily brief session, fresh reads, editions, Eastern cutoffs, deduplication and Finance tests passed.");

const periods = {};
const model = fs.readFileSync("lib/rentPeriods.ts", "utf8");
vm.runInNewContext(ts.transpileModule(model, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
}).outputText, { exports: periods });
const sample = (month, rentDue) => ({ month, rentDue, amountPaid: 1, balance: 0 });
const summaries = periods.summarizeRentPeriods([
  sample("July 2026", 1.11), sample("2026-07", 2.01), sample("May 2026", 4), sample("July", 8), sample("2026-12", NaN)
]);
assert.equal(summaries.length, 3);
assert.equal(summaries[0].label, "December 2026");
assert.equal(summaries[0].due, null);
assert.equal(summaries[1].label, "July 2026");
assert.equal(summaries[1].due, 3.12);
assert.equal(summaries[2].due, 4);
assert.equal(periods.rentPeriod("2026-13"), null);
console.log("Rent KPI month isolation and missing-data tests passed.");
const saved = Array.from({ length: 45 }, (_, i) => [
  "2000-01-01 09:17", "2000-01-01T14:17:00Z", i < 14 ? "Staff" : "Finance",
  "", "", "Review", String(i + 1).padStart(3, "0") + " Test", "", "", "", "", ""
]);
env.PMOS_VERIFIED_BRIEF_SNAPSHOT = JSON.stringify(saved);
loggedIn = false;
await assert.rejects(getDailyBrief, /Redirect/);
loggedIn = true;
const fallback = await getDailyBrief();
assert.equal(fallback.source, "snapshot");
assert.equal(fallback.latest.slot, "09:17");
assert.equal((await getUnitFinanceUpdates()).source, "snapshot");
assert(!JSON.stringify(fallback).includes("sensitive"));
data = [headers, saved[0]];
assert.equal((await getDailyBrief()).source, "live");
data = null;
env.PMOS_VERIFIED_BRIEF_SNAPSHOT = JSON.stringify(saved.slice(1));
assert.equal((await getDailyBrief()).state, "unavailable");
env.PMOS_VERIFIED_BRIEF_SNAPSHOT = JSON.stringify([...saved.slice(1), saved[2]]);
assert.equal((await getDailyBrief()).state, "unavailable");
env.PMOS_VERIFIED_BRIEF_SNAPSHOT = "malformed";
assert.equal((await getDailyBrief()).state, "unavailable");
console.log("Protected snapshot, validation and live precedence passed.");
