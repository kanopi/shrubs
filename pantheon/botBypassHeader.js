#!/usr/bin/env node
// Prints the bot-bypass token to send now, from the same
// BOT_BYPASS_TOKENS_FILE botBypassPlugin.js reads. Exits non-zero when no
// token in it is usable.
//
//   node botBypassHeader.js          "Header: value", for curl -H
//   node botBypassHeader.js --json   {"Header": "value"}, for an extra-headers file
const fs = require("node:fs");
const { selectToken } = require("./botBypassToken");

const file = process.env.BOT_BYPASS_TOKENS_FILE;
if (!file) {
  console.error("BOT_BYPASS_TOKENS_FILE is not set.");
  process.exit(1);
}
const row = selectToken(JSON.parse(fs.readFileSync(file, "utf8")));
if (!row) {
  console.error(`No usable bot-bypass token in ${file}.`);
  process.exit(1);
}
console.error(`Using the ${row.role} bot-bypass token (expires ${row.expires_at || "never"}).`);
if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ [row.header_name]: row.token }));
} else {
  console.log(`${row.header_name}: ${row.token}`);
}
