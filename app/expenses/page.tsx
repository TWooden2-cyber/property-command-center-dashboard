import { CashPanel } from "@/components/CashPanel";
import { requireOwnerSession } from "@/lib/auth";
import { LuxuryShell } from "@/components/LuxuryShell";
import { formatCurrency, toNumber } from "@/lib/formatters";
import { getWorkbookSnapshot } from "@/lib/googleSheets";
import { PropertyUpdates } from "@/components/PropertyUpdates";

const incomeTrackingRows = [
  ["Property", "Property name/address"],
  ["Month", "Reporting month"],
  ["Units", "Occupied / Vacant"],
  ["Occupancy Rate", "% occupied"],
  ["Gross Potential Rent", "Rent if every unit is occupied"],
  ["Vacancy Loss", "Lost rent from vacancies"],
  ["Concessions", "Discounts/free rent"],
  ["Other Income", "Late fees, laundry, pet fees, parking, storage, application fees"],
  ["Effective Gross Income (EGI)", "Gross rent minus vacancy plus other income"]
];

const operatingExpenseGroups = [
  {
    title: "Utilities",
    items: ["Electric", "Gas", "Water", "Sewer", "Trash"]
  },
  {
    title: "Maintenance",
    items: ["Repairs", "Maintenance supplies", "HVAC", "Plumbing", "Electrical", "Landscaping", "Snow removal", "Pest control"]
  },
  {
    title: "Management",
    items: ["Property management fees", "Leasing commissions", "Tenant screening"]
  },
  {
    title: "Administrative",
    items: ["Office supplies", "Software subscriptions", "Phone", "Postage"]
  },
  {
    title: "Insurance",
    items: ["Property insurance"]
  },
  {
    title: "Taxes",
    items: ["Property taxes"]
  },
  {
    title: "Professional",
    items: ["CPA", "Attorney", "Bookkeeping"]
  },
  {
    title: "HOA / Association Fees",
    items: ["HOA dues", "Association fees", "Special assessments"]
  },
  {
    title: "Licenses & Permits",
    items: ["Rental licenses", "Occupancy permits", "Inspection permits"]
  }
];

function moneyCell(value: unknown) {
  const amount=toNumber(String(value ?? ""));
  return String(value ?? "").trim() && Number.isFinite(amount) ? formatCurrency(amount) : "—";
}

export default async function ExpensesPage() {
  await requireOwnerSession();
  const snapshot = await getWorkbookSnapshot().catch(()=>null);
  const summaryRows = snapshot?.system.dataMode==="live" ? snapshot.tabs["Expense Import Summary"]?.rows ?? [] : [];
  return (
    <LuxuryShell title="Expenses / NOI" subtitle="Read-only operating expense and NOI review">
      <div className="command-page">
        <CashPanel />
        <PropertyUpdates department="Expenses" />
        <section className="section-block">
          <h2>Imported expense records</h2>
          <p>Review each property and period separately. Cash withdrawals, estimates and payments can overlap these rows and are excluded from operating totals.</p>
          {!summaryRows.length ? <p>No verified expense import is available.</p> :
          <div className="table-shell"><table>
            <thead><tr><th>Month</th><th>Property</th><th>Management fees</th><th>Repairs</th><th>Utilities</th><th>Imported expenses</th></tr></thead>
            <tbody>{summaryRows.map((row,i)=><tr key={i}>
              <td>{row.Month||"Unknown period"}</td><td>{row.Property||"Unassigned"}</td>
              {["Management Fees","Repairs","Utilities","Total Imported Expenses"].map(k=><td key={k}>{moneyCell(row[k])}</td>)}
            </tr>)}</tbody>
          </table></div>}
        </section>
        <details className="section-block noi-command-panel">
          <summary>Income and operating expense categories</summary>
          <div className="section-heading">
            <div>
              <p className="eyebrow">NOI tracker structure</p>
              <h2>Income and operating expense sections</h2>
            </div>

          </div>
          <div className="noi-layout-grid">
            <article className="noi-tracker-card">
              <div className="noi-card-heading">
                <span>Income</span>
                <strong>Effective Gross Income inputs</strong>
              </div>
              <div className="noi-field-list">
                {incomeTrackingRows.map(([section, description]) => (
                  <div key={section} className="noi-field-row">
                    <span>{section}</span>
                    <p>{description}</p>
                  </div>
                ))}
              </div>
              <div className="noi-formula-strip">
                <span>EGI Formula</span>
                <strong>Gross Potential Rent - Vacancy Loss - Concessions + Other Income</strong>
              </div>
            </article>

            <article className="noi-tracker-card">
              <div className="noi-card-heading">
                <span>Operating Expenses</span>
                <strong>Expense category breakdown</strong>
              </div>
              <div className="noi-expense-grid">
                {operatingExpenseGroups.map((group) => (
                  <section key={group.title} className="noi-expense-group">
                    <h3>{group.title}</h3>
                    <ul>
                      {group.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </article>
          </div>
        </details>
      </div>
    </LuxuryShell>
  );
}
