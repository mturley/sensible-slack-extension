/**
 * Helpers for recognising and replaying Slack's `subscriptions.thread.mark` requests.
 *
 * Kept out of the content script's `main()` so they can be unit tested — these are
 * exactly the places where Slack's API has drifted under us before.
 */

export const MARK_PATH = '/api/subscriptions.thread.mark';

/** Values Slack has used for the `read` flag to mean "mark as read". */
const READ_TRUE = new Set(['1', 'true']);

type Body = Document | XMLHttpRequestBodyInit | null | undefined;

function readFlag(body: Body): string | null {
  if (!body) return null;
  if (typeof body === 'string') return new URLSearchParams(body).get('read');
  if (body instanceof URLSearchParams) return body.get('read');
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    const value = body.get('read');
    return typeof value === 'string' ? value : null;
  }
  return null;
}

/**
 * True when this request marks a thread as READ (and so should be intercepted).
 *
 * Slack sent `read=1` up to ~May 2026 and sends `read=true` now; both count.
 * Mark-as-UNREAD (`read=0` / `read=false`) must pass through untouched, otherwise
 * the user can never unread a thread.
 */
export function isMarkAsReadBody(body: Body): boolean {
  const flag = readFlag(body);
  return flag !== null && READ_TRUE.has(flag.toLowerCase());
}

/** Flatten a request body into a plain string map. */
export function extractParams(body: Body): Record<string, string> {
  const params: Record<string, string> = {};
  if (!body) return params;

  if (typeof body === 'string') {
    for (const [k, v] of new URLSearchParams(body)) params[k] = v;
  } else if (body instanceof URLSearchParams) {
    for (const [k, v] of body) params[k] = v;
  } else if (typeof FormData !== 'undefined' && body instanceof FormData) {
    for (const [k, v] of body) {
      if (typeof v === 'string') params[k] = v;
    }
  }
  return params;
}

/**
 * Where to POST our replayed mark-as-read.
 *
 * On Enterprise Grid, Slack's own client posts to the workspace host (e.g.
 * `redhat.enterprise.slack.com`) while the page is served from `app.slack.com`.
 * That host responds with `Access-Control-Allow-Origin: *`, which the fetch spec
 * forbids combining with credentialed requests — so replaying the captured URL
 * verbatim fails CORS and surfaces as "Failed: network_error". Posting to the
 * page's own origin is accepted with credentials and routes to the same
 * workspace, so we always rewrite onto `pageOrigin`.
 *
 * Query parameters (`_x_id`, `fp`, `slack_route`, …) are dropped; they are not
 * required for the call to succeed.
 */
export function resolveMarkUrl(capturedUrl: string, pageOrigin: string): string {
  let path = MARK_PATH;
  try {
    const parsed = new URL(capturedUrl, pageOrigin).pathname;
    // Only trust a path that actually looks like the API endpoint; a junk or
    // empty captured URL resolves to "/" and must not be posted to.
    if (parsed.includes('/api/')) path = parsed;
  } catch {
    path = MARK_PATH;
  }
  return `${pageOrigin}${path}`;
}
