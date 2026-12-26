import { fetchSentryIssuesData } from "@/lib/admin-sentry-server";
import { ADMIN_HEADERS, unauthorizedResponse, verifyAdminRequest } from "../_lib/auth";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request, { requireOwner: true });
  if (!auth.ok) return unauthorizedResponse(auth);

  const params = new URL(request.url).searchParams;
  const history = params.get("view") === "history";
  const cursor = params.get("cursor");

  const result = await fetchSentryIssuesData({ history, cursor });
  if (!result.ok) {
    return Response.json({ message: result.message }, { status: result.status, headers: ADMIN_HEADERS });
  }
  return Response.json({ data: result.data }, { headers: ADMIN_HEADERS });
}
