/**
 * Adds the Pantheon GCDN bot-bypass header to cy.request() arguments.
 *
 * cy.intercept() never sees cy.request(): Cypress sends those requests from
 * Node, not the browser. support.js overwrites cy.request() and passes its
 * arguments through here, so they carry the token too.
 */

const { selectToken } = require("./botBypassToken");

// Methods cy.request() accepts as a leading argument, as Cypress checks them.
const METHODS = [
  "ACL", "BIND", "CHECKOUT", "CONNECT", "COPY", "DELETE", "GET", "HEAD",
  "LINK", "LOCK", "M-SEARCH", "MERGE", "MKACTIVITY", "MKCALENDAR", "MKCOL",
  "MOVE", "NOTIFY", "OPTIONS", "PATCH", "POST", "PROPFIND", "PROPPATCH",
  "PURGE", "PUT", "REBIND", "REPORT", "SEARCH", "SOURCE", "SUBSCRIBE",
  "TRACE", "UNBIND", "UNLINK", "UNLOCK", "UNSUBSCRIBE",
];

/**
 * Turns any cy.request() call shape into one options object:
 * (options), (url), (url, body), (method, url), (method, url, body).
 */
function toRequestOptions(args) {
  const [first, second, third] = args;
  if (first !== null && typeof first === "object") {
    return { ...first };
  }
  if (
    args.length >= 2 &&
    typeof first === "string" &&
    METHODS.includes(first.toUpperCase())
  ) {
    const options = { method: first, url: second };
    if (args.length > 2) {
      options.body = third;
    }
    return options;
  }
  const options = { url: first };
  if (args.length > 1) {
    options.body = second;
  }
  return options;
}

/**
 * Whether `url` (absolute, or relative to `baseUrl`) is on the site under
 * test: same scheme, host and port as `baseUrl`, so the token never goes to
 * another host or over plain http.
 */
function isSiteUrl(url, baseUrl) {
  try {
    return new URL(url, baseUrl).origin === new URL(baseUrl).origin;
  } catch (e) {
    return false;
  }
}

/**
 * Returns the cy.request() arguments to send: a single options object with
 * the bot-bypass header added when the request goes to the site under test,
 * or the original arguments untouched when it doesn't or no token is usable.
 */
function withBotBypassHeader(args, { baseUrl, tokens, now = Date.now() }) {
  const token = selectToken(tokens, now);
  if (!token) {
    return args;
  }
  const options = toRequestOptions(args);
  // Only the site under test: the token must not reach third parties.
  if (!options.url || !isSiteUrl(options.url, baseUrl)) {
    return args;
  }
  options.headers = { ...options.headers, [token.header_name]: token.token };
  return [options];
}

const REDIRECT_STATUSES = [301, 302, 303, 307, 308];
const CREDENTIAL_HEADERS = ["authorization", "cookie", "proxy-authorization"];

/**
 * The options for the next hop of a redirect, or null when `response` is not
 * one. support.js follows redirects itself, because Cypress would forward the
 * token to whatever host the site redirects to. `options` are the caller's,
 * without the token, so each hop gets it only if that hop is on the site.
 * Methods change the way browsers change them.
 */
function redirectTarget(response, options, baseUrl) {
  const location = response && response.headers && response.headers.location;
  if (!REDIRECT_STATUSES.includes(response.status) || !location) {
    return null;
  }
  const method = (options.method || "GET").toUpperCase();
  const from = new URL(options.url, baseUrl);
  const to = new URL(location, from);
  const next = { ...options, url: to.href };
  // Like browsers, don't carry the caller's credentials to another origin.
  if (to.origin !== from.origin) {
    delete next.auth;
    if (next.headers) {
      next.headers = Object.fromEntries(
        Object.entries(next.headers).filter(([name]) => !CREDENTIAL_HEADERS.includes(name.toLowerCase())),
      );
    }
  }
  const toGet =
    (response.status === 303 && method !== "HEAD") ||
    ([301, 302].includes(response.status) && method === "POST");
  if (toGet) {
    next.method = "GET";
    delete next.body;
    delete next.form;
  }
  return next;
}

/**
 * Replaces every token value in `text` with REDACTED. A failed cy.request()
 * prints the headers it sent, and that error ends up in CI logs and reports.
 */
function redactTokens(text, tokens) {
  if (typeof text !== "string" || !Array.isArray(tokens)) {
    return text;
  }
  return tokens.reduce(
    (out, row) => (row && row.token ? out.split(row.token).join("REDACTED") : out),
    text,
  );
}

/**
 * Redacts the tokens from every string inside `value`, in place: an error's
 * message and stack, and also parsedStack, codeFrame and whatever else
 * Cypress copies the message into. Stops a few levels down, because errors
 * can reference large runtime objects. Returns `value`.
 */
function redactDeep(value, tokens, depth = 4, seen = new Set()) {
  if (value === null || typeof value !== "object" || depth < 0 || seen.has(value)) {
    return value;
  }
  seen.add(value);
  for (const key of Object.getOwnPropertyNames(value)) {
    let current;
    try {
      current = value[key];
    } catch (e) {
      continue;
    }
    if (typeof current === "string") {
      const redacted = redactTokens(current, tokens);
      if (redacted !== current) {
        try {
          value[key] = redacted;
        } catch (e) {
          // Read-only property: nothing to do.
        }
      }
    } else if (current && typeof current === "object") {
      redactDeep(current, tokens, depth - 1, seen);
    }
  }
  return value;
}

// Keep this module free of Node built-ins: support.js bundles it for
// the browser.
module.exports = {
  toRequestOptions,
  isSiteUrl,
  withBotBypassHeader,
  redirectTarget,
  redactTokens,
  redactDeep,
};
