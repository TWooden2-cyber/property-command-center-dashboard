import "server-only";
import { unstable_noStore as noStore } from "next/cache";
import { requireOwnerSession } from "@/lib/auth";
import { LuxuryShell } from "@/components/LuxuryShell";
import { readOwnerHistory } from "@/lib/googleSheets";
import { courtneyHistory, measures } from "@/lib/courtneyHistory";
import s from "@/app/utilities/utility.module.css";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata = { robots: {index:false,follow:false} };

const usd=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
const money=(n?:number|null)=>n==null?"—":usd.format(n);

export default async function ReportsPage() {
  await requireOwnerSession();
  noStore();
  const report=courtneyHistory(await readOwnerHistory("courtney").catch(()=>[]));
  return (
    <LuxuryShell title="Courtney History" subtitle="Arti owner statements and bank matching">
      {!report ? <p role="status">Courtney history is unavailable. Check the private statement source before using these figures.</p> :
      <div className={s.page}>
        {report.errors && <div className={s.warning}>Some records were excluded because they are invalid or conflicting.</div>}
        {report.stale && <div className={s.warning}>This is the last published period. The current month is unavailable.</div>}
        <header><span className={s.eyebrow}>{report.property} · prior 12 months</span>
          <h2>{report.completed[0].label} through {report.completed[11].label}</h2>
          <p>Opening balance plus cash in, less cash out and separate owner distributions, gives the closing balance. Cash totals include recorded figures from partial months. Review the exceptions before using totals. Bank matches confirm receipts and do not add income. A dash means no verified figure is available.</p>
        </header>
        <div className={s.grid}>{report.totals.map(t=><section key={t.label}><span>{t.label}</span><strong>{money(t.amount)}</strong>
          <small>{t.count} of 12 months with figures</small></section>)}</div>
        {[[report.latest],report.completed].map((group,g)=><section key={g}>
          <h3>{g===0 ? report.latest.label+" to date · excluded from totals" : "Monthly statements"}</h3>
          <div className={s.scroll} tabIndex={0} role="region" aria-label={g===0?"Latest month":"Previous months"}>
            <table><thead><tr><th>Month</th><th>Status</th>{measures.map(m=><th key={m}>{m}</th>)}</tr></thead>
            <tbody>{group.map(({label,record})=><tr key={label}><th>{label}</th><td>{record?.status||"Missing"}</td>
              {measures.map((m,i)=><td key={m}>{money(record?.amounts[i])}</td>)}</tr>)}</tbody></table>
          </div>
          <details open={g===0}><summary>Sources and exceptions</summary>
            {group.map(({label,record})=><p key={label}><b>{label}</b> · {record?.period} {record?.source||"No statement available."} {record?.checked && " · Checked "+record.checked.slice(0,10)}</p>)}
          </details>
        </section>)}
      </div>}
    </LuxuryShell>
  );
}
