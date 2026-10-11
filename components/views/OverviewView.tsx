"use client";

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, FolderKanban, ShieldCheck, TrendingUp } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/DataState";
import { SheetsSourcePanel } from "@/components/SheetsSourcePanel";
import { StatusBadge } from "@/components/StatusBadge";
import { SectionActionRows, type SectionActionRow } from "@/components/views/SectionActionRows";
import {
  localDevelopmentFallbackAllowed
} from "@/components/views/liveSheetAdapters";
import {
  computeDashboardHealth,
  maintenanceRows,
  money,
  monthOptions,
  monthlyCashflowTrend,
  monthlyRentTrend,
  mortgageRows,
  percent,
  rentTotals,
  toneForStatus,
  yearOptions,
  type HealthStatus,
  type SignalTone
} from "@/lib/propertyCommandCenterData";
import { useSheetsView } from "@/components/views/useSheetsView";
import type { GoogleProductStatus } from "@/types/googleProducts";
import type { DashboardBlock, DashboardStatusQueueRecord, KpiMetric, OverviewData, RiskItem } from "@/types/sheets";

type OverviewPayload = OverviewData & {
  dashboardBlocks: Record<string, DashboardBlock>;
  dashboardStatusQueue: DashboardStatusQueueRecord[];
};

type Kpi = {
  label: string;
  value: string;
  helper: string;
  tone: SignalTone;
  footer: string;
};

type DriveProductPayload = {
  ok?: boolean;
  status?: GoogleProductStatus;
  error?: string;
};

type DriveProductDetails = {
  folderName?: string;
  folderId?: string;
  visibleFolderCount?: number;
  keyFoldersFound?: string[];
  missingKeyFolders?: string[];
  recentIntakeCount?: number | null;
};

const currentPeriod = {
  monthName: "May",
  year: 2026
};

function overviewKpis(): Kpi[] {
  const health = computeDashboardHealth();
  const rentRate = health.rentCollectionRate;
  const maintenanceCritical = maintenanceRows.some((row) => row.priority === "Critical" && row.status.toLowerCase() !== "complete");
  const mortgagePaidCurrent = mortgageRows.every((row) => row.currentArrears === 0 && !row.confirmationSaved.toLowerCase().includes("pending"));
  const mortgagePending = mortgageRows.some((row) => row.confirmationSaved.toLowerCase().includes("pending"));
  const noi = rentTotals.collected - health.utilityCost - health.maintenanceCost - mortgageRows.reduce((total, row) => total + row.mortgageDueMonthly, 0);
  const cashflow = rentTotals.collected - health.utilityCost - health.maintenanceCost - mortgageRows.reduce((total, row) => total + row.paidThisMonth, 0);

  return [
    {
      label: "Month Total Rent Collected",
      value: money(rentTotals.collected),
      helper: `${percent(rentRate)} of projected rent`,
      tone: rentRate >= 1 ? "green" : rentRate > 0.5 ? "yellow" : "red",
      footer: rentRate >= 1 ? "100% collected" : rentRate > 0.5 ? "Above 50%, verification needed" : "Under 50%, urgent"
    },
    {
      label: "Month Projected Rent",
      value: money(rentTotals.projected),
      helper: `${money(rentTotals.balance)} balance tracked`,
      tone: rentTotals.balance === 0 ? "green" : rentRate > 0.5 ? "yellow" : "red",
      footer: rentTotals.balance === 0 ? "No balance tracked" : "Balance remains"
    },
    {
      label: "Month Utility Cost",
      value: money(health.utilityCost),
      helper: "Electric and water total",
      tone: health.utilityCost > 550 ? "red" : "green",
      footer: health.utilityCost > 550 ? "Over $550 threshold" : "Under $550 threshold"
    },
    {
      label: "Month Maintenance Cost",
      value: money(health.maintenanceCost),
      helper: maintenanceCritical ? "Critical maintenance item open" : "No urgent issue",
      tone: health.maintenanceCost > 500 || maintenanceCritical ? "red" : "green",
      footer: maintenanceCritical ? "Urgent issue open" : "$500 or under"
    },
    {
      label: "Mortgage Payments Paid",
      value: money(mortgageRows.reduce((total, row) => total + row.paidThisMonth, 0)),
      helper: "Posting confirmation status tracked",
      tone: mortgagePaidCurrent ? "green" : mortgagePending ? "yellow" : "red",
      footer: mortgagePending ? "Confirmation pending" : mortgagePaidCurrent ? "Paid/current" : "Arrears or unpaid"
    },
    {
      label: "NOI",
      value: money(noi),
      helper: "Rent collected minus operating costs and mortgage due",
      tone: noi > 500 ? "green" : noi >= 0 ? "yellow" : "red",
      footer: noi > 0 ? "Positive" : noi === 0 ? "Near break-even" : "Negative"
    },
    {
      label: "Month Cashflow",
      value: money(cashflow),
      helper: "Includes actual mortgage payments paid this month",
      tone: cashflow > 500 ? "green" : cashflow >= 0 ? "yellow" : "red",
      footer: cashflow > 0 ? "Positive" : cashflow === 0 ? "Near break-even" : "Negative"
    }
  ];
}

function KpiTile({ item }: { item: Kpi }) {
  return (
    <article className={`kpi-card status-strip ${item.tone}`}>
      <span>{item.label}</span>
      <strong>{item.value}</strong>
      <small>{item.helper}</small>
      <footer>{item.footer}</footer>
    </article>
  );
}

function HealthCard({ label, status, explanation }: { label: string; status: HealthStatus; explanation: string }) {
  return (
    <article className={`health-card health-${toneForStatus(status)}`}>
      <div>
        <span>{label}</span>
        <strong>{status}</strong>
      </div>
      <p>{explanation}</p>
    </article>
  );
}

function Section({
  eyebrow,
  title,
  children,
  icon
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <section className="section-block">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
        </div>
        {icon}
      </div>
      {children}
    </section>
  );
}

function FilterBar({
  month,
  year,
  onMonthChange,
  onYearChange
}: {
  month: string;
  year: number;
  onMonthChange: (value: string) => void;
  onYearChange: (value: number) => void;
}) {
  return (
    <section className="command-filter-bar">
      <div className="dashboard-updated">
        <span>Display period</span>
        <strong>{month} {year}</strong>
      </div>
      <label>
        <span>Month</span>
        <select value={month} onChange={(event) => onMonthChange(event.target.value)}>
          {monthOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Year</span>
        <select value={year} onChange={(event) => onYearChange(Number(event.target.value))}>
          {yearOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}

function toneFromRisk(tone?: KpiMetric["tone"]): SignalTone {
  if (tone === "Critical" || tone === "High" || tone === "Watch") return tone === "Watch" ? "yellow" : "red";
  return "green";
}

function LiveKpiTile({ item }: { item: KpiMetric }) {
  const tone = toneFromRisk(item.tone);
  return (
    <article className={`kpi-card command-kpi kpi-${tone}`}>
      <span>{item.label}</span>
      <strong>{item.value}</strong>
      <p>{item.helper ?? "Live Google Sheets metric"}</p>
      <footer>{item.tone ?? "Live"}</footer>
    </article>
  );
}

function LiveRiskGrid({ risks }: { risks: RiskItem[] }) {
  if (!risks.length) return null;

  return (
    <section className="health-grid">
      {risks.map((risk) => (
        <article key={risk.label} className={`health-card health-${toneFromRisk(risk.level)}`}>
          <span>{risk.label}</span>
          <strong>{risk.level}</strong>
          <p>{risk.summary}</p>
        </article>
      ))}
    </section>
  );
}

function parseMoney(value: string) {
  const numeric = Number(value.replace(/[^0-9.-]/g, ""));
  return Number.isFinite(numeric) ? numeric : Number.NaN;
}

function LiveMoneyChart({ kpis }: { kpis: KpiMetric[] }) {
  const moneyRows = kpis
    .map((item) => ({ label: item.label, value: parseMoney(item.value), helper: item.helper }))
    .filter((item) => Number.isFinite(item.value) && item.value > 0)
    .slice(0, 6);
  const max = Math.max(...moneyRows.map((item) => item.value), 1);

  if (!moneyRows.length) return null;

  return (
    <section className="chart-card">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Current Money Picture</p>
          <h2>Live refresh totals</h2>
        </div>
        <TrendingUp size={18} aria-hidden />
      </div>
      <div className="command-chart-bars">
        {moneyRows.map((row) => (
          <div key={row.label} className="command-chart-row">
            <span>{row.label}</span>
            <div className="bar-track">
              <div className="bar-fill" style={{ "--bar-width": `${Math.max((row.value / max) * 100, 4)}%` } as CSSProperties} />
            </div>
            <strong>{money(row.value)}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function statusQueueOpen(row: DashboardStatusQueueRecord) {
  const status = `${row.currentStatus} ${row.ownerDecision}`.toLowerCase();
  return !["complete", "completed", "closed", "resolved", "approved and complete"].some((term) => status.includes(term));
}

function DashboardStatusQueuePanel({ rows }: { rows: DashboardStatusQueueRecord[] }) {
  const activeRows = rows.filter(statusQueueOpen);
  const approvalRows = activeRows.filter((row) => row.approvalNeeded.toLowerCase().includes("yes") || row.currentStatus.toLowerCase().includes("owner"));
  const highPriorityRows = activeRows.filter((row) => ["high", "critical", "emergency"].some((term) => row.priority.toLowerCase().includes(term)));
  const columns: DataTableColumn<DashboardStatusQueueRecord>[] = [
    { key: "priority", header: "Priority", render: (row) => <StatusBadge label={row.priority} /> },
    { key: "lane", header: "Agent Lane", render: (row) => row.agentLane || "Unassigned" },
    { key: "item", header: "Status Item", render: (row) => row.statusItem || row.statusId },
    { key: "status", header: "Current Status", render: (row) => <StatusBadge label={row.currentStatus} /> },
    { key: "needed", header: "What Needs To Happen", render: (row) => row.whatNeedsToHappen || "Review PMOS queue item" },
    { key: "due", header: "Due / Follow-Up", render: (row) => row.dueFollowUp || row.nextCheck || "Not set" }
  ];

  return (
    <section className="section-block dashboard-status-queue-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Agent Workflow Status</p>
          <h2>PMOS Status Queue</h2>
        </div>
        <StatusBadge label={`${activeRows.length} active`} />
      </div>
      <div className="cause-grid dashboard-status-summary-grid">
        <article>
          <AlertTriangle size={17} aria-hidden />
          <p>{approvalRows.length} item{approvalRows.length === 1 ? "" : "s"} need owner review before the agents can take the next action.</p>
        </article>
        <article>
          <ShieldCheck size={17} aria-hidden />
          <p>{highPriorityRows.length} high-priority item{highPriorityRows.length === 1 ? "" : "s"} are waiting in the workflow queue.</p>
        </article>
        <article>
          <FolderKanban size={17} aria-hidden />
          <p>Agents update this queue first. Approved tasks then update the real PMOS system.</p>
        </article>
      </div>
      {activeRows.length ? (
        <DataTable rows={activeRows} columns={columns} />
      ) : (
        <EmptyState title="No active PMOS status queue items." message="The Dashboard Status Queue tab is connected, but no open owner review items are currently listed." />
      )}
    </section>
  );
}

function LiveBlufBrief({ data }: { data?: OverviewPayload }) {
  const risks = data?.risks ?? [];
  const warnings = data?.warnings ?? [];
  const ownerDecision = data?.ownerDecision || "No owner decision is currently flagged in the live refresh packet.";
  const activeRisks = risks.filter((risk) => risk.level !== "Stable" && risk.level !== "Normal");
  const bluf = ownerDecision === "None"
    ? "PMOS is operational. The live workbook is connected, and section details should be reviewed in their tabs instead of the owner overview."
    : ownerDecision;

  return (
    <section className="section-block">
      <div className="section-heading">
        <div>
          <p className="eyebrow">BLUF</p>
          <h2>Owner command summary</h2>
        </div>
        <StatusBadge label={activeRisks.length ? "Review" : "Stable"} />
      </div>
      <div className="cause-grid">
        <article>
          <CheckCircle2 size={17} aria-hidden />
          <p>{bluf}</p>
        </article>
        <article>
          <AlertTriangle size={17} aria-hidden />
          <p>
            {activeRisks.length
              ? `${activeRisks.length} section signal${activeRisks.length === 1 ? "" : "s"} need review. The detailed work belongs in each section tab.`
              : "No critical owner-level risk is flagged by the current refresh packet."}
          </p>
        </article>
        <article>
          <FolderKanban size={17} aria-hidden />
          <p>
            {warnings.length
              ? warnings.slice(0, 2).join(" ")
              : "The old tracker remains a backup. The refresh workbook is the current data packet for this portal."}
          </p>
        </article>
      </div>
    </section>
  );
}

function findKpi(kpis: KpiMetric[], label: string) {
  return kpis.find((item) => item.label.toLowerCase() === label.toLowerCase())?.value ?? "not reported";
}

function openSignal(value: string) {
  const numeric = Number(value.replace(/[^0-9.-]/g, ""));
  return Number.isFinite(numeric) && numeric > 0;
}

function buildCommandStaffRows(data?: OverviewPayload): SectionActionRow[] {
  const kpis = data?.kpis ?? [];
  const scheduledRent = findKpi(kpis, "Scheduled Rent");
  const rentCollected = findKpi(kpis, "Rent Collected");
  const outstandingRent = findKpi(kpis, "Outstanding Rent");
  const openMaintenance = findKpi(kpis, "Open Maintenance");
  const openNotices = findKpi(kpis, "Open Notices");
  const netCashFlow = findKpi(kpis, "Net Cash Flow");
  const maintenanceOpen = openSignal(openMaintenance);
  const noticesOpen = openSignal(openNotices);
  const rentOutstanding = openSignal(outstandingRent);
  const permissionWarning = (data?.warnings ?? []).find((warning) => warning.toLowerCase().includes("permission"));

  return [
    {
      title: "Rent Collection",
      bluf: rentOutstanding
        ? `${outstandingRent} is still open against ${scheduledRent} scheduled rent; ${rentCollected} is currently collected.`
        : `Rent is showing collected at ${rentCollected} against ${scheduledRent} scheduled.`,
      issue: "The owner view needs tenant-level collection risk, not just one rent total.",
      systemicIssue: "RentRedi, Section 8, UPMC, Marcus-account deposits, and manual postings can land in different places before PMOS reconciles them.",
      recourse: "Use the Rent Collection tab for tenant-by-tenant bars, paid amount, open balance, outside-account payments, and refresh proof.",
      tone: rentOutstanding ? "red" : "green"
    },
    {
      title: "Maintenance",
      bluf: maintenanceOpen
        ? `${openMaintenance} maintenance signal${openMaintenance === "1" ? "" : "s"} need tracking; Unit 2 remains the active proof-heavy item.`
        : "No open maintenance count is flagged at the owner level.",
      issue: "Maintenance cannot close until appointment result, vendor scope, approval, cost, photos, and completion proof are clear.",
      systemicIssue: "Vendor scope, tenant access, Latchel messages, and PMOS proof folders are separate sources unless the refresh packet ties them together.",
      recourse: "Use the Maintenance tab to track appointment window, vendor, scope, estimate, approval status, completion proof, and next owner trigger.",
      tone: maintenanceOpen ? "yellow" : "green"
    },
    {
      title: "Utilities",
      bluf: "Utilities stay in payment-timing review until current balances, due dates, usage, and monthly spend are verified.",
      issue: "Utility balances can look inflated if account balances are mistaken for this month's expense.",
      systemicIssue: "Bills, late notices, autopay notices, and usage history arrive through separate utility emails and portals.",
      recourse: "Use the Utilities tab for account rows, twelve-month usage bars, due dates, and whether tomorrow's utility payment closes the remaining owner approval.",
      tone: "yellow"
    },
    {
      title: "Legal / Notices",
      bluf: noticesOpen
        ? `${openNotices} notice/legal signal${openNotices === "1" ? "" : "s"} need review before any notice or filing action.`
        : "No active eviction filing is verified at the owner level.",
      issue: "The legal picture must distinguish unpaid rent, legal move-out, old notices, proof gaps, and active filings.",
      systemicIssue: "Old tracker rows were stale, so legal has to be rebuilt from current rent, email, and proof links.",
      recourse: "Use Notices / Evictions for who has a 10-day notice, who should get one, who has legal started, and links to notice proof.",
      tone: noticesOpen ? "red" : "green"
    },
    {
      title: "Mortgage / Allotments",
      bluf: "Mortgage status is a cash-control line: confirm posted payments, remaining balance, and allotment setup before calling it done.",
      issue: "Payment accepted does not always equal lender-posted or arrears-cured.",
      systemicIssue: "Mortgage proof lives across lender confirmations, bank records, allotment status, and PMOS tracker notes.",
      recourse: "Use Mortgage / Allotments to verify posted payments, next due date, remaining arrears, and military-paycheck allotment readiness.",
      tone: "yellow"
    },
    {
      title: "Owner Decisions",
      bluf: data?.ownerDecision && data.ownerDecision !== "None"
        ? data.ownerDecision
        : "Owner decisions should only show items that truly need your approval, not routine routed work.",
      issue: "Noise, routed maintenance, admin notices, and proof gaps should not sit in the owner-decision lane.",
      systemicIssue: "If every operational item becomes an owner decision, the command view stops helping you prioritize.",
      recourse: "Use Owner Approvals only for payment timing, approval gates, amount verification, and high-risk calls that cannot proceed without you.",
      tone: data?.ownerDecision && data.ownerDecision !== "None" ? "yellow" : "green"
    },
    {
      title: "Calendar / Follow-Ups",
      bluf: "Follow-ups should carry the five Ws: who, what, when, where, and why, with sensitive case facts kept in PMOS when needed.",
      issue: "Appointments and due dates can be missed if they are only buried in texts or emails.",
      systemicIssue: "Google Voice, Gmail, Latchel, utilities, and PMOS all create follow-up signals.",
      recourse: "Use Calendar / Follow-Ups for due dates, maintenance monitors, utility payment reminders, and owner-triggered callbacks.",
      tone: "yellow"
    },
    {
      title: "Admin / Data Control",
      bluf: permissionWarning
        ? "A Google Sheets permission warning still needs cleanup, even though the portal is reading the refresh data."
        : "GitHub is restored as the source of truth and the refresh workbook is the current data packet.",
      issue: "The old local dashboard source drifted away from GitHub, which caused the restored portal to lose layout work.",
      systemicIssue: "OneDrive/local-only source is fragile. GitHub needs to hold the portal, and Drive/Sheets need to hold PMOS operating data.",
      recourse: "Keep GitHub as the dashboard source, Drive/Sheets as the PMOS backup packet, and archive old dashboards only after the new portal is visually verified.",
      tone: permissionWarning ? "red" : "green"
    }
  ];
}

function CommandStaffBrief({ data }: { data?: OverviewPayload }) {
  return (
    <SectionActionRows
      eyebrow="Command and Staff Brief"
      title="Section-by-section owner briefing"
      rows={buildCommandStaffRows(data)}
    />
  );
}

function driveDetails(status?: GoogleProductStatus | null): DriveProductDetails {
  return (status?.details ?? {}) as DriveProductDetails;
}

function OverviewDriveSnapshot() {
  const [driveStatus, setDriveStatus] = useState<GoogleProductStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function loadDriveStatus() {
      try {
        const response = await fetch("/api/google/drive/status", { cache: "no-store" });
        const payload = (await response.json()) as DriveProductPayload;
        if (!mounted) return;
        setDriveStatus(payload.status ?? null);
        setError(response.ok ? null : payload.error || payload.status?.message || "Drive status could not be loaded.");
      } catch (requestError) {
        if (!mounted) return;
        setError(requestError instanceof Error ? requestError.message : "Drive status could not be loaded.");
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadDriveStatus();

    return () => {
      mounted = false;
    };
  }, []);

  const details = driveDetails(driveStatus);
  const connected = Boolean(driveStatus?.connected);
  const foundFolders = details.keyFoldersFound || [];
  const missingFolders = details.missingKeyFolders || [];
  const visibleFolderCount = typeof details.visibleFolderCount === "number" ? details.visibleFolderCount : null;
  const recentIntakeCount = typeof details.recentIntakeCount === "number" ? details.recentIntakeCount : null;
  const metrics: Array<{ label: string; value: string; helper: string; tone: SignalTone }> = [
    {
      label: "Drive Status",
      value: loading ? "Checking" : connected ? "Live" : "Review",
      helper: driveStatus?.mode || "Read-only metadata",
      tone: connected ? "green" : error ? "red" : "yellow"
    },
    {
      label: "Visible Folders",
      value: visibleFolderCount === null ? "N/A" : String(visibleFolderCount),
      helper: details.folderName || "Root folder",
      tone: connected ? "green" : "yellow"
    },
    {
      label: "Key Folders",
      value: String(foundFolders.length),
      helper: "Matched in Drive root",
      tone: foundFolders.length ? "green" : connected ? "yellow" : "red"
    },
    {
      label: "Missing / Review",
      value: String(missingFolders.length),
      helper: "Future owner-approved package",
      tone: missingFolders.length ? "yellow" : "green"
    },
    {
      label: "Intake Queue",
      value: recentIntakeCount === null ? "N/A" : String(recentIntakeCount),
      helper: "Intake folder children",
      tone: recentIntakeCount && recentIntakeCount > 0 ? "yellow" : "green"
    }
  ];

  return (
    <section className={`overview-drive-snapshot ${connected ? "connected" : "needs-review"}`}>
      <div className="overview-drive-copy">
        <div className="panel-icon">
          <FolderKanban size={20} aria-hidden />
        </div>
        <div>
          <p className="eyebrow">Google Drive System</p>
          <h2>{loading ? "Checking Drive folder health" : connected ? "Drive proof folders are visible" : "Drive proof folders need review"}</h2>
          <p>
            {loading
              ? "Checking read-only Drive metadata."
              : connected
                ? driveStatus?.message || "Google Drive read-only metadata connection verified."
                : error || driveStatus?.message || "Google Drive read-only metadata is not connected."}
          </p>
          <div className="hero-source-strip">
            <span>{connected ? "Production read-only live" : "Connection review"}</span>
            <span>{details.folderName || "Root folder not verified"}</span>
            <span>No Drive writes</span>
          </div>
        </div>
      </div>
      <div className="overview-drive-metrics">
        {metrics.map((metric) => (
          <article key={metric.label} className={`status-strip ${metric.tone}`}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.helper}</small>
          </article>
        ))}
      </div>
      <div className="overview-drive-actions">
        <StatusBadge label={connected ? "Read-only verified" : "Reconnect review"} />
        <Link href="/drive-update-center" className="summary-link-button">
          Open Drive System
        </Link>
        {!connected ? (
          <Link href="/google-connection-center" className="summary-link-button secondary">
            Open Connection Center
          </Link>
        ) : (
          <span><ShieldCheck size={16} aria-hidden /> Writes blocked</span>
        )}
      </div>
    </section>
  );
}

function ComparisonChart({ title, projected, collected }: { title: string; projected: number; collected: number }) {
  const max = Math.max(projected, collected, 1);
  const bars = [
    { label: "Projected", value: projected },
    { label: "Collected", value: collected }
  ];

  return (
    <section className="chart-card">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Chart</p>
          <h2>{title}</h2>
        </div>
        <TrendingUp size={18} aria-hidden />
      </div>
      <div className="command-chart-bars">
        {bars.map((bar) => (
          <div key={bar.label} className="command-chart-row">
            <span>{bar.label}</span>
            <div className="bar-track">
              <div className="bar-fill" style={{ "--bar-width": `${Math.max((bar.value / max) * 100, 4)}%` } as CSSProperties} />
            </div>
            <strong>{money(bar.value)}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function YearTrendChart() {
  const projected = monthlyRentTrend.reduce((total, item) => total + item.projected, 0);
  const collected = monthlyRentTrend.reduce((total, item) => total + item.collected, 0);

  return <ComparisonChart title="Year Paid vs Projected" projected={projected} collected={collected} />;
}

function MonthlyCashflowTrendChart() {
  const maxMagnitude = Math.max(...monthlyCashflowTrend.flatMap((row) => [Math.abs(row.cashflow), Math.abs(row.noi)]), 1);
  const points = monthlyCashflowTrend.map((row, index) => {
    const x = monthlyCashflowTrend.length === 1 ? 50 : (index / (monthlyCashflowTrend.length - 1)) * 100;
    const y = 100 - ((row.noi + maxMagnitude) / (maxMagnitude * 2)) * 100;
    return `${x},${y}`;
  });

  return (
    <Section eyebrow="Cashflow Charts" title="Monthly Cashflow Trend" icon={<TrendingUp size={20} aria-hidden />}>
      <div className="cashflow-trend-card">
        <div className="cashflow-chart-area" aria-label="Monthly cashflow bar chart with NOI line trend">
          <svg className="cashflow-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <polyline points={points.join(" ")} />
          </svg>
          {monthlyCashflowTrend.map((row) => {
            const positive = row.cashflow >= 0;
            const barHeight = Math.max((Math.abs(row.cashflow) / maxMagnitude) * 48, 4);
            return (
              <div key={row.month} className="cashflow-month">
                <div className="cashflow-bar-stage">
                  <span
                    className={positive ? "cashflow-bar positive" : "cashflow-bar negative"}
                    style={{ "--bar-height": `${barHeight}%` } as CSSProperties}
                  />
                </div>
                <strong>{row.month.replace(" 2026", "")}</strong>
              </div>
            );
          })}
        </div>
        <div className="cashflow-trend-legend">
          <span><i className="legend-bar" /> Monthly cashflow bar</span>
          <span><i className="legend-line" /> NOI line</span>
        </div>
        <div className="cashflow-detail-grid">
          {monthlyCashflowTrend.map((row) => (
            <article key={row.month} className={row.cashflow >= 0 ? "cashflow-detail positive" : "cashflow-detail negative"}>
              <span>{row.month}</span>
              <strong>{money(row.cashflow)}</strong>
              <dl>
                <div><dt>Projected</dt><dd>{money(row.projectedRent)}</dd></div>
                <div><dt>Collected</dt><dd>{money(row.rentCollected)}</dd></div>
                <div><dt>Utilities</dt><dd>{money(row.utilities)}</dd></div>
                <div><dt>Maintenance</dt><dd>{money(row.maintenance)}</dd></div>
                <div><dt>Mortgage Paid</dt><dd>{money(row.mortgagePaid)}</dd></div>
                <div><dt>NOI</dt><dd>{money(row.noi)}</dd></div>
              </dl>
            </article>
          ))}
        </div>
        <p className="cashflow-chart-note">Cashflow is based on dashboard data currently loaded in the operation center.</p>
      </div>
    </Section>
  );
}

export function OverviewView() {
  const [selectedMonth, setSelectedMonth] = useState(currentPeriod.monthName);
  const [selectedYear, setSelectedYear] = useState(currentPeriod.year);
  const { data, system, error, loading } = useSheetsView<OverviewPayload>("overview");
  const health = useMemo(() => computeDashboardHealth(), []);
  const kpis = useMemo(() => overviewKpis(), []);
  const hasPeriodData = selectedMonth === currentPeriod.monthName && selectedYear === currentPeriod.year;
  const isLive = system?.source === "google-sheets-readonly" && system.dataMode === "live";
  const dataSourceLabel = isLive ? "Live Google Sheets" : "Live data unavailable";
  const lastRefreshLabel = system?.lastSuccessfulRefresh ? new Date(system.lastSuccessfulRefresh).toLocaleString() : "Not available";
  const showLocalDevelopmentDashboard = localDevelopmentFallbackAllowed && !isLive;

  return (
    <div className="view-stack overview-dashboard">
      {showLocalDevelopmentDashboard ? <FilterBar month={selectedMonth} year={selectedYear} onMonthChange={setSelectedMonth} onYearChange={setSelectedYear} /> : null}
      <SheetsSourcePanel system={system} error={error} loading={loading} />
      <OverviewDriveSnapshot />

      {!hasPeriodData && showLocalDevelopmentDashboard ? (
        <EmptyState title="No data available for this period." message="Choose May 2026 to view the current operation center dashboard." />
      ) : (
        <>
          <section className="command-health-hero">
            <div>
              <p className="eyebrow">{dataSourceLabel}</p>
              <h2>{isLive ? "Live Google Sheets dashboard" : "Live Google Sheets data unavailable"}</h2>
              <p>
                {isLive
                  ? "Current status is read from the PMOS refresh workbook. Detailed operational work lives inside each section page."
                  : "The production dashboard does not display sample or local static data when live Google Sheets is unavailable."}
              </p>
              <div className="hero-source-strip">
                <span>{dataSourceLabel}</span>
                <span>Last refreshed: {lastRefreshLabel}</span>
                <span>Status dashboard</span>
              </div>
            </div>
            {showLocalDevelopmentDashboard ? (
              <div className={`health-score health-${toneForStatus(health.overallHealth)}`}>
                <span>Health score</span>
                <strong>{health.overallHealth}</strong>
                <small>{percent(health.rentCollectionRate)} rent collected</small>
              </div>
            ) : null}
          </section>

          <section className="command-kpi-grid">
            {isLive && data?.kpis?.length ? data.kpis.map((item) => <LiveKpiTile key={item.label} item={item} />) : showLocalDevelopmentDashboard ? kpis.map((item) => <KpiTile key={item.label} item={item} />) : null}
          </section>

          <LiveBlufBrief data={data ?? undefined} />
          <DashboardStatusQueuePanel rows={data?.dashboardStatusQueue ?? []} />
          <CommandStaffBrief data={data ?? undefined} />

          {isLive ? <LiveMoneyChart kpis={data?.kpis ?? []} /> : null}

          {isLive && data?.risks?.length ? (
            <LiveRiskGrid risks={data.risks} />
          ) : showLocalDevelopmentDashboard ? (
            <section className="health-grid">
              {health.signals.map((signal) => (
                <HealthCard key={signal.label} label={signal.label} status={signal.status} explanation={signal.explanation} />
              ))}
            </section>
          ) : null}

          {showLocalDevelopmentDashboard ? (
            <Section eyebrow="Cause of increase/decrease" title="Why totals changed" icon={<AlertTriangle size={20} aria-hidden />}>
              <div className="cause-grid">
                {health.causes.map((cause) => (
                  <article key={cause}>
                    <CheckCircle2 size={17} aria-hidden />
                    <p>{cause}</p>
                  </article>
                ))}
              </div>
            </Section>
          ) : null}

          {showLocalDevelopmentDashboard ? (
            <>
              <div className="chart-grid">
                <ComparisonChart title="Month Paid vs Projected" projected={rentTotals.projected} collected={rentTotals.collected} />
                <YearTrendChart />
              </div>

              <MonthlyCashflowTrendChart />
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
