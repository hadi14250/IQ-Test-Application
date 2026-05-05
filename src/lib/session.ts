// Resolves the actor for an API request: a signed-in user, or a guest with
// a cookie-bound session id. Guest cookies are HTTP-only, lax, and rotate
// only when the user explicitly clears them.

import { cookies } from "next/headers";
import { nanoid } from "nanoid";
import { auth } from "@/lib/auth";

const GUEST_COOKIE = "cogniva_guest";
const GUEST_TTL_SEC = 60 * 60 * 24 * 90; // 90 days

export interface Actor {
  userId: string | null;
  guestSessionId: string | null;
}

/** Read the actor without creating a new guest cookie. */
export async function readActor(): Promise<Actor> {
  const session = await auth().catch(() => null);
  const userId = session?.user?.id ?? null;
  const cookieStore = await cookies();
  const guestSessionId = cookieStore.get(GUEST_COOKIE)?.value ?? null;
  return { userId, guestSessionId };
}

/** Read the actor; if neither user nor guest cookie is present, mint one. */
export async function ensureActor(): Promise<Actor> {
  const session = await auth().catch(() => null);
  const userId = session?.user?.id ?? null;
  const cookieStore = await cookies();
  let guestSessionId = cookieStore.get(GUEST_COOKIE)?.value ?? null;
  if (!userId && !guestSessionId) {
    guestSessionId = nanoid(24);
    cookieStore.set(GUEST_COOKIE, guestSessionId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: GUEST_TTL_SEC,
      path: "/",
    });
  }
  return { userId, guestSessionId };
}
