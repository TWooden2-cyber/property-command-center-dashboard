export const addresses = ["228 Reifert St", "3103 Courtney Lane"];
export const portfolio = "Portfolio";
export const plans = ["Projected", "Stabilized"] as const;
export const headings = {
  grossRent:"Scheduled rent", rent:"Rent collected", otherIncome:"Other income",
  expenses:"Other operating costs", utilities:"Utilities", mortgage:"Debt service", net:"Take-home"
};
export type Measure = keyof typeof headings;
export const measures = Object.keys(headings) as Measure[];
export type Baseline = Record<Measure,number>;
export type Changes = Partial<Record<"rate"|"utilities"|"mortgage"|"extra",string>>;
export const money = (n:number|null) => n===null ? "—" : new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n/100);

export function validBaseline(b:Baseline) {
  return measures.every(k=>Number.isSafeInteger(b[k]) && (k==="net" || b[k]>=0)) &&
    b.grossRent>=b.rent && b.net===b.rent+b.otherIncome-b.utilities-b.mortgage-b.expenses;
}

export function adjust(b:Baseline, changes:Changes) {
  const read=(key:keyof Changes, fallback:number) => {
    const value=changes[key]?.trim();
    if(!value) return fallback;
    return /^\d{1,8}(?:\.\d{1,2})?$/.test(value) ? Math.round(Number(value)*100) : NaN;
  };
  // Untouched rates keep the source's exact rent, avoiding rounding or a second vacancy adjustment.
  const rate=read("rate",0);
  const rent=changes.rate?.trim()? Math.round(b.grossRent*rate/10000) : b.rent;
  const net=rent+b.otherIncome-b.expenses-read("mortgage",b.mortgage)-read("utilities",b.utilities)-read("extra",0);
  return rate<=10000 && Number.isSafeInteger(net) ? {rent,net} : null;
}

export function afterPayoff(b:Baseline, installment:number|null) {
  if (!validBaseline(b) || installment===null || !Number.isSafeInteger(installment) ||
      installment<=0 || installment>b.expenses) return null;
  // Remove only the installment component already embedded in other operating costs.
  const operating=b.expenses-installment+b.utilities;
  const net=b.rent+b.otherIncome-operating-b.mortgage;
  return {operating,net};
}
