"use client";
import { useState } from "react";
import { addresses, adjust, money, type Baseline, type Changes } from "@/lib/cashMath";
import s from "@/app/utilities/utility.module.css";
import ui from "./cash.module.css";

const controls = [
  ["rate","Collection rate (%)"],["mortgage","Debt service ($)"],
  ["utilities","Utility total ($)"],["extra","Additional costs ($)"]
] as const;

export function CashScenario({scenarios}:{scenarios:{plan:string;byProperty:Baseline[]}[]}) {
  const [choice,setChoice]=useState(0);
  const [changes,setChanges]=useState<Changes[]>([]);
  const bills=scenarios[choice].byProperty;
  const adjusted=addresses.map((_,i)=>adjust(bills[i],changes[i]||{}));
  const total=adjusted.every(Boolean) ? adjusted.reduce((n,item)=>n+(item?.net??0),0) : null;
  const baseline=bills[2].net;
  return <section className={ui.scenario}>
    <div className={s.head}><h3>What if?</h3>
      <div className={s.filters}>
        <label>Starting point<select value={choice} onChange={e=>{setChoice(Number(e.target.value));setChanges([]);}}>
          <option value={0}>Current occupancy</option><option value={1}>Stabilized</option>
        </select></label>
        <button type="button" onClick={()=>setChanges([])}>Reset</button>
      </div>
    </div>
    <p>Enter a collection rate against scheduled rent, or replace monthly debt and utilities. Additional costs cover any exclusions you want to model. Blank fields use the baseline. Changes stay on this page and reset when switching models.</p>
    <div className={s.grid}>{addresses.map((address,i)=>{
      const b=bills[i];
      const defaults={rate:b.grossRent?(b.rent/b.grossRent*100).toFixed(2):"0",mortgage:(b.mortgage/100).toFixed(2),utilities:(b.utilities/100).toFixed(2),extra:"0.00"};
      return <fieldset key={address}><legend>{address}</legend>
        <small>Scheduled rent {money(b.grossRent)} · Baseline take-home {money(b.net)}</small>
        <div className={ui.fields}>{controls.map(([k,label])=><label key={k}>{label}
          <input type="text" inputMode="decimal" placeholder={defaults[k]} value={changes[i]?.[k]??""}
            onChange={e=>{const copy=[...changes];copy[i]={...copy[i],[k]:e.target.value};setChanges(copy);}}/>
        </label>)}</div>
        {adjusted[i] ? <p>Rent {money(adjusted[i]?.rent??null)} · Take-home <b>{money(adjusted[i]?.net??null)}</b></p> :
          <p role="alert">Use a rate from 0 to 100 and nonnegative amounts with up to two decimal places.</p>}
      </fieldset>;
    })}</div>
    <div className={s.grid} aria-live="polite">
      <div><span>Baseline per month</span><strong>{money(baseline)}</strong></div>
      <div><span>Scenario per month</span><strong>{money(total)}</strong></div>
      <div><span>Change in take-home</span><strong>{money(total===null?null:total-baseline)}</strong></div>
    </div>
  </section>;
}
