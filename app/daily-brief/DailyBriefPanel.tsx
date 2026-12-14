import { type ReactNode, Suspense } from "react";
import { getDailyBrief } from "@/lib/dailyBrief";
import { BriefReader } from "./BriefReader";

type PanelProps = { compact?: boolean; requested?: string; supportingReports?: ReactNode };

async function OwnerBrief(props: PanelProps) {
  const feed = await getDailyBrief();
  return <BriefReader feed={feed} {...props} />;
}

export function DailyBriefPanel(props: PanelProps) {
  return (
    <Suspense fallback={<p role="status">Checking the latest Command and Staff Brief…</p>}>
      <OwnerBrief {...props} />
    </Suspense>
  );
}
