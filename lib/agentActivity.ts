import "server-only";
import { unstable_noStore as noStore } from "next/cache";
import { google } from "googleapis";
import { requireOwnerSession } from "@/lib/auth";
import { getLiveSheetsEnv, normalizePrivateKey } from "@/lib/googleSheets";
import snapshot from "./agentActivitySnapshot.json";

export type AgentRoleActivity = {
  id: string;
  name: string;
  status: string;
  assignment: string;
  updatedAt: string | null;
  stage: string;
  reference: string;
  blocker: string;
};

export type AgentActivity = {
  checkedAt: string;
  source: string;
  error?: string;
  roles: AgentRoleActivity[];
};

// This workbook projection contains labels only. Reject formulas and arbitrary
// cell text even when an authenticated writer changes the sheet unexpectedly.
const header = ["id", "name", "status", "assignment", "updatedAt", "stage", "reference", "blocker"];
const assignments = new Set([
  ...snapshot.map(row => row.assignment),
  "Reconciliation routing", "Agent activity dashboard", "Financial records", "Document review",
  "Access verification", "Operations reporting", "Property operations", "Office activity",
  "Lease signing review", "Utility review", "Inspection review", "Tenant communications",
  "Evidence review", "Payment authorization review", "Owner decision", "Records review"
]);
const statuses = new Set(["Reviewed", "Recorded", "Blocked", "Requested", "Unavailable"]);
const stages = new Set([
  "Activity logged", "Completion logged", "Worker review returned", "Review on hold",
  "Request logged", "Awaiting owner", "Awaiting evidence", "Awaiting readback", "Readback verified"
]);
const blockers = new Set([
  "", "Check the review in the office queue.", "Awaiting owner approval.",
  "Waiting for supporting evidence.", "Connection unavailable.", "Awaiting independent review."
]);

export function parseAgentActivity(rows: unknown[][], now: number): AgentRoleActivity[] {
  if (rows.length !== 15 || rows[0].length !== header.length || header.some((key, i) => rows[0][i] !== key)) {
    throw new Error("Unexpected activity schema");
  }
  const roles = new Map<string, AgentRoleActivity>();
  for (const row of rows.slice(1)) {
    const [id, name, status, assignment, updatedAt, stage, reference, blocker = ""] = row.map(v => String(v ?? ""));
    const registered = snapshot.find(role => role.id === id);
    const ms = Date.parse(updatedAt);
    if (!registered || roles.has(id) || registered.name !== name || row.length > header.length ||
      !statuses.has(status) || !assignments.has(assignment) || !stages.has(stage) || !blockers.has(blocker) ||
      !/^(AAL|DSQ)-[0-9]{4,8}$/.test(reference) || !Number.isFinite(ms) ||
      new Date(ms).toISOString() !== updatedAt || ms > now ||
      ms < Date.parse(registered.updatedAt)) {
      throw new Error("Invalid role record");
    }
    roles.set(id, { id, name, status, assignment, updatedAt, stage, reference, blocker });
  }
  return snapshot.map(({ id }) => roles.get(id)!);
}

export async function getAgentActivity(): Promise<AgentActivity> {
  noStore();
  await requireOwnerSession();
  try {
    const env = getLiveSheetsEnv();
    const spreadsheetId = env.spreadsheetId.value;
    if (!spreadsheetId || !env.clientEmail.value || !env.privateKey.value) throw new Error("Sheets unavailable");
    const auth = new google.auth.JWT({
      email: env.clientEmail.value,
      key: normalizePrivateKey(env.privateKey.value),
      scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"]
    });
    const { data } = await google.sheets({ version: "v4", auth }).spreadsheets.values.get({
      spreadsheetId,
      range: "'PMOS Agent Activity'!A1:H16",
      valueRenderOption: "FORMULA"
    }, { timeout: 9000, retry: false });
    const now = Date.now();
    const roles = parseAgentActivity(data.values ?? [], now);
    return { roles, source: "PMOS Agent Activity sheet", checkedAt: new Date(now).toISOString() };
  } catch {
    return {
      roles: snapshot.map(role => ({ ...role })),
      checkedAt: new Date().toISOString(),
      source: "Saved office snapshot",
      error: "The current sheet could not be verified. Showing saved activity and its original timestamps."
    };
  }
}
