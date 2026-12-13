import "server-only";
import { unstable_noStore as noStore } from "next/cache";
import { requireOwnerSession } from "@/lib/auth";
import { readOwnerHistory } from "@/lib/googleSheets";
import { addresses, plans } from "@/lib/cashMath";
import { categories, validateLines, type ExpenseLine, type ExpenseFeed } from "@/lib/expenseModel";

const header="edition asOf property scenario category subject monthlyUSD coverage source detail included key".split(" ");
export function parseExpenses(rows:unknown[][],now:Date):ExpenseFeed|null {
  if(!header.every((key,i)=>key===rows[0]?.[i])) return null;
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now).map(p=>[p.type,p.value]));
  const cutoff=parts.year+"-"+parts.month+"-"+parts.day+" "+parts.hour+":"+parts.minute;
  const body=rows.slice(1).filter(row=>row.some(v=>v!=null && v!==""));
  const dates=body.map(r=>String(r[0]));
  if(!dates.every(date=>/^\d{4}-\d\d-\d\d ([01]\d|2[0-3]):[0-5]\d$/.test(date))) return null;
  const edition=dates.filter(v=>v<=cutoff).sort().at(-1);
  if(!edition)return null;
  const lines:ExpenseLine[]=[];
  for(const row of body.filter(r=>r[0]===edition)){
    const [,stamp,property,scenario,category,subject,,coverage,source,detail,,key]=header.map((_,i)=>String(row[i]??"").trim());
    const included=row[10], value=row[6];
    const cents=value==null || value==="" ? null : typeof value==="number"? Math.round(value*100):NaN;
    const cat=categories.find(c=>c===category);
    if(!addresses.includes(property)||!plans.some(p=>p===scenario)||!cat||!subject||!source||
      !/^[a-z][A-Za-z0-9]{0,40}$/.test(key)||typeof included!=="boolean"||
      !/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(stamp)||!Number.isFinite(Date.parse(stamp))||Date.parse(stamp)>now.getTime()||
      (included && (cat==="Reference" || cents===null))||
      (cents!==null && (!Number.isSafeInteger(cents)||cents<0||cents>1e10||Math.abs(Number(value)*100-cents)>0.0001))) return null;
    lines.push({property,scenario,category:cat,subject,key,cents,coverage,source,detail,included});
  }
  return validateLines(lines)?{edition,lines}:null;
}

export async function getExpenseDetail(){
  await requireOwnerSession();
  noStore();
  return parseExpenses(await readOwnerHistory("expenseDetail").catch(()=>[]),new Date());
}
