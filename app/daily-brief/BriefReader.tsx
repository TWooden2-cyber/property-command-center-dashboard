"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, ChevronDown, ClipboardCheck, ListChecks, RefreshCw, Sun, Sunrise, Sunset, Zap } from "lucide-react";
import type { BriefItem, DailyBrief } from "@/lib/dailyBrief";
import { editionModel, matches, rank, staffRoster, timestamp } from "./model";
import s from "./brief.module.css";

const icons = [Sunrise, Sun, Sunset];
const filters = ["All", "Decisions", "Overdue & carryover", "Completed", "Next actions"];

function location(row: BriefItem) {
  return [row.property, row.unit && (/^\d+[a-z]?$/i.test(row.unit) ? "Unit " + row.unit : row.unit)].filter(Boolean).join(" · ");
}

function Entry({ row }: { row: BriefItem }) {
  const warn = /blocked|overdue|urgent|critical/i.test(row.status);
  const done = matches(row, "Completed");
  return (
    <li className={s.row}>
      <div className={s.meta}>
        {row.status && <span className={warn ? s.warn : done ? s.done : s.status}>{row.status}</span>}
        {location(row) && <strong>{location(row)}</strong>}
        {row.due && <span>Due {row.due}</span>}
      </div>
      <div className={s.copy}>
        <h4>{row.subject}</h4>
        {row.detail && <p>{row.detail}</p>}
        {row.nextAction && <p><b>Next</b> {row.nextAction}</p>}
        <small>{[row.owner, row.asOf && "As of " + timestamp(row.asOf), row.evidence].filter(Boolean).join(" · ")}</small>
      </div>
    </li>
  );
}

export function BriefSection({ title, rows, id }: { title: string; rows: BriefItem[]; id?: string }) {
  return <section id={id} className={s.group}>
    <h3><ListChecks size={19} aria-hidden />{title} <small>{rows.length}</small></h3>
    <ul>{rows.map((row, j) => <Entry row={row} key={j} />)}</ul>
  </section>;
}
export function BriefReader({ feed, compact = false, requested }: {
  feed: DailyBrief; compact?: boolean; requested?: string;
}) {
  const router = useRouter();
  const [refreshing, start] = useTransition();
  const [selection, setSelection] = useState(requested || "");
  const [step, setStep] = useState<number | null>(null);
  const [filter, setFilter] = useState("All");
  const { slots, stale, day, due } = editionModel(feed);
  const current = feed.editions.find(e => e.edition === selection);
  const edition = current || feed.latest;
  const choose = (value: string) => { setSelection(value); setFilter("All"); setStep(null); };
  const sections = [...(edition?.sections ?? [])].sort((a, b) => rank(a.title) - rank(b.title));
  const roster = staffRoster(sections.flatMap(section => section.items));
  const entries = roster.filter(entry => entry.row).length;
  const departments = sections.filter(section => section.title.toLowerCase() !== "staff");
  const items = departments.flatMap(section => section.items);
  const visible = departments.map(section => ({
    ...section, items: section.items.filter(item => matches(item, filter))
  })).filter(section => section.items.length);
  const decisions = items.filter(row => matches(row, "Decisions"));
  const actions = items.filter(row => row.nextAction);
  const command = roster[0].row;
  const agenda = ["Command Center", "Staff roll call", ...departments.map(section => section.title), "Owner guidance & follow-up"];
  const page = step === null ? null : Math.min(step, agenda.length - 1);
  function move(target: number | null) {
    setStep(target);
    setFilter("All");
    document.getElementById("brief-agenda")?.scrollIntoView({ block: "start" });
  }
  const historical = !!edition && edition.edition !== feed.latest?.edition;
  const warning = feed.state === "unavailable" ? "Brief source unavailable. Publication times could not be verified."
    : !edition ? "No published brief is available yet."
    : selection && !current ? "This edition is unavailable. Showing the latest available brief."
    : historical ? "Viewing an earlier edition. Check the latest before acting."
    : stale && feed.source === "snapshot" ? "This saved copy predates the " + due + " ET edition."
    : stale ? "The " + due + " ET edition is missing. Showing the previous report."
    : "";
  const empty = !edition && !compact;
  const spotlight = [
    { name: "Calendar", icon: CalendarDays, item: sections.find(section => rank(section.title) === 0)?.items[0] },
    { name: "Utilities", icon: Zap, item: sections.find(section => rank(section.title) === 1)?.items[0] },
    { name: "Decisions", icon: ClipboardCheck, item: items.find(item => matches(item, "Decisions")) }
  ];
  return (
    <section className={s.panel} aria-label="Command and Staff Brief" aria-busy={refreshing}>
      <header className={s.head}>
        <div>
          <p className={s.kicker}>{compact ? "Owner update" : "Edition selector"} · Eastern time</p>
          <h2>{compact ? "Command and Staff Brief" : "Today’s editions"}</h2>
        </div>
        <div className={s.actions}>
          <button type="button" disabled={refreshing} onClick={() => start(() => router.refresh())}>
            <RefreshCw size={15} aria-hidden />{refreshing ? "Checking…" : "Refresh"}
          </button>
          {compact && <Link prefetch={false} href={{ pathname: "/daily-brief", query: current ? { edition: current.edition } : {} }}>
            Full brief <ArrowRight size={17} aria-hidden />
          </Link>}
        </div>
      </header>
      <div className={s.editions} role="group" aria-label={"Scheduled editions for " + day + " Eastern"}>
        {slots.map(({ key, name, time, state }, i) => {
          const Icon = icons[i];
          return (
            <button key={key} type="button" aria-pressed={edition?.edition === key} disabled={state !== "Available"} onClick={() => choose(key)}>
              <Icon size={21} aria-hidden />
              <span><strong>{name}</strong><small>{time}</small></span>
              <small className={state === "Missing" ? s.warn : ""}>{state}</small>
            </button>
          );
        })}
      </div>
      <div className={s.bar}>
        <div role="status">
          {edition && <strong>{feed.source === "snapshot" ? "Saved copy" : historical ? "Earlier" : "Latest"} · {edition.edition} ET</strong>}
          <small>{edition && <>Last entry {timestamp(edition.publishedAt)} · </>}Checked {timestamp(feed.checkedAt)}</small>
        </div>
        {!!feed.latest && (
          <label className={s.select}>
            <span>Edition</span>
            <select aria-label="Select a published edition" value={current?.edition || ""} onChange={e => choose(e.target.value)}>
              <option value="">Latest available</option>
              {feed.editions.map(e => <option key={e.edition} value={e.edition}>{e.edition} ET</option>)}
            </select>
            <ChevronDown size={14} aria-hidden />
          </label>
        )}
      </div>
      {feed.source === "snapshot" && <p role="status" className={s.alert}>Saved edition only. {feed.issue || "Live updates are unavailable."} Changes since this edition are unverified.</p>}
      {warning && <p className={s.alert}>{warning} {feed.state === "unavailable" && feed.issue}</p>}
      {compact && edition && <p className={s.summary}>
        <strong>{entries} of 14 roles reported</strong>
        <span>{decisions.length} items for review</span>
        <span>{items.filter(item => matches(item, "Overdue & carryover")).length} overdue or carried over</span>
      </p>}
      {compact && edition && <div className={s.preview}>
        {spotlight.map(({ name, icon: Icon, item }) => <div key={name}>
          <b><Icon size={15} aria-hidden />{name}</b>
          <p>{item ? [location(item), item.subject || item.detail].filter(Boolean).join(" · ") : "No entry in this edition"}</p>
          {item && <small>{[item.status, item.due].filter(Boolean).join(" · ")}</small>}
        </div>)}
      </div>}
      {!compact && !empty && <>
        <div id="brief-agenda" className={s.controls}>
          <button type="button" onClick={() => move(page === null ? 0 : null)}>
            {page === null ? "Start briefing" : "Show full brief"}
          </button>
          {page !== null && <>
            <span role="status">{page + 1} of {agenda.length} · {agenda[page]}</span>
            <div className={s.actions}>
              <button type="button" disabled={page === 0} onClick={() => move(page - 1)}><ArrowLeft size={15} aria-hidden />Previous</button>
              <button type="button" onClick={() => move(page + 1 === agenda.length ? null : page + 1)}>
                {page + 1 === agenda.length ? "Finish" : "Next"} <ArrowRight size={15} aria-hidden />
              </button>
            </div>
          </>}
        </div>
        {(page === null || page === 0) && <section className={s.open}>
          <p className={s.kicker}>01 · Command Center</p>
          <h3>Situation and key decisions</h3>
          <p>Confirm time-sensitive work, resolve exceptions and assign follow-up for this edition.</p>
          {command && <p>{command.detail || command.subject}</p>}
          <p className={s.summary}><strong>{entries} of 14 roles reported</strong>
            <span>{decisions.length} items for review</span>
            <span>{items.filter(item => matches(item, "Overdue & carryover")).length} overdue or carried over</span>
          </p>
          {decisions.length > 0 && <ul>{decisions.map((item, i) =>
            <li key={i}>{[location(item), item.subject, item.due].filter(Boolean).join(" · ")}</li>
          )}</ul>}
        </section>}
        {(page === null || page === 1) && <details key={page === null ? "overview" : "staff"} open={page === 1} className={s.roster}>
          <summary>Staff roll call · {entries} of 14 roles reported</summary>
          <ol>{roster.map(({id, row}) => <li key={id}>
            <strong>{row?.subject || id + " · Report missing"}</strong>
            {row && <>
              <span>{row.status} · {row.detail || row.nextAction}</span>
              <small>{timestamp(row.asOf)} · {row.evidence || "No evidence reference"}</small>
            </>}
          </li>)}</ol>
        </details>}
        {page === null && <div className={s.filters} role="group" aria-label="Filter brief">
          {filters.map(f => <button type="button" key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}>
            {f} <span>{items.filter(item => matches(item, f)).length}</span>
          </button>)}
        </div>}
        {page === null && filter === "All" && <nav aria-label="Brief sections" className={s.index}>
          {visible.map(({title}, i) => <a href={"#brief-" + i} key={title}>{title}</a>)}
        </nav>}
        {page === null && visible.length === 0 && <p role="status">No entries match this filter in the selected edition.</p>}
        {visible.map(({title, items: rows}, i) => (page === null || page === i + 2) && <BriefSection key={title} title={title} rows={rows} id={"brief-" + i} />)}
        {(page === agenda.length - 1 || (page === null && filter === "All")) && <section className={s.close}>
          <p className={s.kicker}>Closeout</p>
          <h3>Owner guidance and follow-up</h3>
          <p>Review open decisions in <Link prefetch={false} href="/owner-approvals">Owner Approvals</Link>. Confirm who owns each next action and when it is due.</p>
          {actions.length > 0 ? <ol>{actions.map((row, i) => <li key={i}>
            <strong>{[location(row), row.subject].filter(Boolean).join(" · ")}</strong>
            <p>{row.nextAction}</p>
            <small>{row.owner || "Owner missing"} · {row.due ? "Due " + row.due : "Deadline missing"}</small>
          </li>)}</ol> : <p>No follow-up actions recorded in this edition.</p>}
        </section>}
      </>}
    </section>
  );
}
