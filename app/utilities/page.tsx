import { CashPanel } from "@/components/CashPanel";
import { PropertyUpdates } from "@/components/PropertyUpdates";
import "server-only";
import { unstable_noStore as noStore } from "next/cache";
import { requireOwnerSession } from "@/lib/auth";
import { LuxuryShell } from "@/components/LuxuryShell";
import { UtilitiesView } from "@/components/views/UtilitiesView";
import { readOwnerHistory } from "@/lib/googleSheets";
import { parseUtilities } from "@/lib/utilityModel";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata = { robots: {index:false, follow:false} };

export default async function UtilitiesPage() {
  await requireOwnerSession();
  noStore();
  const [history,accounts] = await Promise.all([
    readOwnerHistory("history").catch(() => []),
    readOwnerHistory("accounts").catch(() => [])
  ]);
  return (
    <LuxuryShell title="Utilities" subtitle="Service costs, usage and payment follow-up">
      <CashPanel utilities />
      <PropertyUpdates department="Utilities" />
      <UtilitiesView data={parseUtilities(history, accounts)} />
    </LuxuryShell>
  );
}
