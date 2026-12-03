// Run with: node --test pantheon/*.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { selectToken, DEFAULT_MARGIN_MS } = require("./botBypassToken");

const HEADER = "x-pantheon-bot-bypass";
const current = {
  role: "current",
  token: "current-token",
  valid_from: "2026-11-01T00:00:00.000Z",
  expires_at: "2027-05-01T00:00:00.000Z",
  header_name: HEADER,
};
const next = {
  role: "next",
  token: "next-token",
  valid_from: "2027-02-01T00:00:00.000Z",
  expires_at: "2027-08-01T00:00:00.000Z",
  header_name: HEADER,
};
const rows = [current, next];
const at = (iso) => Date.parse(iso);

test("uses the current token while it is valid", () => {
  assert.equal(selectToken(rows, at("2026-11-16T12:00:00Z")), current);
});

test("keeps the current token once next is valid too", () => {
  assert.equal(selectToken(rows, at("2027-03-01T00:00:00Z")), current);
});

test("falls back to next once current has expired", () => {
  assert.equal(selectToken(rows, at("2027-05-01T00:00:01Z")), next);
});

test("falls back to next within the margin before current expires", () => {
  const justBefore = at(current.expires_at) - DEFAULT_MARGIN_MS;
  assert.equal(selectToken(rows, justBefore), next);
  assert.equal(selectToken(rows, justBefore - 1), current);
});

test("does not depend on row order", () => {
  assert.equal(selectToken([next, current], at("2027-03-01T00:00:00Z")), current);
});

test("returns null when no token is valid", () => {
  assert.equal(selectToken(rows, at("2026-10-01T00:00:00Z")), null);
  assert.equal(selectToken(rows, at("2027-09-01T00:00:00Z")), null);
});

test("returns null when next has not started and current has expired", () => {
  assert.equal(selectToken([current], at("2027-06-01T00:00:00Z")), null);
});

test("treats missing dates as open bounds", () => {
  const undated = { ...current, valid_from: "", expires_at: "" };
  assert.equal(selectToken([undated], at("2030-01-01T00:00:00Z")), undated);
});

test("skips rows without a token or header", () => {
  assert.equal(selectToken([{ ...current, token: "" }, next], at("2027-03-01T00:00:00Z")), next);
  assert.equal(selectToken([{ ...current, header_name: "" }], at("2026-12-01T00:00:00Z")), null);
});

test("returns null for non-array input", () => {
  assert.equal(selectToken(null), null);
  assert.equal(selectToken({}), null);
});
