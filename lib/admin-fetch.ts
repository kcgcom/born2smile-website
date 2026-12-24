export const ADMIN_SESSION_EXPIRED_EVENT = "born2smile-admin-session-expired";

export async function adminFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(input, {
    ...init,
    credentials: "same-origin",
    headers,
  });
  if (response.status === 401 && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ADMIN_SESSION_EXPIRED_EVENT));
  }
  return response;
}

export async function adminFetchJson<T = unknown>(
  input: string,
  init?: RequestInit,
  fallbackError = "요청을 처리할 수 없습니다",
): Promise<T> {
  const res = await adminFetch(input, init);
  if (!res.ok) {
    const err: unknown = await res.json().catch(() => null);
    const message =
      err && typeof err === "object" && "message" in err && typeof err.message === "string" && err.message.trim().length > 0
        ? err.message
        : fallbackError;
    throw new Error(message);
  }
  if (res.status === 204 || res.status === 205) {
    return undefined as T;
  }
  const text = await res.text();
  if (!text.trim()) {
    return undefined as T;
  }
  const json: unknown = JSON.parse(text);
  if (json !== null && typeof json === "object" && "data" in json) {
    return (json as { data: T }).data;
  }
  return json as T;
}

export async function adminMutateJson<T = unknown>(
  input: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  body?: unknown,
  fallbackError = "요청을 처리할 수 없습니다",
): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  return adminFetchJson<T>(
    input,
    {
      method,
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    },
    fallbackError,
  );
}
