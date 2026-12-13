"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { AlertTriangle, BarChart3, CheckCircle2, Search } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/DataState";
import { SectionActionRows, type SectionActionRow } from "@/components/views/SectionActionRows";
import { SheetsSourcePanel, sheetSourceLabel } from "@/components/SheetsSourcePanel";
import { StatusBadge } from "@/components/StatusBadge";
import { rentRecordToCommandRow } from "@/components/views/liveSheetAdapters";
import { useSheetsView } from "@/components/views/useSheetsView";
import { rentPeriod } from "@/lib/rentPeriods";
import { formatCurrency } from "@/lib/formatters";
import {
  monthOptions,
  percent,
  yearOptions,
  type RentCollectionRow,
  type SignalTone
} from "@/lib/propertyCommandCenterData";
import type { RentRecord } from "@/types/sheets";

type RentPayload = {
  rows: RentRecord[];
};

function totalsForRows(rows: RentCollectionRow[]) {
  const sum = (selector: (row: RentCollectionRow) => number) => {
    const values = rows.map(selector).filter(Number.isFinite);
    return values.length ? values.reduce((total, value) => total + value, 0) : Number.NaN;
  };

  return {
    projected: sum((row) => row.rentDue),
    collected: sum((row) => row.paid),
    balance: sum((row) => row.balance),
    lateFees: sum((row) => row.lateFee)
  };
}

function liveMoney(value: number) {
  return formatCurrency(value);
}

function livePercent(value: number) {
  return Number.isFinite(value) ? percent(value) : "Live value unavailable";
}

type RentFilter = {
  month: string;
  year: number;
  property: string;
  unit: string;
  status: string;
  paymentState: string;
  reminder: string;
  balanceOnly: boolean;
  section8Only: boolean;
  ledgerConflictOnly: boolean;
  search: string;
};

const defaultFilters: RentFilter = {
  month: new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "America/New_York" }).format(new Date()),
  year: Number(new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: "America/New_York" }).format(new Date())),
  property: "All",
  unit: "All",
  status: "All",
  paymentState: "All",
  reminder: "All",
  balanceOnly: false,
  section8Only: false,
  ledgerConflictOnly: false,
  search: ""
};

function classifyPaymentState(row: RentCollectionRow) {
  const status = row.status.toLowerCase();

  if (status.includes("verification") || status.includes("discrepancy") || status.includes("conflict") || status.includes("upmc")) {
    return "Verification Needed";
  }
  if (row.balance <= 0) {
    return "Paid";
  }
  if (row.paid > 0) {
    return "Partial";
  }
  return "Unpaid";
}

function verificationFlag(row: RentCollectionRow) {
  const search = `${row.status} ${row.method}`.toLowerCase();

  if (search.includes("section 8") || search.includes("hap")) {
    return "Section 8 / HAP";
  }
  if (search.includes("discrepancy") || search.includes("conflict")) {
    return "Ledger conflict";
  }
  if (search.includes("upmc")) {
    return "UPMC unresolved";
  }
  if (search.includes("verify") || search.includes("arrangement")) {
    return "Verify ledger";
  }
  return "Clear";
}

function ownerAction(row: RentCollectionRow) {
  const flag = verificationFlag(row);

  if (flag === "Ledger conflict") {
    return "Verify RentRedi ledger discrepancy.";
  }
  if (flag === "Section 8 / HAP") {
    return "Verify HAP / Section 8 payment proof.";
  }
  if (flag === "UPMC unresolved") {
    return "Verify UPMC rent allocation for this period.";
  }
  if (row.balance > 0) {
    return "Follow up remaining balance after ledger review.";
  }
  return "No owner action needed.";
}

function collectionTone(row: RentCollectionRow) {
  const monthlyRent = monthlyRentForRow(row);

  if (monthlyRent <= 0 && row.balance <= 0) {
    return "paid";
  }

  const paidRatio = monthlyRent > 0 ? Math.max(monthlyRent - row.balance, 0) / monthlyRent : 0;

  if (row.balance <= 0 || paidRatio >= 1) {
    return "paid";
  }

  if (paidRatio > 0.5) {
    return "over-half";
  }

  return "under-half";
}

function monthlyRentForRow(row: RentCollectionRow) {
  return row.rentDue;
}

function statusTone(row: RentCollectionRow): SignalTone {
  const state = classifyPaymentState(row);

  if (state === "Paid") {
    return "green";
  }
  if (state === "Verification Needed" || state === "Partial") {
    return "yellow";
  }
  return "red";
}

function RentKpiCards({ rows }: { rows: RentCollectionRow[] }) {
  const totals = totalsForRows(rows);
  const collectionRate = Number.isFinite(totals.projected) && totals.projected > 0 && Number.isFinite(totals.collected) ? totals.collected / totals.projected : Number.NaN;
  const paidUnits = rows.filter((row) => row.balance <= 0).length;
  const unitsWithBalance = rows.filter((row) => row.balance > 0).length;
  const verificationIssues = rows.filter((row) => verificationFlag(row) !== "Clear").length;
  const kpis = [
    { label: "Total Projected Rent", value: liveMoney(totals.projected), helper: "Selected ledger rows", tone: Number.isFinite(totals.projected) ? "green" as SignalTone : "yellow" as SignalTone },
    { label: "Total Rent Collected", value: liveMoney(totals.collected), helper: `${livePercent(collectionRate)} collection rate`, tone: collectionRate >= 1 ? "green" as SignalTone : "yellow" as SignalTone },
    { label: "Total Balance", value: liveMoney(totals.balance), helper: "Selected ledger period", tone: totals.balance > 0 ? "red" as SignalTone : "green" as SignalTone },
    { label: "Total Late Fees", value: liveMoney(totals.lateFees), helper: "Late fee total in ledger", tone: totals.lateFees > 0 ? "yellow" as SignalTone : "green" as SignalTone },
    { label: "Collection Rate", value: livePercent(collectionRate), helper: "Collected / projected", tone: collectionRate >= 1 ? "green" as SignalTone : collectionRate > 0.5 ? "yellow" as SignalTone : "red" as SignalTone },
    { label: "Rows Paid", value: String(paidUnits), helper: "Rows with zero balance", tone: "green" as SignalTone },
    { label: "Rows With Balance", value: String(unitsWithBalance), helper: "Needs follow-up or verification", tone: unitsWithBalance > 0 ? "red" as SignalTone : "green" as SignalTone },
    { label: "Verification Issues", value: String(verificationIssues), helper: "Ledger, HAP, UPMC, or arrangement checks", tone: verificationIssues > 0 ? "yellow" as SignalTone : "green" as SignalTone }
  ];

  return (
    <section className="rent-kpi-grid">
      {kpis.map((kpi) => (
        <article key={kpi.label} className={`rent-kpi-card queue-${kpi.tone}`}>
          <span>{kpi.label}</span>
          <strong>{kpi.value}</strong>
          <p>{kpi.helper}</p>
        </article>
      ))}
    </section>
  );
}

function RentCommandHeader({
  filters,
  onFiltersChange,
  sourceLabel
}: {
  filters: RentFilter;
  onFiltersChange: (next: RentFilter) => void;
  sourceLabel: string;
}) {
  return (
    <section className="rent-command-header">
      <div>
        <p className="eyebrow">{sourceLabel}</p>
        <h2>Ledger history · {filters.month} {filters.year}</h2>
        <p>Totals reflect only matching rows. A missing month does not establish a zero balance.</p>
        <div className="hero-source-strip">
          <span>{sourceLabel}</span>
          <span>Read-only display</span>
          <span>Ledger records for {filters.month} {filters.year}</span>
        </div>
      </div>
      <div className="rent-period-filter">
        <label>
          <span>Month</span>
          <select value={filters.month} onChange={(event) => onFiltersChange({ ...filters, month: event.target.value })}>
            {monthOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        <label>
          <span>Year</span>
          <select value={filters.year} onChange={(event) => onFiltersChange({ ...filters, year: Number(event.target.value) })}>
            {Array.from(new Set([defaultFilters.year, ...yearOptions])).map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
      </div>
    </section>
  );
}

function PaidProjectedChart({ title, projected, collected }: { title: string; projected: number; collected: number }) {
  const max = Math.max(...[projected, collected].filter(Number.isFinite), 1);
  const bars = [
    { label: "Projected", value: projected, tone: "projected" },
    { label: "Collected", value: collected, tone: "collected" }
  ];

  return (
    <section className="chart-card rent-chart-card">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Chart</p>
          <h2>{title}</h2>
        </div>
        <BarChart3 size={18} aria-hidden />
      </div>
      <div className="rent-chart-bars">
        {bars.map((bar) => (
          <div key={bar.label} className="rent-chart-row">
            <span>{bar.label}</span>
            <div className="bar-track">
              <div className={`bar-fill rent-${bar.tone}`} style={{ "--bar-width": `${Number.isFinite(bar.value) ? Math.max((bar.value / max) * 100, 4) : 4}%` } as CSSProperties} />
            </div>
            <strong>{liveMoney(bar.value)}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function BalanceByUnitChart({ rows: sourceRows }: { rows: RentCollectionRow[] }) {
  const rows = sourceRows;

  return (
    <section className="chart-card rent-chart-card">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Chart</p>
          <h2>Balance by Unit</h2>
        </div>
        <AlertTriangle size={18} aria-hidden />
      </div>
      <div className="rent-chart-bars">
        {rows.map((row) => (
          <div key={row.id} className="rent-chart-row">
            <span>{row.property} {row.unit}</span>
            <strong className="rent-owed-value">{liveMoney(row.balance)}</strong>
            <div className="bar-track">
              <div
                className={`bar-fill rent-balance rent-balance-${collectionTone(row)}`}
                style={{ "--bar-width": `${row.balance > 0 && monthlyRentForRow(row) > 0 ? Math.max(Math.min((row.balance / monthlyRentForRow(row)) * 100, 100), 4) : 4}%` } as CSSProperties}
              />
            </div>
            <strong className="rent-total-value">{liveMoney(monthlyRentForRow(row))}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function CollectionRateGauge({ rows }: { rows: RentCollectionRow[] }) {
  const totals = totalsForRows(rows);
  const rate = totals.projected ? totals.collected / totals.projected : 0;

  return (
    <section className="chart-card rent-chart-card">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Gauge</p>
          <h2>Collection Rate</h2>
        </div>
        <CheckCircle2 size={18} aria-hidden />
      </div>
      <div className="rent-rate-gauge">
        <strong>{livePercent(rate)}</strong>
        <div className="bar-track">
          <div className="bar-fill" style={{ "--bar-width": `${Number.isFinite(rate) ? Math.min(rate * 100, 100) : 4}%` } as CSSProperties} />
        </div>
        <p>Above 50%, but verification issues keep the ledger in Watch status.</p>
      </div>
    </section>
  );
}

function TenantPaymentProgress({ rows }: { rows: RentCollectionRow[] }) {
  const grouped = rows.reduce<Record<string, RentCollectionRow[]>>((acc, row) => {
    const property = row.property || "Property not set";
    acc[property] = acc[property] ?? [];
    acc[property].push(row);
    return acc;
  }, {});

  return (
    <section className="section-block">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Rental Income Progress</p>
          <h2>Tenant payment bars by property</h2>
        </div>
        <StatusBadge label={`${rows.length} tenant rows`} />
      </div>
      <div className="tenant-progress-grid">
        {Object.entries(grouped).map(([property, propertyRows]) => (
          <article key={property} className="tenant-progress-property">
            <h3>{property}</h3>
            {propertyRows.map((row) => {
              const expected = monthlyRentForRow(row) || row.rentDue;
              const paid = row.paid;
              const ratio = expected > 0 ? Math.max(Math.min(paid / expected, 1), 0) : 0;
              const tone = ratio >= 1 ? "green" : ratio <= 0.25 ? "red" : "yellow";
              return (
                <div key={row.id} className="tenant-progress-row">
                  <header>
                    <strong>{row.tenant || row.unit}</strong>
                    <span>{row.unit} · Expected {liveMoney(expected)}</span>
                  </header>
                  <div className="tenant-paid-bar" aria-label={`${row.tenant} paid ${livePercent(ratio)}`}>
                    <div className={`tenant-paid-fill ${tone}`} style={{ "--bar-width": `${Math.max(ratio * 100, paid > 0 ? 4 : 0)}%` } as CSSProperties} />
                  </div>
                  <footer>
                    <span>Paid {liveMoney(paid)}</span>
                    <span>Open {liveMoney(Math.max(expected - paid, row.balance, 0))}</span>
                    <span>{row.status}</span>
                  </footer>
                </div>
              );
            })}
          </article>
        ))}
      </div>
    </section>
  );
}

function RentCharts({ rows }: { rows: RentCollectionRow[] }) {
  const totals = totalsForRows(rows);

  return (
    <section className="rent-chart-grid">
      <PaidProjectedChart title="Selected Rows Paid vs Projected" projected={totals.projected} collected={totals.collected} />
      <BalanceByUnitChart rows={rows} />
      <CollectionRateGauge rows={rows} />
    </section>
  );
}

function buildRentActionRows(rows: RentCollectionRow[]): SectionActionRow[] {
  const openRows = rows.filter((row) => row.balance > 0 || verificationFlag(row) !== "Clear");

  if (!openRows.length) {
    return [
      {
        title: "Rent Collection",
        bluf: "No open rent collection action is showing in the current rent roll.",
        issue: "The visible tenant rows are either paid or do not require owner action.",
        systemicIssue: "No current rent follow-up gap is present in the live refresh packet.",
        recourse: "Keep this section under normal refresh review.",
        tone: "green"
      }
    ];
  }

  return openRows.map((row) => {
    const flag = verificationFlag(row);
    const expected = monthlyRentForRow(row) || row.rentDue;
    const paidRatio = expected > 0 ? row.paid / expected : 0;
    const tone: SectionActionRow["tone"] = row.balance > 0 && paidRatio <= 0.25 ? "red" : "yellow";

    return {
      title: `${row.tenant || row.unit} · ${row.unit}`,
      bluf: `${liveMoney(row.balance)} remains open or needs proof against ${liveMoney(expected)} expected for ${row.month}.`,
      issue: `${row.tenant || row.unit} shows ${liveMoney(row.paid)} paid, ${liveMoney(row.balance)} open, and status "${row.status}".`,
      systemicIssue: flag === "Clear" ? "This is a normal balance follow-up item, not a ledger classification issue." : `${flag} must be separated from true tenant nonpayment before escalation.`,
      recourse: ownerAction(row),
      tone
    };
  });
}

function RentFilters({
  filters,
  onFiltersChange,
  rows
}: {
  filters: RentFilter;
  onFiltersChange: (next: RentFilter) => void;
  rows: RentCollectionRow[];
}) {
  const propertyOptions = ["All", ...Array.from(new Set(rows.map((row) => row.property)))];
  const unitOptions = ["All", ...Array.from(new Set(rows.map((row) => row.unit)))];
  const statusOptions = ["All", ...Array.from(new Set(rows.map((row) => row.status)))];

  return (
    <section className="section-block rent-filter-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Filters</p>
          <h2>Find ledger issues fast</h2>
        </div>
        <Search size={18} aria-hidden />
      </div>
      <div className="rent-filter-grid">
        <label>
          <span>Property</span>
          <select value={filters.property} onChange={(event) => onFiltersChange({ ...filters, property: event.target.value })}>
            {propertyOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        <label>
          <span>Unit</span>
          <select value={filters.unit} onChange={(event) => onFiltersChange({ ...filters, unit: event.target.value })}>
            {unitOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        <label>
          <span>Status</span>
          <select value={filters.status} onChange={(event) => onFiltersChange({ ...filters, status: event.target.value })}>
            {statusOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        <label>
          <span>Payment State</span>
          <select value={filters.paymentState} onChange={(event) => onFiltersChange({ ...filters, paymentState: event.target.value })}>
            {["All", "Paid", "Unpaid", "Partial", "Verification Needed"].map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        <label>
          <span>Reminder Sent</span>
          <select value={filters.reminder} onChange={(event) => onFiltersChange({ ...filters, reminder: event.target.value })}>
            {["All", "Yes", "No"].map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        <label className="search-control">
          <span>Tenant Search</span>
          <input value={filters.search} onChange={(event) => onFiltersChange({ ...filters, search: event.target.value })} placeholder="Search tenant name" />
        </label>
      </div>
      <div className="rent-toggle-row">
        <label><input type="checkbox" checked={filters.balanceOnly} onChange={(event) => onFiltersChange({ ...filters, balanceOnly: event.target.checked })} /> Balance greater than zero</label>
        <label><input type="checkbox" checked={filters.section8Only} onChange={(event) => onFiltersChange({ ...filters, section8Only: event.target.checked })} /> Section 8 / HAP verification needed</label>
        <label><input type="checkbox" checked={filters.ledgerConflictOnly} onChange={(event) => onFiltersChange({ ...filters, ledgerConflictOnly: event.target.checked })} /> Ledger conflict</label>
      </div>
    </section>
  );
}

function matchesFilters(row: RentCollectionRow, filters: RentFilter) {
  const rowPeriod = rentPeriod(row.month);

  if (!rowPeriod || rowPeriod.month !== filters.month || rowPeriod.year !== filters.year) {
    return false;
  }

  if (filters.property !== "All" && row.property !== filters.property) {
    return false;
  }
  if (filters.unit !== "All" && row.unit !== filters.unit) {
    return false;
  }
  if (filters.status !== "All" && row.status !== filters.status) {
    return false;
  }
  if (filters.paymentState !== "All" && classifyPaymentState(row) !== filters.paymentState) {
    return false;
  }
  if (filters.reminder !== "All" && row.reminder !== filters.reminder) {
    return false;
  }
  if (filters.balanceOnly && row.balance <= 0) {
    return false;
  }
  if (filters.section8Only && verificationFlag(row) !== "Section 8 / HAP") {
    return false;
  }
  if (filters.ledgerConflictOnly && verificationFlag(row) !== "Ledger conflict") {
    return false;
  }
  if (filters.search && !row.tenant.toLowerCase().includes(filters.search.toLowerCase())) {
    return false;
  }
  return true;
}

const columns: DataTableColumn<RentCollectionRow>[] = [
  { key: "month", header: "Month", render: (row) => row.month },
  { key: "property", header: "Property", render: (row) => row.property },
  { key: "unit", header: "Unit", render: (row) => row.unit },
  { key: "tenant", header: "Tenant Name", render: (row) => row.tenant },
  { key: "rentDue", header: "Rent Due", render: (row) => liveMoney(row.rentDue), className: "numeric" },
  { key: "paid", header: "Amount Paid", render: (row) => liveMoney(row.paid), className: "numeric" },
  { key: "balance", header: "Balance", render: (row) => liveMoney(row.balance), className: "numeric" },
  { key: "dueDate", header: "Due Date", render: (row) => row.dueDate || "Not recorded" },
  { key: "datePaid", header: "Date Paid", render: (row) => row.datePaid || "Not recorded" },
  { key: "method", header: "Payment Method", render: (row) => row.method || "Not set" },
  { key: "lateFee", header: "Late Fee", render: (row) => liveMoney(row.lateFee), className: "numeric" },
  { key: "status", header: "Status", render: (row) => <StatusBadge label={row.status} /> },
  { key: "reminder", header: "Reminder Sent", render: (row) => <StatusBadge label={row.reminder} /> },
  { key: "flag", header: "Verification Flag", render: (row) => <StatusBadge label={verificationFlag(row)} /> },
  { key: "action", header: "Owner Action", render: (row) => ownerAction(row) }
];

export function RentCollectionView() {
  const [filters, setFilters] = useState<RentFilter>(defaultFilters);
  const { data, system, error, loading } = useSheetsView<RentPayload>("rent-collection");
  const rows = useMemo(() => system?.dataMode === "live" && system.source === "google-sheets-readonly"
    ? (data?.rows ?? []).map(rentRecordToCommandRow) : [], [data, system]);
  const filteredRows = useMemo(() => rows.filter((row) => matchesFilters(row, filters)), [filters, rows]);
  const sourceLabel = sheetSourceLabel(system, error);

  return (
    <div className="view-stack rent-command-page">
      <RentCommandHeader filters={filters} onFiltersChange={setFilters} sourceLabel={sourceLabel} />
      <SheetsSourcePanel system={system} error={error} loading={loading} />
      {filteredRows.length ? (
        <>
          <RentKpiCards rows={filteredRows} />
          <TenantPaymentProgress rows={filteredRows} />
          <RentCharts rows={filteredRows} />
        </>
      ) : null}
      <RentFilters filters={filters} onFiltersChange={setFilters} rows={rows} />

      <section className="section-block">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Detailed Ledger</p>
            <h2>Rent collection ledger</h2>
          </div>
          <StatusBadge label={`${filteredRows.length} rows`} />
        </div>
        {filteredRows.length ? (
          <DataTable rows={filteredRows} columns={columns} />
        ) : (
          <EmptyState title="No rent records match these filters." message="Reset filters or check the live Google Sheets source." />
        )}
      </section>

      {filteredRows.length && filters.month === defaultFilters.month && filters.year === defaultFilters.year ? <SectionActionRows rows={buildRentActionRows(filteredRows)} /> : null}
    </div>
  );
}
