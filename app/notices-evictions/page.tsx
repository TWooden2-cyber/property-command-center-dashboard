import { PropertyUpdates } from "@/components/PropertyUpdates";
import { requireOwnerSession } from "@/lib/auth";
import { LuxuryShell } from "@/components/LuxuryShell";
import { NoticesEvictionsView } from "@/components/views/NoticesEvictionsView";

export default async function NoticesEvictionsPage() {
  await requireOwnerSession();

  return (
    <LuxuryShell
      title="Notices / Evictions Command"
      subtitle="Notice tracking, legal hold status, draft review, ledger verification, service proof, and owner approval controls."
    >
      <PropertyUpdates department="Legal" />
      <details className="section-block">
        <summary>Legacy tracker and controls · verify dates and occupancy before use</summary>
        <p>Older records and standing prompts may name prior tenants. Check the current property updates and source documents before acting.</p>
        <NoticesEvictionsView />
      </details>
    </LuxuryShell>
  );
}
