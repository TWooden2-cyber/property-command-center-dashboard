"use client";

import { useState, type ReactNode } from "react";
import { addresses, money, type Baseline } from "@/lib/cashMath";
import { calculate, subitems, type Edits, type ExpenseFeed } from "@/lib/expenseModel";
import s from "./expensePlanner.module.css";

const titles:Record<string,string>={
  gas:"Heat / natural gas",water:"Water",sewer:"Sewer and stormwater",waste:"Trash",electric:"Electricity",
  utilities:"Owner share · tenant-paid utilities",maintenance:"Maintenance allowance",ac:"AC installments · historical monthly average",
  escrow:"Taxes and insurance in escrow",mortgage:"Mortgage payment"
};
const groups=[
  {label:"Utilities",categories:["Utilities"]},
  {label:"Other operating costs",categories:["Operations","Tax","AC"]},
  {label:"Debt service",categories:["Mortgage"]}
];
type Props={data:ExpenseFeed;scenarios:{plan:string;byProperty:Baseline[]}[]};
const decimal=(cents:number)=>(cents/100).toFixed(2);

export function ExpensePlanner({data,scenarios,children}:Props & {children?:ReactNode}){
  const [choice,setChoice]=useState(0);
  const [edits,setEdits]=useState<Record<string,Edits>>({});
  const projections=scenarios.map(({plan,byProperty})=>addresses.map((property,i)=>{
    const lines=data.lines.filter(row=>row.property===property && row.scenario===plan);
    const id=plan+"-"+i;
    const input=edits[id]??{};
    const change=(key:string,v:string)=>setEdits(previous=>{
      const next={...previous[id],[key]:v};
      if(key==="rate")next.rent="";
      if(key==="rent")next.rate="";
      const group=lines.find(row=>row.key===key)?.category;
      if(group==="Utilities")next.utilityTotal="";
      if(group==="Mortgage")next.debtTotal="";
      return {...previous,[id]:next};
    });
    return {id,property,basis:byProperty[i],lines,input,change,result:calculate(byProperty[i],lines,input)};
  }));
  const nets=projections.map(items=>{
    const amounts=items.map(m=>m.result?.net??null);
    const total=items.every(item=>item.result)?items.reduce((n,m)=>n+(m.result?.net??0),0):null;
    return [...amounts,total];
  });
  return <article className={s.planner} id="expense-planner">
    <div className={s.head}>
      <div className={s.date}>Estimated monthly take-home after debt · {data.edition} ET</div>
      <button type="button" onClick={()=>setEdits({})}>Reset edits</button>
    </div>
    <div className={s.summaries} aria-live="polite">
      {[...addresses,"Portfolio"].map((property,i)=><div key={property}><h3>{property}</h3>
        <span>{choice?"Stabilized":"Occupied"}</span><strong>{money(nets[choice][i])}</strong>
        <span>{choice?"Occupied":"Stabilized"} · {money(nets[1-choice][i])}</span>
      </div>)}
    </div>
    <details className={s.panel} {...{name:"owner-plan"}} id="monthly-projections">
    <summary>Monthly projections <b>{money(nets[choice][2])}</b></summary>
    <div className={s.buttons} role="group" aria-label="Rental income model">
      {["Occupied","Stabilized"].map((label,i)=>
        <button type="button" key={label} aria-pressed={choice===i} onClick={()=>setChoice(i)}>{label}</button>)}
    </div>
    <p>Edits update the selected projection in this tab. Clear a field to restore its baseline. Unknown county tax and insurance at Reifert are excluded until entered. Courtney escrow already includes tax and insurance.</p>
    <div className={s.columns}>{projections[choice].map(({property,id,lines,result,input,change,basis},i)=>{
      const alternative=lines.find(row=>row.key==="maintenanceAlternate")?.cents;
      const field=(key:string,label:string,cents:number|null)=>(
        <label>{label}
          <input type="text" autoComplete="off" inputMode="decimal" aria-label={property+" "+label+" monthly dollars"}
            placeholder={cents===null?"Unknown":decimal(cents)} value={input[key]??""} onChange={event=>change(key,event.target.value)}/>
        </label>
      );
      return <div key={id} className={s.property}>
        <h3>{property}</h3>
        <div className={s.pair}>Scheduled rent <b>{money(basis.grossRent)}</b></div>
        <div className={s.item}>{field("rent","Modeled collections",result?.rent??basis.rent)}</div>
        <div className={s.item}>{field("otherIncome","Other income",basis.otherIncome)}</div>
        <div className={s.pair}>Income before costs <b>{money(result?.income??null)}</b></div>
        {!result && <p role="alert">Enter nonnegative dollar amounts with up to two decimal places.</p>}
        {groups.map(({label,categories},group)=>{
          const items=lines.filter(row=>categories.includes(row.category));
          const sub=result?.totals;
          const subtotal=sub?[sub.Utilities,sub.Operations+sub.AC+sub.Tax,sub.Mortgage][group]:null;
          return <details className={s.group} key={label} {...{name:id+"-expense"}}>
            <summary>{label} <b>{money(subtotal)}</b></summary>
            {items.map(row=><div key={row.key} className={s.item}>
              {field(row.key,titles[row.key]||row.subject,row.cents)}
              {row.key==="maintenance" && alternative!=null && <>
                <small>Management and local taxes are separate. Lawn, cleaning and repairs use the allowance first. Only excess costs increase the subtotal.</small>
                <div className={s.buttons}>
                  <button type="button" onClick={()=>change("maintenance","")}>Use budget remainder</button>
                  <button type="button" onClick={()=>change("maintenance",decimal(alternative))}>{money(alternative)} maintenance</button>
                </div>
              </>}
              {!row.included && subitems.includes(row.key) && <small>Within maintenance allowance</small>}
              {row.key==="ac" && <small>This annualized average is not a verified current bill. Replace it with actual monthly installments or enter zero after payoff. Regular HVAC repairs stay separate.</small>}
            </div>)}
            {group===1 && i===0 && result && <small>Assigned {money(result.allocated)} · Remaining allowance {money(result.remaining)}</small>}
            {result && group===1 && result.extra>0 && <p>Additional costs · {money(result.extra)}</p>}
            {result && group!==1 && result.delta[group===0?"Utilities":"Mortgage"]!==0 &&
              <p>Estimator adjustment · {money(result.delta[group===0?"Utilities":"Mortgage"])}. Editing a line removes the total override.</p>}
          </details>;
        })}
        <div className={s.total}>
          <div className={s.pair}>Total costs including loan <b>{money(result?.costs??null)}</b></div>
          <div className={s.pair}>Cash after debt <strong>{money(result?.net??null)}</strong></div>
        </div>
      </div>;
    })}</div>
    </details>
    <details className={s.panel} {...{name:"owner-plan"}} id="what-if">
      <summary>What-if estimator <b>{money(nets[choice][2])}</b></summary>
      <div className={s.buttons}>
        {["Occupied","Stabilized"].map((label,i)=><button type="button" key={label} aria-pressed={choice===i} onClick={()=>setChoice(i)}>{label}</button>)}
      </div>
      <p>Overrides apply to the selected projection. A collection rate replaces modeled rent. Editing a utility or loan line replaces the matching total override. Reset restores all original amounts.</p>
      <div className={s.columns}>{projections[choice].map(({property,id,lines,basis,input,change,result})=>{
        const original=calculate(basis,lines,{...input,utilityTotal:"",debtTotal:"",rate:"",extra:""});
        const controls=[
          ["rate","Collection rate (%)",basis.grossRent?Math.round((original?.rent??basis.rent)*10000/basis.grossRent):0],
          ["debtTotal","Debt service ($)",original?.totals.Mortgage??0],
          ["utilityTotal","Utilities ($)",original?.totals.Utilities??0],
          ["extra","Additional costs ($)",0]
        ] as const;
        return <div className={s.property} key={id}>
          <h3>{property}</h3>
          <p>Scheduled rent {money(basis.grossRent)} · Other costs can be adjusted individually in Monthly projections.</p>
          {controls.map(([key,label,defaultValue])=><div key={key} className={s.item}><label>{label}
            <input inputMode="decimal" type="text" autoComplete="off" aria-label={property+" "+label}
              placeholder={decimal(defaultValue)} value={input[key]??""} onChange={e=>change(key,e.target.value)}/>
          </label></div>)}
          {result?<div className={s.pair}>Take-home <strong>{money(result.net)}</strong></div>:
            <p role="alert">Use a rate from 0 to 100 and nonnegative amounts with up to two decimal places.</p>}
        </div>;
      })}</div>
    </details>
    <details className={s.panel} {...{name:"owner-plan"}} id="expenses-by-property">
      <summary>Expenses by property <b>{money(projections[choice].every(m=>m.result)?projections[choice].reduce((a,m)=>a+(m.result?.costs??0),0):null)} incl. loans</b></summary>
      {projections[choice].map(({property,result})=><div className={s.pair} key={property}>{property}<b>{money(result?.costs??null)}</b></div>)}
      {children}
    </details>
  </article>;
}
