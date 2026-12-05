import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

function isClientAbortError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === "string") {
    const lower = err.toLowerCase();
    return (
      lower.includes("aborted") ||
      lower.includes("econnreset") ||
      lower.includes("econnaborted") ||
      lower.includes("premature close") ||
      lower.includes("socket hang up")
    );
  }
  if (typeof err === "object") {
    const e = err as any;
    if (e.name === "AbortError" || e.name === "ResponseAborted") return true;
    if (
      e.code === "ECONNRESET" ||
      e.code === "ERR_STREAM_PREMATURE_CLOSE" ||
      e.code === "ECONNABORTED"
    ) {
      return true;
    }
    const msg = String(e.message || "").toLowerCase();
    if (
      msg.includes("aborted") ||
      msg.includes("econnreset") ||
      msg.includes("econnaborted") ||
      msg.includes("premature close") ||
      msg.includes("socket hang up") ||
      msg.includes("client disconnected")
    ) {
      return true;
    }
    if (e.cause && isClientAbortError(e.cause)) return true;
  }
  return false;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(
  response: Response,
  request?: Request,
): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  const capturedError = consumeLastCapturedError();

  // Bỏ qua nếu lỗi phát sinh do client chủ động ngắt kết nối hoặc hủy request (ECONNRESET / aborted)
  if (request?.signal?.aborted || isClientAbortError(capturedError) || isClientAbortError(body)) {
    return new Response(null, {
      status: 499,
      statusText: "Client Closed Request",
    });
  }

  console.error(capturedError ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response, request);
    } catch (error) {
      // Bỏ qua nếu client ngắt kết nối giữa chừng (refresh, chuyển trang nhanh, đóng tab)
      if (request?.signal?.aborted || isClientAbortError(error)) {
        return new Response(null, {
          status: 499,
          statusText: "Client Closed Request",
        });
      }

      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
