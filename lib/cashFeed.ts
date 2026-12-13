import "server-only";
import { unstable_noStore as noStore } from "next/cache";
import { requireOwnerSession } from "@/lib/auth";
import { readOwnerHistory } from "@/lib/googleSheets";
import { parseDailyBrief, type BriefItem } from "@/lib/dailyBrief";
import { addresses, portfolio, plans, measures, validBaseline, type Baseline } from "@/lib/cashMath";

const sections=["Actual",...plans,"Utilities","Assumptions","Sensitivity"];
const keys=["",...measures,"water","sewer","electric","gas","waste","combined"];
const columns="edition asOf section property unit status subject detail nextAction owner due evidence key monthlyUSD coverage".split(" ");
type Line = BriefItem & {key:string; cents:number|null; coverage:string};

export function parseCashFeed(raw:unknown[][],now:Date) {
  if(!columns.every((name,i)=>raw[0]?.[i]===name)) return null;
  const latest=parseDailyBrief(raw,now).latest;
  if(!latest) return null;
  const rows:Line[]=[];
  const seen = new Set<string>();
  for(const row of raw.slice(1)){
    if(row[0]!==latest.edition) continue;
    const [,asOf,section,property,unit,status,subject,detail,nextAction,owner,due,evidence,key,,coverage]=columns.map((_,i)=>String(row[i]??"").trim());
    const usd=row[13];
    const cents=usd==null || usd==="" ? null : typeof usd==="number" ? Math.round(usd*100) : NaN;
    const unique=JSON.stringify([section,property,key||subject]);
    if(!sections.includes(section) || ![...addresses,portfolio].includes(property) || !keys.includes(key) ||
      !owner || !evidence || seen.has(unique) ||
      (cents!==null && (!Number.isSafeInteger(cents) || Math.abs(cents)>1e11 || Math.abs(Number(usd)*100-cents)>0.0001))) return null;
    seen.add(unique);
    rows.push({asOf,section,property,unit,status,subject,detail,nextAction,owner,due,evidence,key,coverage,cents});
  }
  const scenarios=plans.map(plan=>{
    const byProperty=[...addresses,portfolio].map(property=>{
      const entries=rows.filter(r=>r.section===plan&&r.property===property);
      return Object.fromEntries(measures.map(k=>[k,entries.find(r=>r.key===k)?.cents])) as Baseline;
    });
    const [a,b,combined]=byProperty;
    if(!byProperty.every(validBaseline) || !measures.every(k=>a[k]+b[k]===combined[k])) return null;
    return {plan,byProperty};
  });
  const [occupied,stabilized]=scenarios;
  if(!occupied || !stabilized) return null;
  for (const [index,property] of [...addresses,portfolio].entries()) {
    const lines=rows.filter(row=>row.property===property && row.section==="Utilities");
    const total=lines.find(row=>row.key==="utilities")?.cents;
    if(total!==occupied.byProperty[index].utilities) return null;
    if(property!==portfolio) {
      const charges=lines.filter(row=>row.key && row.key!=="utilities" && row.cents!==null);
      if(!charges.length || charges.reduce((n,x)=>n+(x.cents??0),0)!==total) return null;
    }
  }
  return {rows,edition:latest.edition,scenarios:[occupied,stabilized]};
}

export async function getCashFeed() {
  await requireOwnerSession();
  noStore();
  return parseCashFeed(await readOwnerHistory("cash").catch(()=>[]), new Date());
}
