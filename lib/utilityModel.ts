export const providers = ["Pennsylvania American Water", "PGH2O", "Duquesne Light", "Columbia Gas", "Republic Services"];
export const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
export const columns = "year month provider property currentServiceUSD feesUSD usage unit period source verifiedAt status".split(" ");

export type Bill = {
  year: number; month: number; provider: string; property: string;
  cost: number | null; fees: number | null; usage: number | null; unit: string;
  period: string; source: string; verifiedAt: string; status: string;
};
type Account = {
  provider: string; property: string; month: string; due: string; paid: string;
  status: string; payment: string; risk: string; spike:string; next: string; review: string; link: string; amount: number | null;
};
export type Inputs = {year: number; month: number; bills: Bill[]; accounts: Account[]; warnings: string[]};

function clean(value: unknown) {
  return typeof value === "string" && value.length <= 1000 ? value.trim() : "";
}
function numeric(value: unknown, money = false) {
  if (value === "" || value == null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1e10) return NaN;
  if (!money) return value;
  const cents = value * 100;
  return Math.abs(cents - Math.round(cents)) < 0.0001 ? Math.round(cents) / 100 : NaN;
}
function evidence(link: string) {
  try {
    const url = new URL(link);
    if (url.protocol === "https:" && ["mail.google.com","drive.google.com","docs.google.com"].includes(url.hostname) && !url.username && !url.password) return url.href;
  } catch {}
  return "";
}

export function parseUtilities(history: unknown[][], tracker: unknown[][], now = new Date()): Inputs {
  const eastern = new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"numeric"}).formatToParts(now);
  const year = Number(eastern.find(v => v.type === "year")?.value);
  const month = Number(eastern.find(v => v.type === "month")?.value);
  const warnings: string[] = [];
  const bills = new Map<string,Bill>();
  const seen = new Set<string>();
  let omitted = 0;
  if (!columns.every((col,i) => history[0]?.[i] === col)) {
    warnings.push("Statement history is unavailable or its columns have changed.");
  } else for (const row of history.slice(1)) {
    if (!row.some(cell => cell !== "" && cell != null)) continue;
    const [y,m] = row;
    const [provider,property] = row.slice(2,4).map(clean);
    const [unit,period,source,verifiedAt,status] = row.slice(7,12).map(clean);
    const key = JSON.stringify([Number(y),Number(m),provider,property?.toLowerCase()]);
    if (seen.has(key)) { bills.delete(key); omitted++; continue; }
    seen.add(key);
    const cost = numeric(row[4],true), fees = numeric(row[5],true), usage = numeric(row[6]);
    if (typeof y !== "number" || typeof m !== "number" || !Number.isInteger(y) || !Number.isInteger(m) ||
        y < 2000 || y > year || m < 1 || m > 12 || (y === year && m > month) ||
        !providers.includes(provider) || !property || !["Verified","Partial","Missing"].includes(status) ||
        [cost,fees,usage].some(Number.isNaN) || (usage !== null && !unit) ||
        (status === "Verified" && cost === null) || (status !== "Verified" && cost !== null) ||
        (status === "Missing" && (fees !== null || usage !== null)) ||
        (status !== "Missing" && (!source || !/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(verifiedAt) ||
           !Number.isFinite(Date.parse(verifiedAt)) || Date.parse(verifiedAt) > now.getTime()+60000))) {
      omitted++; continue;
    }
    bills.set(key,{year:y,month:m,provider,property,cost,fees,usage,unit,period,source,verifiedAt,status});
  }
  if (omitted) warnings.push("Excluded conflicting or invalid statement entries. Finance should check the affected months.");
  const accounts = new Map<string,Account>();
  const labels = ["Month","Property","Unit / Common Area","Utility Type","Provider","Account Number","Billing Period Start","Billing Period End","Usage Amount","Usage Unit","Total Cost","Cost Per Unit","Due Date","Date Paid","Payment Status","Bill / Receipt Link","Usage Spike?","Review Status","Notes","Dashboard Include?","accountLabel","amountDue","status","shutoffRisk","nextAction"];
  if (!labels.every((label,i) => tracker[0]?.[i] === label)) warnings.push("Balance and payment tracker unavailable.");
  else {
    const ambiguous = new Set<string>();
    for (const row of tracker.slice(1)) {
      const cells = row.map(clean);
      const property = cells[1], provider = cells[4];
      if (cells[19] !== "Yes" || !property || !providers.includes(provider) || !cells[22]) continue;
      const key = JSON.stringify([property,provider]);
      if (accounts.has(key)) { ambiguous.add(key); continue; }
      const raw = String(row[21] ?? "").trim();
      const amount = /^\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw) ? Number(raw.replace(/[$,]/g,"")) : null;
      accounts.set(key,{provider,property,month:cells[0],due:cells[12],paid:cells[13],payment:cells[14],
        status:cells[22],spike:cells[16],risk:cells[23] || "",next:cells[24] || "",review:cells[17],link:evidence(cells[15]),amount});
    }
    ambiguous.forEach(key => accounts.delete(key));
    if (ambiguous.size) warnings.push("Multiple balance records exist for the same account. Those balances are withheld.");
  }
  return {year,month,bills:[...bills.values()],accounts:[...accounts.values()],warnings};
}

export function sum(values: (number | undefined | null)[]) {
  const known = values.filter((value): value is number => typeof value === "number");
  return known.length ? known.reduce((total,n) => total + Math.round(n * 100),0) / 100 : null;
}

export function summarize(data: Inputs, property: string, year: number) {
  const rows = data.bills.filter(b => b.property === property && b.year === year);
  const timeline = months.slice(0,year === data.year ? data.month : 12).map((label,index) => {
    const records = providers.map(provider => rows.find(b => b.provider === provider && b.month === index+1));
    const count = records.filter(b => b?.cost != null).length;
    return {label,records,count,cost:sum(records.map(b => b?.cost))};
  });
  const complete = timeline.filter(item => item.count === providers.length);
  const matched = sum(complete.map(item => item.cost));
  return {timeline,complete,average:matched === null ? null : matched / complete.length,
    known:sum(timeline.map(item => item.cost)), fees:sum(rows.map(b=>b.fees)),
    count:rows.filter(b=>b.cost!==null).length, feeCount:rows.filter(b=>b.fees!==null).length};
}
