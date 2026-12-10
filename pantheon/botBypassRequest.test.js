// Run with: node --test pantheon/*.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  toRequestOptions,
  withBotBypassHeader,
  redirectTarget,
  redactTokens,
  redactDeep,
} = require("./botBypassRequest");

const HEADER = "x-pantheon-bot-bypass";
const tokens = [
  { role: "current", token: "current-token", valid_from: "", expires_at: "", header_name: HEADER },
];
const site = {
  baseUrl: "https://pr-1-example.pantheonsite.io",
  tokens,
};

test("normalizes every cy.request() call shape", () => {
  assert.deepEqual(toRequestOptions(["/a"]), { url: "/a" });
  assert.deepEqual(toRequestOptions(["/a", { x: 1 }]), { url: "/a", body: { x: 1 } });
  assert.deepEqual(toRequestOptions(["POST", "/a"]), { method: "POST", url: "/a" });
  assert.deepEqual(toRequestOptions(["post", "/a", "b"]), { method: "post", url: "/a", body: "b" });
  assert.deepEqual(toRequestOptions([{ url: "/a", method: "GET" }]), { url: "/a", method: "GET" });
});

test("treats a lone method-like string as a URL", () => {
  assert.deepEqual(toRequestOptions(["GET"]), { url: "GET" });
});

test("does not mutate a caller's options object", () => {
  const options = { url: "/a", headers: { accept: "text/xml" } };
  const [sent] = withBotBypassHeader([options], site);
  assert.deepEqual(options, { url: "/a", headers: { accept: "text/xml" } });
  assert.deepEqual(sent.headers, { accept: "text/xml", [HEADER]: "current-token" });
});

test("adds the header to relative and same-host absolute URLs", () => {
  assert.equal(withBotBypassHeader(["/sitemap_index.xml"], site)[0].headers[HEADER], "current-token");
  assert.equal(
    withBotBypassHeader(["GET", "https://pr-1-example.pantheonsite.io/x"], site)[0].headers[HEADER],
    "current-token",
  );
});

test("leaves requests to other hosts untouched", () => {
  const args = ["https://example.com/"];
  assert.equal(withBotBypassHeader(args, site), args);
});

test("leaves requests untouched when no token is usable", () => {
  const args = ["/a"];
  assert.equal(withBotBypassHeader(args, { ...site, tokens: undefined }), args);
  assert.equal(withBotBypassHeader(args, { ...site, tokens: [] }), args);
});

test("redacts every token value from error text", () => {
  const rows = [...tokens, { role: "next", token: "next-token", header_name: HEADER }];
  assert.equal(
    redactTokens(`Headers: {"${HEADER}": "current-token"} next-token`, rows),
    `Headers: {"${HEADER}": "REDACTED"} REDACTED`,
  );
  assert.equal(redactTokens("no secrets", rows), "no secrets");
  assert.equal(redactTokens(undefined, rows), undefined);
  assert.equal(redactTokens("text", undefined), "text");
});

test("leaves the same host over http or another port untouched", () => {
  for (const url of ["http://pr-1-example.pantheonsite.io/", "https://pr-1-example.pantheonsite.io:8443/"]) {
    const args = [url];
    assert.equal(withBotBypassHeader(args, site), args);
  }
});

test("follows a redirect to the absolute Location, keeping the method", () => {
  const options = { url: "/courses", method: "PUT", body: "b" };
  assert.deepEqual(
    redirectTarget({ status: 307, headers: { location: "/courses/" } }, options, site.baseUrl),
    { url: "https://pr-1-example.pantheonsite.io/courses/", method: "PUT", body: "b" },
  );
});

test("turns POST into GET on 301/302 and anything but HEAD into GET on 303", () => {
  const post = { url: "/a", method: "POST", body: "b", form: true };
  for (const status of [301, 302, 303]) {
    const next = redirectTarget({ status, headers: { location: "/b" } }, post, site.baseUrl);
    assert.equal(next.method, "GET");
    assert.equal("body" in next || "form" in next, false);
  }
  const head = redirectTarget({ status: 303, headers: { location: "/b" } }, { url: "/a", method: "HEAD" }, site.baseUrl);
  assert.equal(head.method, "HEAD");
});

test("is not a redirect without a 3xx status and a Location", () => {
  const options = { url: "/a" };
  assert.equal(redirectTarget({ status: 200, headers: { location: "/b" } }, options, site.baseUrl), null);
  assert.equal(redirectTarget({ status: 302, headers: {} }, options, site.baseUrl), null);
});

test("a redirect off the site loses the token on the next hop", () => {
  const options = { url: "/out" };
  const next = redirectTarget({ status: 302, headers: { location: "https://sso.example.com/login" } }, options, site.baseUrl);
  const args = [next];
  assert.equal(withBotBypassHeader(args, site), args);
  assert.equal(next.headers, undefined);
});

test("redacts tokens throughout an error, including nested and cyclic parts", () => {
  const err = new Error("sent current-token");
  err.parsedStack = [{ message: "current-token" }, { message: "fine" }];
  err.codeFrame = { frame: "x current-token y" };
  err.self = err;
  redactDeep(err, tokens);
  assert.equal(err.message, "sent REDACTED");
  assert.equal(err.stack.includes("current-token"), false);
  assert.deepEqual(err.parsedStack.map((f) => f.message), ["REDACTED", "fine"]);
  assert.equal(err.codeFrame.frame, "x REDACTED y");
});

test("drops the caller's credentials on a redirect to another origin", () => {
  const options = {
    url: "/out",
    auth: { user: "u", pass: "p" },
    headers: { Authorization: "Basic x", Cookie: "a=b", "Proxy-Authorization": "y", accept: "text/html" },
  };
  const next = redirectTarget({ status: 302, headers: { location: "https://sso.example.com/" } }, options, site.baseUrl);
  assert.equal("auth" in next, false);
  assert.deepEqual(next.headers, { accept: "text/html" });
  assert.deepEqual(options.headers.Cookie, "a=b");
});

test("keeps the caller's credentials on a same-origin redirect", () => {
  const options = { url: "/a", auth: { user: "u", pass: "p" }, headers: { Cookie: "a=b" } };
  const next = redirectTarget({ status: 301, headers: { location: "/a/" } }, options, site.baseUrl);
  assert.deepEqual(next.auth, options.auth);
  assert.deepEqual(next.headers, { Cookie: "a=b" });
});
