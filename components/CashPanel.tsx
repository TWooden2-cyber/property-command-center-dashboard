import { CourtneyPayoff } from "./CourtneyPayoff";
import Link from "next/link";
import { getCashFeed } from "@/lib/cashFeed";
import { addresses, headings, measures, money, portfolio } from "@/lib/cashMath";
import { CashScenario } from "./CashScenario";
import s from "@/app/utilities/utility.module.css";
import ui from "./cash.module.css";

export async function CashPanel({utilities=false}:{utilities?:boolean}) {
  const feed=await getCashFeed();
  if(!feed) return <p className="section-block" role="status">Monthly estimates unavailable. Finance should verify the source and reconcile both properties.</p>;
  const {scenarios,rows,edition}=feed;
  const properties=[...addresses,portfolio];
  const title=utilities?"Estimated monthly utilities":"Monthly cash flow";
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
        <Link href="/expenses#monthly-cash">Cash flow and what-if</Link>
      </div>
      <p>These monthly estimates use different coverage periods and proxies. Combined services count once. The verified bill history below reports only recorded statement costs.</p>
      <div className={s.grid}>{properties.map((property,i)=><div key={property}><span>{property}</span><strong>{money(scenarios[0].byProperty[i].utilities)}</strong></div>)}</div>
      <details open><summary>Providers and coverage</summary>{records("Utilities")}</details>
    </section>
  </div>;
  return <div className={s.page+" "+ui.wrap} id="monthly-cash">
    <header className={s.head}>
      <div><span className={s.eyebrow}>Finance · {edition} ET</span><h2>{title}</h2></div>
      <div className={s.filters}><a href="#courtney-payoff">Courtney AC payoff ↓</a>
        <Link href="/utilities#utility-estimates">Utility estimates and coverage</Link></div>
    </header>
    <div className={s.grid}>{properties.map((property,i)=><section key={property}>
      <h3>{property}</h3><p>Estimated take-home · occupied</p>
      <strong>{money(scenarios[0].byProperty[i].net)}</strong>
      <span>Stabilized · {money(scenarios[1].byProperty[i].net)}</span>
    </section>)}</div>
    <CourtneyPayoff feed={feed} />
    <section>
      <h3>Recorded results</h3>
      <p>Compare the periods and evidence before using these figures. Missing amounts are shown as a dash.</p>
      {records("Actual")}
    </section>
    <section>
      <h3>Monthly projections</h3>
      <p>Current occupancy incorporates collection risk. Stabilized assumes full collections and clearance for occupancy. Estimated take-home uses collected rent and other income less operating costs, utilities and debt service. Check the assumptions for costs still missing.</p>
      <div className={s.scroll} tabIndex={0} role="region" aria-label="Cash flow breakdown"><table>
        <thead><tr><th>Monthly amount</th>{properties.map(p=><th key={p}>{p}</th>)}</tr></thead>
        {scenarios.map(({plan,byProperty})=><tbody key={plan}>
          <tr><th colSpan={4} className={ui.amount}>{plan==="Projected"?"Current occupancy":"Stabilized"}</th></tr>
          {measures.map(k=><tr key={k} className={k==="net"?ui.amount:""}><th>{headings[k]}</th>{byProperty.map((p,i)=><td key={i}>{money(p[k])}</td>)}</tr>)}
        </tbody>)}
      </table></div>
      <details open><summary>Assumptions, exclusions and missing evidence</summary>{records("Assumptions")}</details>
      <details><summary>Sensitivity and ranges</summary>{records("Sensitivity")}</details>
      <details><summary>Current occupancy sources</summary>{records("Projected")}</details>
      <details><summary>Stabilized sources</summary>{records("Stabilized")}</details>
    </section>
    <CashScenario scenarios={scenarios}/>
  </div>;
}
