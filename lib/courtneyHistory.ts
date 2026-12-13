export const fields = "year month property openingUSD incomeUSD expensesUSD distributionsUSD closingUSD withheldUSD availableUSD bankMatchedUSD period source verifiedAt status".split(" ");
export const measures = ["Opening", "Cash in", "Cash out", "Distributions", "Closing", "Withheld", "Available", "Bank matched"];
type RecordRow = {amounts:(number|null)[]; status:string; period:string; source:string; checked:string};
export function courtneyHistory(rows:unknown[][],now=new Date()) {
  if(!fields.every((name,i)=>rows[0]?.[i]===name)) return null;
  const property = "3103 Courtney Lane";
  const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"numeric"}).formatToParts(now);
  const nowMonth = Number(parts.find(p=>p.type==="year")?.value)*12+Number(parts.find(p=>p.type==="month")?.value)-1;
  const byMonth = new Map<number,RecordRow|null>();
  let errors=false;
  for(const row of rows.slice(1)){
    if(!row.some(v=>v!=null&&v!=="")) continue;
    const [y,m,address]=row;
    const key=Number(y)*12+Number(m)-1;
    if(address!==property || !Number.isInteger(key) || key>nowMonth) {errors=true;continue;}
    if(byMonth.has(key)){byMonth.set(key,null);errors=true;continue;}
    const [period,source,checked,status]=row.slice(11,15).map(v=>typeof v==="string"&&v.length<=3000?v.trim():"");
    const amounts=row.slice(3,11).map(v=>v==null||v===""?null:typeof v==="number"?v:NaN);
    if(typeof y!=="number"||typeof m!=="number"||!Number.isInteger(y)||!Number.isInteger(m)||m<1||m>12||y<2000||
        amounts.some(v=>v!==null&&(!Number.isFinite(v)||Math.abs(v)>1e10||Math.abs(v*100-Math.round(v*100))>0.0001)) ||
        !["Verified","Partial","Missing"].includes(status) ||
        (status==="Missing" ? amounts.some(v=>v!==null) :
          (!source || !/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(checked) || !Number.isFinite(Date.parse(checked)) || Date.parse(checked)>now.getTime()+60000))){
      byMonth.set(key,null);errors=true;continue;
    }
    byMonth.set(key,{period,source,checked,status,amounts});
  }
  if(!byMonth.size) return null;
  // Anchor on the latest recorded reporting month, preserving the published window until refreshed.
  const end=Math.max(...byMonth.keys());
  const months=Array.from({length:13},(_,i)=>{
    const key=end-12+i;
    const label=new Date(Date.UTC(Math.floor(key/12),key%12,1)).toLocaleDateString("en-US",{timeZone:"UTC",month:"short",year:"numeric"});
    return {label,record:byMonth.get(key)};
  });
  const completed=months.slice(0,-1);
  const totals=[1,2,3,7].map(index=>{
    const values=completed.map(m=>m.record?.amounts[index]).filter((n):n is number=>typeof n==="number");
    return {label:measures[index],amount:values.length?values.reduce((s,v)=>s+Math.round(v*100),0)/100:null,count:values.length};
  });
  return {completed,latest:months[12],totals,errors,property,stale:end<nowMonth};
}
