import { requireOwnerSession } from "@/lib/auth";
import { LuxuryShell } from "@/components/LuxuryShell";
import { CashPanel } from "@/components/CashPanel";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata = { robots: {index:false,follow:false} };

export default async function ExpensesPage() {
  await requireOwnerSession();
  return <LuxuryShell title="Monthly cash flow" subtitle="Rental income, operating costs and take-home by property">
    <CashPanel />
  </LuxuryShell>;
}
