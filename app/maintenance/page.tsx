import { PropertyUpdates } from "@/components/PropertyUpdates";
import { requireOwnerSession } from "@/lib/auth";
import { LuxuryShell } from "@/components/LuxuryShell";
import { MaintenanceView } from "@/components/views/MaintenanceView";

export default async function MaintenancePage() {
  await requireOwnerSession();

  return (
    <LuxuryShell title="Maintenance Command" subtitle="Open work orders, health/safety issues, vendor status, proof tracking, tenant updates, and completion verification.">
      <PropertyUpdates department="Maintenance" />
      <details id="maintenance-workflow" style={{ marginBottom: 24, padding: 20, border: "1px solid #64748b", borderRadius: 16 }}>
        <summary style={{ cursor: "pointer", fontSize: 22, fontWeight: 700 }}>Maintenance Workflow</summary>
        <p>228 Reifert · Intake, repair routing, three quotes, owner approval, and vendor contacts.</p>
        <p style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <a href="https://drive.google.com/file/d/1LyeuWKhrsPC-Ws2H2gdtv6Okl8Jt6yW6/view?usp=drivesdk" target="_blank" rel="noopener noreferrer">Google Drive copy</a>
        </p>
        <iframe src="https://drive.google.com/file/d/1LyeuWKhrsPC-Ws2H2gdtv6Okl8Jt6yW6/preview" title="Maintenance Workflow — approved layout and vendor directory" allowFullScreen style={{ width: "100%", aspectRatio: "2600 / 2820", minHeight: 500, display: "block", border: 0, borderRadius: 12 }} />
        <p>The workflow uses your existing Google Drive access. If prompted, sign in with the property-management Google account.</p>
      </details>
      <MaintenanceView />
    </LuxuryShell>
  );
}
