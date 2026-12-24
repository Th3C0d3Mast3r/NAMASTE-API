import { QueryError } from "@namaste/core";

export class NotFound extends Error {}

const isConnectionError = (err) =>
  ["ServiceUnavailable", "SessionExpired"].includes(err?.code) ||
  /^Neo\.ClientError\.Security/.test(err?.code ?? "") ||
  /acquisition timed out|Failed to connect|Pool is closed/i.test(err?.message ?? "");

/** Turns a handler's result or error into JSON; the browser never sees an HTML error page or a stack trace. */
export function api(handler) {
  return async (request) => {
    // Other websites can send plain forms to localhost, but not JSON. This keeps them from saving reviews.
    if (request.method === "POST" && !request.headers.get("content-type")?.startsWith("application/json")) {
      return Response.json({ error: "send JSON with Content-Type: application/json" }, { status: 415 });
    }
    try {
      const result = await handler(request);
      return result instanceof Response ? result : Response.json(result);
    } catch (err) {
      if (err instanceof QueryError || err instanceof SyntaxError) return Response.json({ error: err.message }, { status: 400 });
      if (err instanceof NotFound) return Response.json({ error: err.message }, { status: 404 });
      if (isConnectionError(err)) return Response.json({ error: "database unavailable" }, { status: 503 });
      console.error(err);
      return Response.json({ error: "something went wrong on the server" }, { status: 500 });
    }
  };
}

export const intParam = (value, fallback, min, max) => {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isNaN(n) ? fallback : Math.min(max, Math.max(min, n));
};

export function choice(value, allowed, name) {
  if (value == null || value === "") return null;
  if (!allowed.includes(value)) throw new QueryError(`${name} must be one of ${allowed.join(", ")}`);
  return value;
}

export function download(body, filename, type) {
  return new Response(body, {
    headers: { "Content-Type": `${type}; charset=utf-8`, "Content-Disposition": `attachment; filename="${filename}"` },
  });
}
