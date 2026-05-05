import NextAuth, { type NextAuthConfig } from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";

const GUEST_COOKIE = "cogniva_guest";

// Provider list is built conditionally so dev works without secrets — magic
// link will fall back to logging the verification URL to the server console
// when RESEND_API_KEY is absent (Auth.js ships this behavior).
const providers: NextAuthConfig["providers"] = [];

if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
  );
}

if (process.env.RESEND_API_KEY) {
  providers.push(
    Resend({
      apiKey: process.env.RESEND_API_KEY,
      from: process.env.EMAIL_FROM ?? "Cogniva <noreply@cogniva.app>",
    }),
  );
}

export const authConfig: NextAuthConfig = {
  adapter: PrismaAdapter(db),
  session: { strategy: "database" },
  providers,
  pages: {
    signIn: "/sign-in",
  },
  events: {
    // After any successful sign-in (including the first one that creates the
    // user), claim guest attempts whose cookie-bound id matches this device's
    // guest cookie. Idempotent — only claims attempts still owned by the
    // guest session, never overwrites an attempt already attached to a user.
    async signIn({ user }) {
      if (!user?.id) return;
      try {
        const c = await cookies();
        const guestId = c.get(GUEST_COOKIE)?.value;
        if (!guestId) return;
        const claimed = await db.testAttempt.updateMany({
          where: { guestSessionId: guestId, userId: null },
          data: { userId: user.id },
        });
        if (claimed.count > 0) {
          logger.info(
            { userId: user.id, count: claimed.count },
            "claimed guest attempts on sign-in",
          );
        }
      } catch (err) {
        logger.warn({ err }, "guest claim failed (non-fatal)");
      }
    },
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);
