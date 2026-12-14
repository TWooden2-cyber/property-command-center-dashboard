import type { BriefItem, DailyBrief } from "@/lib/dailyBrief";

export const schedule = [
  { slot: "06:30", name: "Morning", time: "6:30 AM" },
  { slot: "12:30", name: "Midday", time: "12:30 PM" },
  { slot: "18:30", name: "Evening", time: "6:30 PM" }
];

const zone = "America/New_York";
const stamp = new Intl.DateTimeFormat("en-US", {
  timeZone: zone, month: "short", day: "numeric", year: "numeric",
  hour: "numeric", minute: "2-digit", timeZoneName: "short"
});

export function timestamp(iso: string) {
  return Number.isFinite(Date.parse(iso)) ? stamp.format(new Date(iso)) : "Time unavailable";
}

// Slot keys are Eastern wall times. Never derive yesterday by subtracting 24 h from a UTC instant.
export function editionModel(feed: DailyBrief) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
  }).formatToParts(new Date(feed.checkedAt));
  const get = (key: string) => parts.find(p => p.type === key)!.value;
  const day = [get("year"), get("month"), get("day")].join("-");
  const now = day + " " + get("hour") + ":" + get("minute");
  const previous = new Date(day + "T00:00:00Z");
  previous.setUTCDate(previous.getUTCDate() - 1);
  const slots = schedule.map(s => {
    const key = day + " " + s.slot;
    const exists = feed.editions.some(e => e.edition === key);
    const state = key > now ? "Upcoming" : feed.state === "unavailable" ? "Unknown" : exists ? "Available" : feed.source === "snapshot" ? "Unknown" : "Missing";
    return { ...s, key, state };
  });
  const due = slots.filter(s => s.key <= now).at(-1)?.key ?? previous.toISOString().slice(0, 10) + " 18:30";
  return { day, slots, due, stale: !!feed.latest && feed.latest.edition < due };
}

export function rank(title: string) {
  const n = [/calendar|schedule/i, /utilit/i, /decision|approval/i, /overdue|carry/i, /finance|rent/i, /maintenance/i].findIndex(r => r.test(title));
  return n < 0 ? 6 : n;
}

export function staffRoster(items: BriefItem[]) {
  const seen = new Map<string, BriefItem>();
  for (const item of items) {
    const id = item.subject.match(/^(00[1-9]|01[0-4])\s/)?.[1];
    if (id && /^staff$/i.test(item.section) && !seen.has(id)) seen.set(id, item);
  }
  return Array.from({ length: 14 }, (_, i) => {
    const id = String(i + 1).padStart(3, "0");
    return { id, row: seen.get(id) };
  });
}


export function completed(status: string) {
  return /^(?:complete[d]?|closed|done|resolved|approved|rejected|declined|cancelled|canceled|superseded|retired|withdrawn|archived|sent|filed|delivered|paid|verified)\b/i.test(status.trim());
}

function identity(row: BriefItem) {
  return JSON.stringify([row.property, row.unit, row.subject].map(value =>
    value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim()));
}

export function evidenceUrl(value: string) {
  try {
    const link = new URL(value);
    if (link.protocol === "https:" && !link.username && !link.password && !link.port &&
        ((link.hostname === "drive.google.com" && /^\/file\/d\/[\w-]+/.test(link.pathname)) ||
         (link.hostname === "docs.google.com" && /^\/(document|spreadsheets|presentation)\/d\/[\w-]+/.test(link.pathname)))) {
      return link.href;
    }
  } catch { /* Private office references stay local. */ }
  return null;
}

const explicit = /^(Owner Approval|Pending Agent Work|Completed Today)$/i;
const active = /^(waiting|in progress|blocked|overdue|pending|monitoring|carryover|urgent|critical|open|scheduled|assigned)$/i;
const missing = (v: string) => !v.trim() || /^(?:-|—|pending|unknown|TBD|N\/A|none|unverified)$/i.test(v.trim());

function decision(row: BriefItem) {
  if (!/^owner approval$/i.test(row.section) || !/^ready for owner$/i.test(row.status)) return null;
  const [inspect, cost, consequence, ...extra] = row.detail.split("|").map(part => part.trim());
  const amount = cost?.replace(/^cost\s*:?\s*/i, "");
  if (extra.length || !/^inspect[: ]+\S/i.test(inspect) || !/^cost[: ]+/i.test(cost) ||
      !/^(?:\$\s*\d|USD\s*\d|no cost\b|no charge\b|none$|0$)/i.test(amount) ||
      !/^consequence[: ]+\S/i.test(consequence) || !/^approve,? hold,? or reject\s+\S/i.test(row.nextAction) ||
      missing(row.due) || missing(row.owner) || missing(row.property)) return null;
  const href = evidenceUrl(row.evidence);
  return href ? { row, href, inspect, amount, consequence } : null;
}

export function workQueues(rows: BriefItem[], editionDay: string) {
  const legacy = !rows.some(r => explicit.test(r.section) || /^business intelligence$/i.test(r.section));
  // A published pair of queues supersedes department summaries. A later closed
  // row suppresses its precursor even if the section changed in the meantime.
  const latest = new Map<string, BriefItem>();
  for (const row of rows) {
    if (/^(staff|intelligence|business intelligence)$/i.test(row.section) || (!legacy && !explicit.test(row.section))) continue;
    const key = identity(row);
    const prior = latest.get(key);
    const diff = prior ? Date.parse(row.asOf) - Date.parse(prior.asOf) : 1;
    if (diff > 0 || (diff === 0 && (completed(row.status) || (!completed(prior!.status) && !/^Owner Approval$/i.test(row.section))))) latest.set(key, row);
  }
  const approvals: NonNullable<ReturnType<typeof decision>>[] = [];
  const finished: BriefItem[] = [];
  const groups = new Map<string, BriefItem[]>();
  for (const row of latest.values()) {
    if (/^Completed Today$/i.test(row.section)) {
      if (/^(?:complete|completed|verified|closed|resolved|done|sent|delivered|filed)$/i.test(row.status)
          && row.due === editionDay && !missing(row.evidence) && !missing(row.owner)) finished.push(row);
      continue;
    }
    if (completed(row.status)) continue;
    const ready = decision(row);
    if (ready) { approvals.push(ready); continue; }
    let task = row;
    if (/^owner approval$/i.test(row.section) && /^ready for owner$/i.test(row.status)) {
      const file = row.evidence.match(/(?:^|[\\/])([\w .()-]+\.pdf)$/i)?.[1];
      task = { ...row, owner: "003 Owner Approval", status: "Blocked",
        evidence: file ? "Private Office copy · " + file : "",
        detail: file ? "The private Office copy has no verified dashboard link." : "Decision details or private evidence are incomplete.",
        nextAction: "Verify the decision details and private evidence before requesting approval." };
    } else if (!active.test(row.status) || (legacy && (/decision|approval/i.test(row.section) || missing(row.nextAction)))) continue;
    const group = task.owner || "Assignment missing";
    const list = groups.get(group) ?? [];
    list.push(task);
    groups.set(group, list);
  }
  return { legacy, approvals, finished, groups: Array.from(groups, ([owner, tasks]) => ({ owner, tasks })),
    pending: Array.from(groups.values()).flat().length };
}

export function intelligenceRows(rows: BriefItem[]) {
  const latest = new Map<string, BriefItem>();
  for (const row of rows) {
    if (!/^(?:Business Intelligence|Intelligence)$/i.test(row.section)) continue;
    const key = identity(row);
    const prior = latest.get(key);
    if (!prior || Date.parse(prior.asOf) <= Date.parse(row.asOf)) latest.set(key, row);
  }
  return Array.from(latest.values());
}
