import type { RentRecord } from "@/types/sheets";

const months = Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat("en-US", {
  month: "long", timeZone: "UTC"
}).format(Date.UTC(2000, index, 1)));

export function rentPeriod(value: string) {
  const text = value.trim();
  const iso = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(text);
  const spoken = /^([a-z]+)\s+(\d{4})$/i.exec(text);
  const index = iso ? Number(iso[2]) - 1 : months.findIndex(name => name.toLowerCase() === spoken?.[1]?.toLowerCase());
  if (index < 0) return null;
  const year = Number(iso?.[1] ?? spoken?.[2]);
  return { month: months[index], year, order: year * 12 + index };
}

export type RentPeriodSummary = { label: string; count: number; due: number | null; paid: number | null; balance: number | null };

export function summarizeRentPeriods(rows: RentRecord[]): RentPeriodSummary[] {
  const groups = new Map<number, { label: string; rows: RentRecord[] }>();
  for (const row of rows) {
    const period = rentPeriod(row.month);
    if (!period) continue;
    const group = groups.get(period.order) ?? { label: period.month + " " + period.year, rows: [] as RentRecord[] };
    group.rows.push(row);
    groups.set(period.order, group);
  }
  return Array.from(groups).sort(([a], [b]) => b - a).map(([, group]) => {
    const sum = (field: "rentDue" | "amountPaid" | "balance") =>
      group.rows.every(row => Number.isFinite(row[field]))
        ? group.rows.reduce((total, row) => total + Math.round(row[field] * 100), 0) / 100
        : null;
    return { label: group.label, count: group.rows.length, due: sum("rentDue"), paid: sum("amountPaid"), balance: sum("balance") };
  });
}
