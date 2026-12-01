import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionUser } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit/audit";

export async function POST() {
  const user = await getSessionUser();
  if (user) {
    await logAudit({
      userId: user.id,
      action: "LOGOUT",
      entityType: "User",
      entityId: user.id,
      description: `User ${user.email} signed out.`,
    });
  }
  await clearSessionCookie();
  return NextResponse.json({ success: true });
}
