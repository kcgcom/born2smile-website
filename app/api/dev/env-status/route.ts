import { NextResponse } from "next/server";
import {
  verifyAdminRequest,
  unauthorizedResponse,
} from "@/app/api/admin/_lib/auth";
import { ENV_STATUS_ONLY_VARIABLES, ENV_VALUE_VARIABLES } from "@/lib/dev-data";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const valueKeys = new Set(ENV_VALUE_VARIABLES.map((variable) => variable.key));
  const variables = [...ENV_VALUE_VARIABLES, ...ENV_STATUS_ONLY_VARIABLES].map((variable) => ({
    ...variable,
    configured: !!process.env[variable.key]?.trim(),
    copyable: valueKeys.has(variable.key),
    required: variable.required || (variable.key === "CRON_SECRET" && process.env.VERCEL_ENV === "production"),
  }));

  const configured = variables.filter((v) => v.configured).length;

  return NextResponse.json(
    {
      data: {
        variables,
        summary: {
          total: variables.length,
          configured,
          missing: variables.length - configured,
        },
      },
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
        Vary: "Authorization",
      },
    },
  );
}
