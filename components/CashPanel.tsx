import { PropertyUpdates } from "./PropertyUpdates";
import { ExpensePlanner } from "./ExpensePlanner";
import { getExpenseDetail } from "@/lib/expenseDetail";
import Link from "next/link";
import { getCashFeed } from "@/lib/cashFeed";
import { addresses, money, portfolio } from "@/lib/cashMath";
import s from "@/app/utilities/utility.module.css";
import ui from "./cash.module.css";

export async function CashPanel({utilities=false}:{utilities?:boolean}) {
  const [feed,detail]=await Promise.all([getCashFeed(),utilities?null:getExpenseDetail()]);
  if(!feed) return <p className="section-block" role="status">Monthly estimates unavailable. Finance should verify the source and reconcile both properties.</p>;
  const {scenarios,rows,edition}=feed;
  const properties=[...addresses,portfolio];
  const title="Estimated monthly utilities";
  function records(section:string) {
    const lines=rows.filter(row=>row.section===section);
    if(!lines.length) return <p>No verified figures in this edition.</p>;
    return <div className={s.scroll} tabIndex={0} role="region" aria-label={section+" evidence"}>
      <table><thead><tr><th>Property</th><th className={ui.data}>Measure</th><th>Monthly</th><th className={ui.data}>Coverage and basis</th><th className={ui.data}>Evidence</th></tr></thead>
        <tbody>{lines.map((r,i)=><tr key={i}>
          <th>{r.property}{r.unit && <small>{r.unit}</small>}</th>
          <td className={ui.data}><b>{r.subject}</b><small>{r.status}</small></td>
          <td>{money(r.cents)}</td>
          <td className={ui.data}>{r.coverage}<p>{r.detail}</p>{r.nextAction && <small>{r.nextAction}</small>}</td>
          <td className={ui.data}>{r.evidence}<small>{r.owner} · {r.asOf.slice(0,10)}</small></td>
        </tr>)}</tbody>
      </table>
    </div>;
  }
  if(utilities) return <div className={s.page+" "+ui.wrap} id="utility-estimates">
    <section>
      <div className={s.head}><div><span className={s.eyebrow}>Planning estimates · {edition} ET</span><h2>{title}</h2></div>
        <Link href="/expenses#monthly-cash">Monthly expense planner</Link>
      </div>
      <p>These monthly estimates use different coverage periods and proxies. Combined services count once. The verified bill history below reports only recorded statement costs.</p>
      <div className={s.grid}>{properties.map((property,i)=><div key={property}><span>{property}</span><strong>{money(scenarios[0].byProperty[i].utilities)}</strong></div>)}</div>
      <details open><summary>Providers and coverage</summary>{records("Utilities")}</details>
    </section>
  </div>;
  return <div className={s.page+" "+ui.wrap} id="monthly-cash">
    {detail ? <ExpensePlanner data={detail} scenarios={scenarios}><PropertyUpdates department="Expenses" /></ExpensePlanner> :
      <p role="status" className={s.warning}>Monthly cost details are unavailable. Finance should verify the expense breakdown.</p>}
  </div>;
}
