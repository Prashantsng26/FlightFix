import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { RoleName } from "@prisma/client";

export const SESSION_COOKIE_NAME = "flightfix_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 12; // 12 hours

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: RoleName;
  roleDisplayName: string;
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET || "flightfix-dev-fallback-secret-change-in-prod";
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    roleDisplayName: user.roleDisplayName,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub || !payload.email || !payload.role) {
      return null;
    }
    return {
      id: String(payload.sub),
      email: String(payload.email),
      name: String(payload.name ?? ""),
      role: payload.role as RoleName,
      roleDisplayName: String(payload.roleDisplayName ?? payload.role),
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export const ROLE_PERMISSIONS: Record<RoleName, string[]> = {
  SYSTEM_ADMIN: ["*"],
  MRO_MANAGER: [
    "aircraft:read",
    "aircraft:write",
    "maintenance:read",
    "maintenance:write",
    "workorders:read",
    "workorders:write",
    "workorders:complete",
    "inventory:read",
    "inventory:write",
    "suppliers:read",
    "suppliers:write",
    "procurement:read",
    "procurement:write",
    "procurement:approve",
    "technicians:read",
    "technicians:write",
    "defects:read",
    "defects:import",
    "analytics:read",
    "reports:read",
    "audit:read",
  ],
  MAINTENANCE_SUPERVISOR: [
    "aircraft:read",
    "aircraft:write",
    "maintenance:read",
    "maintenance:write",
    "workorders:read",
    "workorders:write",
    "workorders:complete",
    "inventory:read",
    "suppliers:read",
    "procurement:read",
    "technicians:read",
    "technicians:write",
    "defects:read",
    "analytics:read",
    "reports:read",
  ],
  MAINTENANCE_TECHNICIAN: [
    "aircraft:read",
    "maintenance:read",
    "maintenance:update_progress",
    "workorders:read",
    "workorders:update_progress",
    "inventory:read",
    "technicians:read",
    "defects:read",
  ],
  INVENTORY_MANAGER: [
    "aircraft:read",
    "maintenance:read",
    "workorders:read",
    "inventory:read",
    "inventory:write",
    "suppliers:read",
    "procurement:read",
    "procurement:write",
    "analytics:read",
    "reports:read",
  ],
  PROCUREMENT_OFFICER: [
    "inventory:read",
    "suppliers:read",
    "suppliers:write",
    "procurement:read",
    "procurement:write",
    "procurement:approve",
    "analytics:read",
    "reports:read",
  ],
};

export function hasPermission(role: RoleName, permission: string): boolean {
  const perms = ROLE_PERMISSIONS[role] ?? [];
  return perms.includes("*") || perms.includes(permission);
}

export async function requireApiAuth(
  permission?: string
): Promise<{ user: SessionUser; errorResponse?: never } | { user?: never; errorResponse: NextResponse }> {
  const user = await getSessionUser();
  if (!user) {
    return {
      errorResponse: NextResponse.json({ error: "Unauthorized. Please sign in." }, { status: 401 }),
    };
  }
  if (permission && !hasPermission(user.role, permission)) {
    return {
      errorResponse: NextResponse.json(
        { error: `Forbidden. Role ${user.role} lacks permission '${permission}'.` },
        { status: 403 }
      ),
    };
  }
  return { user };
}
