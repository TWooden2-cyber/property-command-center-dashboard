// Owner-authored deployment sync
import { requireOwnerSession } from "@/lib/auth";
import { LuxuryShell } from "@/components/LuxuryShell";
import { OverviewView } from "@/components/views/OverviewView";

import { DailyBriefPanel } from "./daily-brief/DailyBriefPanel";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  await requireOwnerSession();

  return (
    <LuxuryShell title="Owner Command Center" subtitle="Owner-only dashboard using live Google Sheets read-only data or clear operational errors.">
      <DailyBriefPanel compact />
      <OverviewView />
    </LuxuryShell>
  );
}
