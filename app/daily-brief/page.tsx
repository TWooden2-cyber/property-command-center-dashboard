import { PropertyUpdates } from "@/components/PropertyUpdates";
import { requireOwnerSession } from "@/lib/auth";
import { LuxuryShell } from "@/components/LuxuryShell";
import { DailyBriefPanel } from "./DailyBriefPanel";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata = { title: "Command and Staff Brief | Owner Command", robots: { index: false, follow: false } };

export default async function DailyBriefPage({ searchParams }: { searchParams: { edition?: string } }) {
  await requireOwnerSession();
  return (
    <LuxuryShell title="Command and Staff Brief" subtitle="Decisions ready for review and open work by responsible agent.">
      <DailyBriefPanel requested={searchParams.edition} supportingReports={
        !searchParams.edition && <details><summary>Supporting property reports</summary><PropertyUpdates department="Intelligence" /></details>
      } />
    </LuxuryShell>
  );
}
