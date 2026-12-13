import Link from "next/link";
import { requireOwnerSession } from "@/lib/auth";
import { getUnitFinanceUpdates } from "@/lib/dailyBrief";
import { LuxuryShell } from "@/components/LuxuryShell";
import { RentCollectionView } from "@/components/views/RentCollectionView";
import { BriefSection } from "@/app/daily-brief/BriefReader";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function RentCollectionPage() {
  await requireOwnerSession();
  const { state, edition, items, source, issue } = await getUnitFinanceUpdates();
  return (
    <LuxuryShell title="Rent Collection Command" subtitle="Unit updates and monthly ledger history.">
      <div className="view-stack">
        <section className="section-block" aria-label="Finance briefing">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{source === "snapshot" ? "Verified snapshot" : "Latest published brief"}{edition ? " · " + edition + " ET" : ""}</p>
              <h2>Unit finance updates</h2>
            </div>
            <Link href="/daily-brief">Command and Staff Brief</Link>
          </div>
          {source === "snapshot" && <p role="status">{issue} This saved edition may be out of date.</p>}
          {items.length ? <BriefSection title="Finance" rows={items} /> : (
            <p role="status">{state === "unavailable" ? "The private brief is unavailable." : "No finance updates in the latest edition."}</p>
          )}
          <p>Updates reflect the edition above. The ledger below shows a separate reporting period.</p>
        </section>
        <RentCollectionView />
      </div>
    </LuxuryShell>
  );
}
