import { fetchSyntheticsStatusData } from "@/lib/admin-synthetics-server";
import { ADMIN_HEADERS, unauthorizedResponse, verifyAdminRequest } from "../_lib/auth";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request, { requireOwner: true });
  if (!auth.ok) return unauthorizedResponse(auth);

  const result = await fetchSyntheticsStatusData();
  if (!result.ok) {
    return Response.json({ message: result.message }, { status: result.status, headers: ADMIN_HEADERS });
  }
  return Response.json({ data: result.data }, { headers: ADMIN_HEADERS });
}
