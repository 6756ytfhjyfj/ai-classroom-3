import { setTimeout as delay } from "node:timers/promises";

// Only metadata GETs are retried. Never replay a generation or tool request,
// which could duplicate billing or classroom changes after a lost response.
export async function fetchProviderMetadata(
  url: string,
  headers: Record<string, string>,
  parent?: AbortSignal,
) {
  const signal = AbortSignal.any([
    AbortSignal.timeout(15000),
    ...(parent ? [parent] : []),
  ]);
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    let response: Response;
    try {
      response = await fetch(url, {
        method: "GET",
        headers,
        signal,
        redirect: "error",
        cache: "no-store",
      });
    } catch (error) {
      if (signal.aborted || attempt > 0 || !(error instanceof TypeError))
        throw error;
      await delay(400, undefined, { signal });
      continue;
    }
    if (
      attempt > 0 ||
      ![408, 429, 500, 502, 503, 504].includes(response.status)
    )
      return response;
    const retryAfter = response.headers.get("retry-after");
    const waitMs =
      retryAfter === null
        ? 400
        : Math.max(
            0,
            Number.isFinite(Number(retryAfter))
              ? Number(retryAfter) * 1000
              : Date.parse(retryAfter) - Date.now(),
          );
    // A longer Retry-After belongs in the error shown to the administrator;
    // do not ignore it and immediately hammer a busy upstream.
    if (!Number.isFinite(waitMs) || waitMs > 2000) return response;
    await response.body?.cancel();
    await delay(waitMs, undefined, { signal });
  }
}
