import "server-only";
import { unstable_noStore as noStore } from "next/cache";
import { requireOwnerSession } from "@/lib/auth";
import { readDailyBriefRows } from "@/lib/googleSheets";

const columns = ["edition", "asOf", "section", "property", "unit", "status", "subject", "detail", "nextAction", "owner", "due", "evidence"] as const;
export type BriefItem = Record<Exclude<typeof columns[number], "edition">, string>;
export type BriefEdition = {
  edition: string;
  slot: string;
  publishedAt: string;
  sections: { title: string; items: BriefItem[] }[];
};
export type DailyBrief = {
  checkedAt: string;
  source?: "live" | "snapshot";
  issue?: string;
  state: "ready" | "empty" | "unavailable";
  editions: BriefEdition[];
  latest: BriefEdition | null;
};

const eastern = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});

function easternMinute(now: Date) {
  const parts = Object.fromEntries(eastern.formatToParts(now).map(({ type, value }) => [type, value]));
  return parts.year + "-" + parts.month + "-" + parts.day + " " + parts.hour + ":" + parts.minute;
}

function validDay(date: string) {
  const midnight = Date.parse(date + "T00:00:00Z");
  return Number.isFinite(midnight) && new Date(midnight).toISOString().slice(0, 10) === date;
}

export function parseDailyBrief(rows: unknown[][], now: Date): DailyBrief {
  const checkedAt = now.toISOString();
  const unavailable: DailyBrief = { checkedAt, state: "unavailable", editions: [], latest: null };
  const [header, ...body] = rows;
  if (!header || !columns.every((key, i) => String(header[i] ?? "").trim() === key)) return unavailable;

  const cutoff = easternMinute(now);
  const groups = new Map<string, BriefEdition>();
  const seen = new Set<string>();
  for (const raw of body) {
    const cells = columns.map((_, i) => String(raw[i] ?? "").trim());
    if (!cells.some(Boolean)) continue;
    const [edition, asOf, section, property, unit, status, subject, detail, nextAction, owner, due, evidence] = cells;
    if (!/^\d{4}-\d\d-\d\d ([01]\d|2[0-3]):[0-5]\d$/.test(edition) || !validDay(edition.slice(0, 10))) return unavailable;
    if (edition > cutoff) continue;
    const stamp = Date.parse(asOf);
    // Reject incomplete publications rather than silently losing a unit or falling back to demo rows.
    if (!section || !status || !subject || !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(asOf)
      || !validDay(asOf.slice(0, 10)) || !Number.isFinite(stamp) || stamp > now.getTime()) return unavailable;
    const key = JSON.stringify(cells);
    if (seen.has(key)) continue;
    seen.add(key);
    const publishedAt = new Date(stamp).toISOString();
    const group: BriefEdition = groups.get(edition) ?? { edition, slot: edition.slice(11), publishedAt, sections: [] };
    if (publishedAt > group.publishedAt) group.publishedAt = publishedAt;
    let block = group.sections.find(({ title }) => title === section);
    if (!block) {
      block = { title: section, items: [] };
      group.sections.push(block);
    }
    block.items.push({ asOf, section, property, unit, status, subject, detail, nextAction, owner, due, evidence });
    groups.set(edition, group);
  }
  const editions = Array.from(groups.values()).sort((a, b) => b.edition.localeCompare(a.edition));
  return { checkedAt, state: editions.length ? "ready" : "empty", editions, latest: editions[0] ?? null };
}

function readerIssue(error: unknown): string {
  const failure = error as { message?: string; code?: string; response?: { status?: number } } | null;
  if (failure?.message === "BRIEF_READER_UNAVAILABLE") return "The private Sheets reader is not configured.";
  const code = Number(failure?.response?.status ?? failure?.code);
  if (code === 400) return "The brief tab or range could not be read.";
  if (code === 401 || code === 403) return "Google denied access to the brief workbook.";
  if (code === 404) return "The brief workbook was unavailable to this reader.";
  if (code === 429) return "The Google Sheets request limit was reached.";
  if (failure?.code === "ETIMEDOUT") return "The brief request timed out.";
  return "The live brief could not be retrieved.";
}

function verifiedSnapshot(now: Date, issue: string): DailyBrief {
  const unavailable: DailyBrief = { checkedAt: now.toISOString(), state: "unavailable", editions: [], latest: null, issue };
  try {
    const raw = process.env.PMOS_VERIFIED_BRIEF_SNAPSHOT;
    if (!raw) return unavailable;
    const rows: unknown = JSON.parse(raw);
    if (!Array.isArray(rows) || rows.length !== 45 || !rows.every(r =>
      Array.isArray(r) && r.length === columns.length && r.every(cell => typeof cell === "string")
    )) return unavailable;
    const snapshot = parseDailyBrief([[...columns], ...rows], now);
    if (!snapshot.latest || snapshot.editions.length !== 1) return unavailable;
    const items = snapshot.latest.sections.flatMap(section => section.items);
    const staff = items.filter(row => row.section.toLowerCase() === "staff");
    const ids = new Set(staff.map(row => row.subject.match(/^(00[1-9]|01[0-4])\s/)?.[1]));
    if (items.length !== rows.length || staff.length !== 14 || ids.size !== 14 || ids.has(undefined)) return unavailable;
    return { ...snapshot, source: "snapshot", issue };
  } catch {
    return unavailable;
  }
}

export async function getDailyBrief(): Promise<DailyBrief> {
  await requireOwnerSession();
  noStore();
  try {
    const live = parseDailyBrief(await readDailyBriefRows(), new Date());
    return live.state === "unavailable"
      ? verifiedSnapshot(new Date(), "The live brief did not pass validation.")
      : { ...live, source: "live" };
  } catch (error) {
    return verifiedSnapshot(new Date(), readerIssue(error));
  }
}

export async function getUnitFinanceUpdates() {
  const { state, latest, source, issue } = await getDailyBrief();
  const items = latest?.sections.filter(({ title }) => title.toLowerCase() === "finance").flatMap(section => section.items) ?? [];
  return { state, edition: latest?.edition, items, source, issue };
}
