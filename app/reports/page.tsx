import { redirect } from "next/navigation";
import { requireOwnerSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  await requireOwnerSession();
  redirect("/rent-collection#courtney-cash");
}
