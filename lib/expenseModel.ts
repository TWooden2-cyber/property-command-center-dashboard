import { addresses, plans, type Baseline } from "@/lib/cashMath";

export const categories=["Operations","Tax","Utilities","AC","Mortgage","Reference"] as const;
type Category=typeof categories[number];
export type ExpenseLine={
  property:string;scenario:string;category:Category;key:string;subject:string;
  cents:number|null;coverage:string;source:string;detail:string;included:boolean;
};
export type Edits=Record<string,string>;
export type ExpenseFeed={edition:string;lines:ExpenseLine[]};
export const subitems=["lawn","cleaning","repairs"];
const required:Record<string,string>[]=[
  {Operations:"management maintenance",Tax:"localTax",Utilities:"water sewer electric waste gas",Mortgage:"mortgage"},
  {Operations:"management leasing ownerBenefit repairs cleaning general ordinaryHvac lawn plumbing rekey electrical",AC:"ac",Mortgage:"principal interest escrow",Utilities:"utilities"}
];
const omissions=["insurance","countyTax",...subitems];

export function validateLines(lines:ExpenseLine[]){
  for(const [i,property] of addresses.entries()) for(const plan of plans){
    const group=lines.filter(row=>row.property===property && row.scenario===plan);
    if(new Set(group.map(r=>r.key)).size!==group.length) return false;
    const expected=Object.entries(required[i]).flatMap(([category,text])=>
      text.split(" ").map(key=>category+":"+key));
    const actual=group.filter(r=>r.included).map(r=>r.category+":"+r.key);
    if(!expected.every(k=>actual.includes(k)) ||
      actual.some(k=>!expected.includes(k) && !(i===1 && k==="Operations:rounding"))) return false;
    if(group.some(r=>!r.included && r.category!=="Reference" &&
      (i!==0 || !omissions.includes(r.key) || r.cents!==null))) return false;
  }
  return true;
}

export function calculate(basis:Baseline,lines:ExpenseLine[],edits:Edits){
  const totals={Operations:0,Tax:0,Utilities:0,AC:0,Mortgage:0};
  let allocated=0, envelope=0;
  for(const row of lines){
    if(row.category==="Reference") continue;
    const value=Object.hasOwn(edits,row.key)?edits[row.key].trim():"";
    if(value && !/^\d{1,8}(?:\.\d{1,2})?$/.test(value)) return null;
    const amount=value?Math.round(Number(value)*100):row.included?row.cents:0;
    if(amount===null || !Number.isSafeInteger(amount) || amount<0) return null;
    // Reifert's allowance is a floor. Individual work replaces that amount first.
    if(row.key==="maintenance"){envelope=amount;continue;}
    if(!row.included && subitems.includes(row.key)) allocated+=amount;
    totals[row.category]+=amount;
  }
  const remaining=Math.max(0,envelope-allocated);
  totals.Operations+=remaining;
  const amount=(name:string,baseline:number)=>{
    const raw=edits[name]?.trim();
    if(!raw)return baseline;
    return /^\d{1,8}(?:\.\d{1,2})?$/.test(raw)?Math.round(Number(raw)*100):NaN;
  };
  const rate=amount("rate",0);
  if(rate>10000 || !Number.isFinite(rate))return null;
  const rent=edits.rate?.trim()?Math.round(basis.grossRent*rate/10000):amount("rent",basis.rent);
  const income=rent+amount("otherIncome",basis.otherIncome);
  const extra=amount("extra",0);
  const delta={Utilities:amount("utilityTotal",totals.Utilities)-totals.Utilities,
    Mortgage:amount("debtTotal",totals.Mortgage)-totals.Mortgage};
  totals.Utilities+=delta.Utilities;
  totals.Mortgage+=delta.Mortgage;
  totals.Operations+=extra;
  const costs=Object.values(totals).reduce((sum,n)=>sum+n,0);
  if(!Number.isSafeInteger(income)||!Number.isSafeInteger(costs))return null;
  return {totals,allocated,remaining,costs,rent,income,extra,delta,net:income-costs};
}
