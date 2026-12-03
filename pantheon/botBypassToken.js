/**
 * Chooses which Pantheon GCDN bot-bypass token to send.
 *
 * Tokens come from `terminus gcdn:bot-bypass <site> --format=json`: a
 * "current" token and a "next" one whose window overlaps it by months. The
 * current token is used until it is about to expire, then the next one, so a
 * run that crosses the expiry switches tokens instead of failing.
 *
 * Shared by botBypassPlugin.js (Node), support.js (browser) and
 * botBypassHeader.js (CI), so the rule lives in one place.
 */

const ROLE_ORDER = ["current", "next"];

// Covers clock skew between the CI container and Pantheon's CDN.
const DEFAULT_MARGIN_MS = 5 * 60 * 1000;

// An empty or unparseable bound is treated as open, so a missing date never
// disqualifies an otherwise usable token.
function parseBound(value, fallback) {
  const time = Date.parse(value);
  return Number.isNaN(time) ? fallback : time;
}

function isUsable(row, now, marginMs) {
  if (!row || !row.token || !row.header_name) {
    return false;
  }
  const validFrom = parseBound(row.valid_from, -Infinity);
  const expiresAt = parseBound(row.expires_at, Infinity);
  return validFrom <= now && expiresAt - marginMs > now;
}

/**
 * Returns the token row to send at `now`, or null when none is usable.
 */
function selectToken(rows, now = Date.now(), marginMs = DEFAULT_MARGIN_MS) {
  if (!Array.isArray(rows)) {
    return null;
  }
  for (const role of ROLE_ORDER) {
    const row = rows.find((candidate) => candidate && candidate.role === role);
    if (isUsable(row, now, marginMs)) {
      return row;
    }
  }
  return null;
}

// Keep this module free of Node built-ins: support.js bundles it for
// the browser.
module.exports = { selectToken, DEFAULT_MARGIN_MS };
