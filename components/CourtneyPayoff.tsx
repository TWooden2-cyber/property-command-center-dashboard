import type { getCashFeed } from "@/lib/cashFeed";
import { addresses, afterPayoff, money } from "@/lib/cashMath";
import s from "./payoff.module.css";

export function CourtneyPayoff({feed}:{feed:NonNullable<Awaited<ReturnType<typeof getCashFeed>>>}) {
  const property="3103 Courtney Lane";
  const evidence=feed.rows.find(row=>row.property===property && row.section==="Assumptions" &&
    row.subject==="Courtney HVAC installment adjustment" && !row.key);
  const amount=evidence?.cents??null;
  const items=feed.scenarios.map(({plan,byProperty})=>{
    const base=byProperty[addresses.indexOf(property)];
    return {plan,base,after:afterPayoff(base,amount)};
  });
  return <article className={s.panel} id="courtney-payoff" aria-labelledby="payoff-title">
    <div className={s.tag}>{property} · Four units · Monthly estimate</div>
    <h2 id="payoff-title">Cash after AC payments end</h2>
    {!evidence || items.some(item=>!item.after) ?
      <p role="status">The AC installment amount needs verification for this edition. The baseline estimates remain unchanged.</p> : <>
      <p>This scenario assumes all AC installment plans have ended. Payoff has not been confirmed. The estimate removes only the average installments already included in expenses and keeps regular HVAC costs.</p>
      <div className={s.cards}>
        {items.map(({plan,base,after})=>after && <div className={s.card} key={plan}>
          <h3>{plan==="Projected"?"Modeled collections":"Full collection"}</h3>
          <strong>{money(after.net)}</strong>
          <div className={s.caption}>Estimated monthly cash after the mortgage</div>
          <dl>
            <div><dt>Rent collected</dt><dd>{money(base.rent)}</dd></div>
            <div><dt>Other income</dt><dd>{money(base.otherIncome)}</dd></div>
            <div><dt>Operating expenses including utilities</dt><dd>{money(-base.expenses-base.utilities)}</dd></div>
            <div><dt>Mortgage including escrow</dt><dd>{money(-base.mortgage)}</dd></div>
            <div className={s.line}><dt>Before adjustment</dt><dd>{money(base.net)}</dd></div>
            <div><dt>AC installments removed</dt><dd>+{money(amount)}</dd></div>
            <div className={s.line}><dt>Monthly net</dt><dd>{money(after.net)}</dd></div>
          </dl>
          <p>After payoff, operating expenses would average {money(after.operating)} per month.</p>
        </div>)}
      </div>
      <p>{evidence.detail}</p>
      <div className={s.source}>{[evidence.coverage,evidence.evidence,evidence.asOf.slice(0,10)].filter(Boolean).join(" · ")}</div>
    </>}
  </article>;
}
