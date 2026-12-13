"use client";

import { useState } from "react";
import { providers, summarize, sum, type Inputs, type Bill } from "@/lib/utilityModel";
import s from "@/app/utilities/utility.module.css";

const usd = new Intl.NumberFormat("en-US", {style:"currency",currency:"USD"});
const money = (n?: number | null) => n == null ? "—" : usd.format(n);
const volume = (bill?: Bill) => bill?.usage == null ? "—" : bill.usage.toLocaleString("en-US",{maximumFractionDigits:4}) + " " + bill.unit;
const compared = (n?: number|null, prior?: number|null) => {
  if(n == null || prior == null) return "—";
  const delta = n - prior;
  return (delta>0?"+":"") + delta.toLocaleString("en-US",{maximumFractionDigits:2}) +
    (prior>0 ? " (" + (delta/prior*100).toFixed(1) + "%)" : "");
};
const names = ["Water","Sewer","Electric","Gas","Waste"];
const tabs = ["All accounts","Balance listed","Payment recorded","Needs review"];

export function UtilitiesView({data}: {data: Inputs}) {
  const properties = [...new Set([...data.bills,...data.accounts].map(b=>b.property))].sort();
  const years = [...new Set([data.year,...data.bills.map(b=>b.year)])].sort((a,b)=>b-a);
  const [property,setProperty] = useState(properties[0] || "");
  const [year,setYear] = useState(data.year);
  const [index,choose] = useState(0);
  const [filter,setFilter] = useState(tabs[0]);
  const {timeline,complete,average,known,fees,count,feeCount} = summarize(data,property,year);
  const total = timeline.length * providers.length;
  const selected = timeline.map(m=>m.records[index]);
  const lastYear = data.bills.filter(b=>b.property===property && b.provider===providers[index] && b.year===year-1);
  const unitGroups = [...new Set(selected.flatMap(b=>b?.usage!=null ? [b.unit] : []))];
  const peak = Math.max(1,...timeline.map(m=>m.cost??0));
  const accounts = data.accounts.filter(a => a.property === property && (filter===tabs[0] ||
    (filter===tabs[1] && a.amount!==null) || (filter===tabs[2] && a.paid) || (filter===tabs[3] && a.review==="Needs Review")));
  return <div className={s.page}>
    {data.warnings.map(w=><div role="status" className={s.warning} key={w}>{w}</div>)}
    {!property ? <p>No verified properties are available. Refresh after Finance updates the source.</p> : <>
      <header className={s.head}><div><span className={s.eyebrow}>Statement history</span><h2>January through {timeline.at(-1)?.label} {year}</h2></div>
        <div className={s.filters}><label>Property<select value={property} onChange={e=>setProperty(e.target.value)}>{properties.map(p=><option key={p}>{p}</option>)}</select></label>
        <label>Issue year<select value={year} onChange={e=>setYear(+e.target.value)}>{years.map(y=><option key={y}>{y}</option>)}</select></label></div>
      </header>
      <div className={s.grid}>
        <section><span>{count===total?"Total service":"Known service subtotal"}</span><strong>{money(known)}</strong><small>{count} of {total} provider statements verified</small></section>
        <section><span>Monthly average · all five</span><strong>{money(average)}</strong><small>{complete.length} of {timeline.length} complete months{complete.length ? " · "+complete.map(m=>m.label).join(", ") : " · No matched average yet"}</small></section>
        <section><span>Fees recorded separately</span><strong>{money(fees)}</strong><small>{feeCount} of {total} statements report fees</small></section>
      </div>
      <section>
        <h3>Monthly service costs</h3>
        <p>Each bill counts in its issue month. Service excludes fees, unpaid balances and payments. Only months with verified charges from all five providers enter the monthly average.</p>
        <div className={s.scroll} tabIndex={0} role="region" aria-label="Monthly statement comparison"><table>
          <thead><tr><th>Month</th>{names.map((n,i)=><th key={n} title={providers[i]}>{n}</th>)}<th>Known subtotal</th><th>Coverage</th></tr></thead>
          <tbody>{timeline.map(({label,records,cost,count:n})=><tr key={label}>
            <th>{label}</th>{records.map((b,i)=><td key={i}>{b?.status==="Partial"?<em>Partial</em>:money(b?.cost)}</td>)}
            <td><b>{money(cost)}</b></td><td><div className={s.track}><div style={{width:((cost??0)/peak*100)+"%",background:n===5?"var(--teal)":"var(--gold)"}}/></div>{n}/5</td>
          </tr>)}</tbody>
        </table></div>
        <p>— means unavailable. Partial rows can include usage without a verified charge. Gold bars show incomplete totals. A zero is reported only when confirmed.</p>
      </section>
      <section>
        <h3>Cost and usage by provider</h3>
        <p>Choose a provider to inspect its statements. Each average uses only its verified months. Water and sewer may reference the same meter.</p>
        <div className={s.providers}>{providers.map((provider,i)=>{
          const records = timeline.map(m=>m.records[i]);
          const billed = records.filter(b=>b?.cost!=null);
          const cost = sum(billed.map(b=>b?.cost));
          const lastRead = records.findLastIndex(b=>b?.usage!=null);
          return <button type="button" key={provider} aria-pressed={index===i} onClick={()=>choose(i)}>
            <span>{provider}</span><strong>{money(cost)}</strong><small>{cost!==null ? money(cost/billed.length)+" avg · " : ""}{billed.length}/{timeline.length} months</small>
            <small>{lastRead<0?"No usage read":timeline[lastRead].label+" · "+volume(records[lastRead])}</small>
          </button>;
        })}</div>
        <h4>{providers[index]}</h4>
        {unitGroups.map(unit=>{
          const readings = selected.map(b=>b?.unit===unit?b.usage:null);
          const knownReads = readings.filter((n):n is number=>n!==null);
          const mean = knownReads.reduce((a,b)=>a+b,0)/knownReads.length;
          const high = Math.max(...knownReads,1);
          return <div key={unit}>
            <p>Mean usage · {mean.toLocaleString("en-US",{maximumFractionDigits:2})} {unit} over {knownReads.length} recorded months</p>
            <div className={s.scroll}><div className={s.bars}>{timeline.map(({label},i)=>{
              const n=readings[i];
              return <div key={label} title={label+" · "+volume(selected[i])}>
                <div style={{height:n==null?0:Math.max(2,n/high*70)}}/>
                <small>{label}{n==null?" —":""}</small>
              </div>;
            })}</div></div>
          </div>;
        })}
        <div className={s.scroll} tabIndex={0} role="region" aria-label="Provider statements"><table>
          <thead><tr>{["Month","Status","Service","Change ($)","Fees","Usage","Usage change","Usage vs last year","Effective $/unit","Service period","Evidence"].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{timeline.map((m,i)=>{
            const b=selected[i], prior=selected[i-1], last=lastYear.find(v=>v.month===i+1);
            return <tr key={m.label}><th>{m.label}</th><td>{b?.status||"Missing"}</td><td>{money(b?.cost)}</td>
              <td>{compared(b?.cost,prior?.cost)}</td><td>{money(b?.fees)}</td><td>{volume(b)}</td>
              <td>{prior?.unit===b?.unit?compared(b?.usage,prior?.usage):"—"}</td><td>{last?.unit===b?.unit?compared(b?.usage,last?.usage):"—"}</td><td>{b?.usage && b.cost!=null?(b.cost/b.usage).toFixed(5):"—"}</td>
              <td>{b?.period||"—"}</td><td className={s.source}>{b?.source||"—"}{b?.verifiedAt && <small>Checked {b.verifiedAt.slice(0,10)}</small>}</td></tr>;
          })}</tbody>
        </table></div>
        <p>Changes compare adjacent months or the same month last year in matching units. Effective cost divides service by usage and includes fixed charges. The provider tariff may differ.</p>
      </section>
      <header className={s.head}><div><span className={s.eyebrow}>Separate account tracker · all dates</span><h2>Last known balances</h2></div>
        <label>Account status<select value={filter} onChange={e=>setFilter(e.target.value)}>{tabs.map(t=><option key={t}>{t}</option>)}</select></label>
      </header>
      <p>Balances can include prior debt and fees. A payment record alone does not establish the remaining balance. Verify with the provider before paying.</p>
      <div className={s.grid}>{accounts.map(a=><section key={a.provider}>
        <span>{a.month} · {a.payment}</span><h3>{a.provider}</h3><strong>{a.amount===null?"Balance unknown":money(a.amount)}</strong>
        {a.due && <small>Due {a.due}</small>}{a.paid && <small>Payment recorded {a.paid}</small>}
        <p>{a.status}</p>{a.spike && <p>Usage spike check · {a.spike}</p>}{a.risk && <p>Service risk · {a.risk}</p>}<b>{a.next}</b>
        {a.link && <a href={a.link} target="_blank" rel="noreferrer">View source ↗</a>}
      </section>)}</div>
      {!accounts.length && <p>No account records match this selection.</p>}
    </>}
  </div>;
}
