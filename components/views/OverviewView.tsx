"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { FolderKanban, ShieldCheck, TrendingUp } from "lucide-react";
import { SheetsSourcePanel } from "@/components/SheetsSourcePanel";
import { StatusBadge } from "@/components/StatusBadge";
import { useSheetsView } from "@/components/views/useSheetsView";
import { formatCurrency } from "@/lib/formatters";
import type { SignalTone } from "@/lib/propertyCommandCenterData";
import type { RentPeriodSummary } from "@/lib/rentPeriods";
import type { GoogleProductStatus } from "@/types/googleProducts";
import type { KpiMetric } from "@/types/sheets";

type OverviewPayload = { rentPeriods: RentPeriodSummary[]; kpis: KpiMetric[] };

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

function PeriodSummary({ period }: { period: RentPeriodSummary }) {
  const values = [
    { label: "Scheduled rent", value: period.due },
    { label: "Recorded payments", value: period.paid },
    { label: "Recorded balance", value: period.balance }
  ];
  const limit = Math.max(...values.map(x => x.value ?? 0), 1);
  return (
    <article className="chart-card">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{period.count} ledger rows</p>
          <h3>{period.label}</h3>
        </div>
        <TrendingUp size={18} aria-hidden />
      </div>
      <div className="command-chart-bars">
        {values.map(({ label, value }) => (
          <div key={label} className="command-chart-row">
            <span>{label}</span>
            <div className="bar-track">
              <div className="bar-fill" style={{ "--bar-width": Math.max(0, value ?? 0) / limit * 100 + "%" } as CSSProperties} />
            </div>
            <strong>{value === null ? "Incomplete" : formatCurrency(value)}</strong>
          </div>
        ))}
      </div>
    </article>
  );
}

export function OverviewView() {
  const { data, system, error, loading } = useSheetsView<OverviewPayload>("overview");
  const tracker = system?.source === "google-sheets-readonly" && system.dataMode === "live" ? data : null;
  const counts = tracker?.kpis.filter(item =>
    ["Open Notices", "Open Maintenance", "Critical Admin Tasks", "Mortgage Allotments Needing Setup", "Filing Prep Scheduled"].includes(item.label)
  ) ?? [];
  return (
    <div className="view-stack overview-dashboard">
      <SheetsSourcePanel system={system} error={error} loading={loading} />
      <section className="section-block">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Rent collection history</p>
            <h2>Ledger by reporting month</h2>
          </div>
          <Link href="/rent-collection" className="summary-link-button">View monthly ledger</Link>
        </div>
        <p>Each chart uses only that month’s recorded rows. See the Command and Staff Brief above for recent payments and verification gaps.</p>
        {tracker?.rentPeriods?.length ? (
          <div className="chart-grid">
            {tracker.rentPeriods.map(period => <PeriodSummary key={period.label} period={period} />)}
          </div>
        ) : <p>{loading ? "Checking available months…" : "No dated ledger records available."}</p>}
      </section>
      {counts.length ? (
        <section className="section-block">
          <h2>Historical tracker counts</h2>
          <p>These workbook counts can lag provider records. Use the dated brief for current decisions.</p>
          <div className="command-kpi-grid">{counts.map(item => <LiveKpiTile key={item.label} item={item} />)}</div>
        </section>
      ) : null}
      <OverviewDriveSnapshot />
    </div>
  );
}
