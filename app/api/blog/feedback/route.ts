import { cookies } from "next/headers";
import * as Sentry from "@sentry/nextjs";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { ADMIN_SESSION_COOKIE_NAME, verifyAdminSessionToken } from "@/lib/admin-session";
import { isAdminSessionRevoked } from "@/lib/admin-session-revocation";
import { classifyFeedbackAuth, handleFeedback } from "@/lib/blog-feedback-server";
import { getTodayKST } from "@/lib/date";

export async function POST(request: Request) {
  return handleFeedback(request, {
    authenticate: async (req) => {
      const cookieStore = await cookies();
      const authorization = req.headers.get("authorization");
      if (authorization && !authorization.startsWith("Bearer ")) return "invalid";
      const sessionCookie = cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value;
      return classifyFeedbackAuth({
        adminEmails: (process.env.ADMIN_EMAILS ?? "").split(",").map(email => email.trim().toLowerCase()).filter(Boolean),
        tokens: authorization ? [authorization.slice(7)] : [],
        cliSecret: process.env.ADMIN_CLI_SECRET,
        hasSessionCookie: Boolean(sessionCookie),
        resolveToken: async () => null,
        resolveCookie: async () => {
          const session = verifyAdminSessionToken(sessionCookie);
          if (!session || await isAdminSessionRevoked(session)) return null;
          return { email: session.email };
        },
      });
    },
    publicPost: async slug => {
      const { data, error } = await getSupabaseAdmin().from("blog_posts").select("slug").eq("slug", slug).eq("published", true).lte("date", getTodayKST()).maybeSingle();
      if (error) throw error;
      return Boolean(data);
    },
    save: async ({ slug, visitorHash, answer, reason }) => {
      const { data, error } = await getSupabaseAdmin().from("blog_question_feedback")
        .upsert({ slug, visitor_hash: visitorHash, answer, reason }, { onConflict: "slug,visitor_hash" })
        .select("id,updated_at").single();
      if (error || !data) throw error ?? new Error("Missing feedback result");
      return data;
    },
    onError: (error) => {
      Sentry.captureException(error);
    },
  });
}
