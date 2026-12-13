import { PropertyUpdates } from "@/components/PropertyUpdates";
import { requireOwnerSession } from "@/lib/auth";
import { LuxuryShell } from "@/components/LuxuryShell";
import { MortgageArrearsView } from "@/components/views/MortgageArrearsView";

export default async function MortgageArrearsPage() {
  await requireOwnerSession();

  return (
    <LuxuryShell
      title="Mortgage / Allotment Command"
      subtitle="Mortgage payment tracking, arrears status, payoff plan, allotment setup, proof confirmation, and owner financial risk controls."
    >
      <PropertyUpdates department="Mortgage" />
      <details className="section-block">
        <summary>Legacy tracker and controls · verify dates and occupancy before use</summary>
        <p>Older records and standing prompts may name prior tenants. Check the current property updates and source documents before acting.</p>
        <MortgageArrearsView />
      </details>
    </LuxuryShell>
  );
}
