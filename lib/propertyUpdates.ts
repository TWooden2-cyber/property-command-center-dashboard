import "server-only";
import { cache } from "react";
import { unstable_noStore as noStore } from "next/cache";
import { requireOwnerSession } from "@/lib/auth";
import { getDailyBrief, parseDailyBrief, type BriefItem, type DailyBrief } from "@/lib/dailyBrief";
import { readOwnerHistory } from "@/lib/googleSheets";

const departments = ["Finance","Legal","Maintenance","Operations","Expenses","Mortgage","Utilities","Intelligence"] as const;
export type Department = typeof departments[number];
const properties = ["228 Reifert St","3103 Courtney Lane","Portfolio"] as const;
function propertyOf(value:string) {
  if(value==="228 Reifert") return properties[0];
  if(value==="Courtney Lane") return properties[1];
  return value;
}

export function propertySections(department:Department, updates:DailyBrief, brief?:DailyBrief) {
  const items = updates.latest?.sections.flatMap(s=>s.items) ?? [];
  const valid = updates.state==="ready" && items.every(row=>
    properties.some(p=>p===row.property) && departments.some(d=>d===row.section) && row.evidence && row.owner);
  const history = brief?.latest?.sections.flatMap(s=>s.items) ?? [];
  const groups = properties.map(property=>{
    const current=valid ? items.filter(row=>row.section===department && row.property===property) : [];
    const existing=history.filter(row=>propertyOf(row.property)===property && (row.section===department || (department==="Mortgage" && row.section==="Finance" && row.subject==="Mortgage and allotments")));
    const key=(row:BriefItem)=>JSON.stringify([row.unit,row.subject]);
    const fresh=new Map<string,BriefItem>();
    for(const row of [...existing,...current]){
      const previous=fresh.get(key(row));
      if(!previous || Date.parse(previous.asOf)<=Date.parse(row.asOf)) fresh.set(key(row),row);
    }
    const reports=[...fresh.values()];
    return {property,rows:reports.filter(r=>current.includes(r)),briefRows:reports.filter(r=>!current.includes(r))};
  });
  return {groups,edition:valid ? updates.latest?.edition : null,briefEdition:brief?.latest?.edition,snapshot:brief?.source==="snapshot"};
}

const readUpdates = cache(async () => parseDailyBrief(await readOwnerHistory("updates").catch(()=>[]),new Date()));

export async function getPropertySections(department:Department) {
  await requireOwnerSession();
  noStore();
  const includeBrief=["Maintenance","Legal","Finance","Operations","Mortgage"].includes(department);
  const [updates,brief]=await Promise.all([
    readUpdates(),
    includeBrief ? getDailyBrief() : undefined
  ]);
  return propertySections(department,updates,brief);
}
