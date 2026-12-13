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

export function matches(item: BriefItem, filter: string) {
  switch (filter) {
    case "Decisions": return !/^(complete|completed|closed|done|resolved|approved|rejected)$/i.test(item.status) &&
      (/approval|decision/i.test(item.section) || /review|approval|decision/i.test(item.status));
    case "Overdue & carryover": return /overdue|carry.?over|blocked|waiting/i.test(item.status + " " + item.section);
    case "Completed": return /^(complete|completed|closed|done|resolved)$/i.test(item.status);
    case "Next actions": return !!item.nextAction;
    default: return true;
  }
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
