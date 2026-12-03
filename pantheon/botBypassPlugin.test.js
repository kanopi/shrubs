// Run with: node --test pantheon/*.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { botBypassPlugin } = require("./botBypassPlugin");

const writeTokens = (rows) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shrubs-"));
  const file = path.join(dir, "tokens.json");
  fs.writeFileSync(file, JSON.stringify(rows));
  return file;
};
const usable = {
  role: "current",
  token: "current-token",
  valid_from: "",
  expires_at: "",
  header_name: "x-pantheon-bot-bypass",
};

test("returns the config unchanged without a tokens file", () => {
  assert.deepEqual(botBypassPlugin({ env: {} }, undefined), { env: {} });
});

test("adds the tokens to config.env", () => {
  const config = botBypassPlugin({ env: {} }, writeTokens([usable]));
  assert.deepEqual(config.env.botBypassTokens, [usable]);
});

test("throws when no token is usable", () => {
  const file = writeTokens([{ ...usable, token: "" }]);
  assert.throws(() => botBypassPlugin({ env: {} }, file), /No usable bot-bypass token/);
});
