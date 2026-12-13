import { LuxuryShell } from "@/components/LuxuryShell";
import { requireOwnerSession } from "@/lib/auth";
import { getAgentActivity } from "@/lib/agentActivity";
import { ActivityRoster } from "./ActivityRoster";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata = { title: "Agent Activity | Owner Command", robots: { index: false, follow: false } };

export default async function AgentActivityPage() {
  await requireOwnerSession();
  const feed = await getAgentActivity();
  return (
    <LuxuryShell title="Agent Activity" subtitle="Assignments, last recorded work and open issues across the PMOS team.">
      <ActivityRoster feed={feed} />
    </LuxuryShell>
  );
}
