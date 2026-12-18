/** Every external call goes through here: timeout + retry with backoff on 429/5xx/network errors. */

export interface HttpOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  tries?: number;
  /** Injected in tests. */
  fetchImpl?: typeof fetch;
}

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function getJson<T>(url: string, opts: HttpOptions = {}): Promise<T> {
  const { headers = {}, timeoutMs = 20_000, tries = 3, fetchImpl = fetch } = opts;
  for (let i = 1; ; i++) {
    try {
      const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) {
        const retryable = res.status === 429 || res.status >= 500;
        throw new HttpError(`HTTP ${res.status} from ${new URL(url).host}`, res.status, retryable);
      }
      return (await res.json()) as T;
    } catch (e) {
      const retryable = !(e instanceof HttpError) || e.retryable;
      if (!retryable || i >= tries) throw e;
      await sleep(500 * 2 ** i);
    }
  }
}
