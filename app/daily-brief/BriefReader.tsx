"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, ChartNoAxesCombined, ChevronDown, ClipboardCheck, ListChecks, RefreshCw, Sun, Sunrise, Sunset } from "lucide-react";
import type { BriefItem, DailyBrief } from "@/lib/dailyBrief";
import { completed, editionModel, intelligenceRows, rank, staffRoster, timestamp, workQueues } from "./model";
import s from "./brief.module.css";

const icons = [Sunrise, Sun, Sunset];

function location(row: BriefItem) {
  return [row.property, row.unit && (/^\d+[a-z]?$/i.test(row.unit) ? "Unit " + row.unit : row.unit)].filter(Boolean).join(" · ");
}

function Entry({ row }: { row: BriefItem }) {
  const warn = /blocked|overdue|urgent|critical/i.test(row.status);
  const done = completed(row.status);
  return (
    <li className={s.row}>
      <div className={s.meta}>
        {row.status && <span className={warn ? s.warn : done ? s.done : s.status}>{row.status}</span>}
        {location(row) && <strong>{location(row)}</strong>}
        {row.due && <span>{/^completed today$/i.test(row.section) ? "Completed " : "Due "}{row.due}</span>}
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
export function BriefReader({ feed, compact = false, requested, supportingReports }: {
  feed: DailyBrief; compact?: boolean; requested?: string; supportingReports?: ReactNode;
}) {
  const router = useRouter();
  const [refreshing, start] = useTransition();
  const [selection, setSelection] = useState(requested || "");
  const [step, setStep] = useState<number | null>(null);
  const { slots, stale, day, due } = editionModel(feed);
  const current = feed.editions.find(e => e.edition === selection);
  const edition = current || feed.latest;
  const choose = (value: string) => { setSelection(value); setStep(null); };
  const sections = [...(edition?.sections ?? [])].sort((a, b) => rank(a.title) - rank(b.title));
  const roster = staffRoster(sections.flatMap(section => section.items));
  const entries = roster.filter(entry => entry.row).length;
  const rows = sections.flatMap(section => section.items);
  const queues = workQueues(rows, edition?.edition.slice(0, 10) ?? "");
  const analysis = intelligenceRows(rows);
  const departments = sections.filter(section => !/^(?:staff|owner approval|pending agent work|completed today|(?:business )?intelligence|approvals|decisions)$/i.test(section.title));
  const agenda = ["Staff roll call", ...departments.map(s => s.title), "Agent Work", "Business Intelligence", "Owner Approval"];
  const workPage = departments.length + 1;
  const analysisPage = workPage + 1;
  const decisionPage = analysisPage + 1;
  const page = step === null ? null : Math.min(step, agenda.length - 1);
  function move(target: number | null) {
    setStep(target);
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
  return (
    <section className={s.panel} aria-label="Command and Staff Brief" aria-busy={refreshing}>
      <header className={s.head}>
        <div>
          <p className={s.kicker}>{compact ? "Owner update" : "Edition selector"} · Eastern time</p>
          <h2>{compact ? "Command and Staff Brief" : "Daily briefing"}</h2>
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
      {edition && queues.legacy && <small>Earlier reporting format. Only explicitly active tasks with next steps are counted. General reviews are excluded from decisions.</small>}
      {!compact && !empty && <>
        <div id="brief-agenda" className={s.controls}>
          <button type="button" onClick={() => move(page === null ? 0 : null)}>
            {page === null ? "Start briefing" : "Show full brief"}
          </button>
          <label className={s.select}>
            <span>Go to</span>
            <select aria-label="Go to briefing slide" value={page ?? ""} onChange={e => move(e.target.value === "" ? null : Number(e.target.value))}>
              <option value="">Overview</option>
              {agenda.map((name,index) => <option key={name} value={index}>{index + 1} · {name}</option>)}
            </select>
            <ChevronDown size={14} aria-hidden />
          </label>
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
      </>}
      {page === null && <details className={s.roster} open={!edition}>
        <summary>Scheduled editions · {day} ET</summary>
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
      </details>}
      {!compact && edition && (page === null || page === 0) && <details key={page === null ? "overview" : "staff"} open={page === 0} className={s.roster}>
        <summary>Staff roll call · {entries} of 14 roles reported</summary>
        <p>Reporting coverage alone does not confirm that work was completed.</p>
        <ol>{roster.map(({id, row}) => <li key={id}>
          <strong>{row?.subject || id + " · Report missing"}</strong>
          {row && <small>{row.status} · {timestamp(row.asOf)} · {row.evidence || "No evidence reference"}</small>}
        </li>)}</ol>
      </details>}
      {!compact && edition && departments.length > 0 && (page === null || (page > 0 && page < workPage)) &&
        <details key={page ?? "departments"} open={page !== null} className={s.roster}>
          <summary>Department reports · {departments.length}</summary>
          {departments.map(({title,items}, i) => (page === null || page === i + 1) &&
            <details key={title} open={page !== null} className={s.team}>
              <summary>{title} · {items.length}</summary>
              <ul className={s.group}>{items.map((row,j) => <Entry key={j} row={row} />)}</ul>
            </details>)}
        </details>}
      {edition && <div className={s.queues} key={edition.edition + (page === null ? "view" : page)}>
        {(page === null || page === workPage) && <details id="agent-work" className={s.group} open={page === workPage}>
          <summary className={s.bucket}><ListChecks size={20} aria-hidden />Agent Work <span>{queues.pending} pending · {queues.finished.length} completed</span><ChevronDown size={18} aria-hidden /></summary>
          <h3>Pending Agent Work <small>{queues.pending}</small></h3>
          {!queues.pending && <p className={s.empty}>No pending agent work listed in this edition.</p>}
          {queues.groups.map(({owner,tasks}) => <details key={owner} className={s.team} open={page === workPage}>
            <summary>{owner} · {tasks.length}{tasks.some(t => /urgent|critical|overdue|blocked/i.test(t.status)) && <span className={s.warn}> · Needs attention</span>}</summary>
            <ul>{tasks.map((row,i) => <li key={i} className={s.task}>
              <div className={s.meta}>
                <span className={/urgent|critical|overdue|blocked/i.test(row.status) ? s.warn : s.status}>{row.status}</span>
                <strong>{location(row)}</strong>
                <span>{row.due ? "Due · " + row.due : "Deadline missing"}</span>
              </div>
              <div className={s.copy}>
                <h4>{row.subject}</h4>
                <p><b>Next</b>{row.nextAction || "Confirm next action"}</p>
                <p><b>{queues.legacy ? "Context" : "Blocker"}</b>{row.detail || "Not reported"}</p>
                <small>{timestamp(row.asOf)}{row.evidence && " · " + row.evidence}</small>
              </div>
            </li>)}</ul>
          </details>)}
          <h3>Completed Today <small>{queues.finished.length}</small></h3>
          {queues.finished.length ? <ul>{queues.finished.map((row,i) => <Entry key={i} row={row} />)}</ul> :
            <p className={s.empty}>No verified completions recorded for this edition’s date.</p>}
        </details>}
        {(page === null || page === analysisPage) && <details id="business-intelligence" className={s.group} open={page === analysisPage}>
          <summary className={s.bucket}><ChartNoAxesCombined size={20} aria-hidden />Business Intelligence <span>{analysis.length}</span><ChevronDown size={18} aria-hidden /></summary>
          <p className={s.empty}>228 Reifert water alert · Only verified monthly usage above 19,000 gallons triggers the alert. Partial-month forecasts are separate.</p>
          {analysis.length ? <ul>{analysis.map((row,i) => <Entry key={i} row={row} />)}</ul> :
            <p className={s.empty}>No portfolio assessment published in this edition.</p>}
          {!historical && !requested && supportingReports}
        </details>}
        {(page === null || page === decisionPage) && <details id="owner-approval" className={s.group} open={page === decisionPage}>
          <summary className={s.bucket}><ClipboardCheck size={20} aria-hidden />Owner Approval <span>{queues.approvals.length}</span><ChevronDown size={18} aria-hidden /></summary>
          {!queues.approvals.length ? <p className={s.empty}>No decisions ready for owner approval in this edition.</p> :
            <ul>{queues.approvals.map(({row, href, inspect, amount, consequence}, i) =>
              <li key={i} className={s.decision}>
                <small>{location(row)} · {row.owner}</small>
                <h4>{row.subject}</h4>
                <p>{inspect}</p>
                <a href={href} target="_blank" rel="noopener noreferrer">Review private evidence <ArrowRight size={15} aria-hidden /></a>
                <div className={s.terms}><strong>Cost · {amount}</strong><span>Deadline · {row.due}</span></div>
                <p>{consequence}</p>
                <p className={s.request}>{row.nextAction}</p>
                <small>As of {timestamp(row.asOf)}</small>
              </li>)}</ul>}
        </details>}
      </div>}
    </section>
  );
}
