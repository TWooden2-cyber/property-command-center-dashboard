import Link from "next/link";
import { requireOwnerSession } from "@/lib/auth";
import { LuxuryShell } from "@/components/LuxuryShell";
import { RentCollectionView } from "@/components/views/RentCollectionView";
import { CashHistory } from "@/components/CashHistory";
import { PropertyUpdates } from "@/components/PropertyUpdates";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function RentCollectionPage() {
  await requireOwnerSession();
  return (
    <LuxuryShell title="Rent Collection Command" subtitle="Property updates, owner cash statements and monthly ledger history.">
      <div className="view-stack">
        <PropertyUpdates department="Finance" />
        <CashHistory />
        <p>Rent ledgers below cover a separate reporting period. <Link href="/daily-brief">View the Command and Staff Brief</Link></p>
        <RentCollectionView />
      </div>
    </LuxuryShell>
  );
}
