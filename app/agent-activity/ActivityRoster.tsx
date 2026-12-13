"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowDownWideNarrow, Clock3, RefreshCw } from "lucide-react";
import type { AgentActivity } from "@/lib/agentActivity";
import s from "./activity.module.css";

const eastern = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit",
  timeZone: "America/New_York", timeZoneName: "short"
});

function timestamp(value: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Time unavailable";
  return <time dateTime={value}>{eastern.format(new Date(value))}</time>;
}

export function ActivityRoster({ feed }: { feed: AgentActivity }) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [filter, setFilter] = useState("All roles");
  const [recentFirst, setRecentFirst] = useState(false);
  useEffect(() => {
    const refresh = () => {
      if (!refreshing && document.visibilityState === "visible") startTransition(() => router.refresh());
    };
    const interval = window.setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, refreshing]);

  const now = Date.parse(feed.checkedAt);
  const rows = feed.roles.map(role => {
    const updated = Date.parse(role.updatedAt || "");
    const older = Number.isFinite(updated) && now - updated > 15 * 60000;
    return { ...role, older, rank: Number.isFinite(updated) ? updated : 0 };
  });
  const groups: Record<string, typeof rows> = {
    "All roles": rows,
    "Blocked": rows.filter(r => r.status === "Blocked" || !!r.blocker),
    "Pending": rows.filter(r => r.status === "Requested" || r.stage.startsWith("Awaiting ")),
    "Reviewed": rows.filter(r => r.status === "Reviewed"),
    "Recorded": rows.filter(r => r.status === "Recorded"),
    "Older than 15 min": rows.filter(r => r.older)
  };
  const visible = [...groups[filter]].sort((a, b) =>
    (recentFirst ? b.rank - a.rank : 0) || a.id.localeCompare(b.id)
  );

  return (
    <section className={s.panel} aria-label="Agent roster" aria-busy={refreshing}>
      <div className={s.heading}>
        <div>
          <strong>{feed.source}</strong>
          <p role="status">Checked {timestamp(feed.checkedAt)} · Refreshes every minute while visible</p>
        </div>
        <button type="button" disabled={refreshing} onClick={() => startTransition(() => router.refresh())}>
          <RefreshCw size={15} aria-hidden /> {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      {feed.error && <p role="alert" className={s.warning}><AlertTriangle size={17} aria-hidden />{feed.error}</p>}
      <div className={s.filters} role="group" aria-label="Filter activity">
        {Object.entries(groups).map(([key, items]) => (
          <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {key} <b>{items.length}</b>
          </button>
        ))}
        <button type="button" className={s.sort} onClick={() => setRecentFirst(!recentFirst)} aria-pressed={recentFirst}>
          <ArrowDownWideNarrow size={16} aria-hidden /> Newest first
        </button>
      </div>
      <p>Each row shows the last recorded event. A returned review does not confirm delivery or ongoing work.</p>
      <div className={s.list}>
        <div className={s.labels} aria-hidden="true"><span>Registered role</span><span>Assignment</span><span>Last event</span><span>Evidence time</span></div>
        {!visible.length && <p className={s.empty}>No roles match this filter.</p>}
        {visible.map(r => (
          <article key={r.id} className={s.row}>
            <h2><span>{r.id}</span>{r.name}</h2>
            <div><small>Assignment</small>{r.assignment || "No assignment on record"}
              {r.reference && <code>{r.reference}</code>}
            </div>
            <div><small>Last event</small>
              <strong className={s.status} data-state={r.status}>{r.status}</strong>
              {r.stage && <p>{r.stage}</p>}
            </div>
            <div className={s.time}><small>Evidence time</small>{timestamp(r.updatedAt)}
              {r.older && <p title="At the last check, this event was more than 15 minutes old."><Clock3 size={13} aria-hidden /> Older than 15 min</p>}
            </div>
            {r.blocker && <div className={s.blocker}><AlertTriangle size={15} aria-hidden />{r.blocker}</div>}
          </article>
        ))}
      </div>
    </section>
  );
}
