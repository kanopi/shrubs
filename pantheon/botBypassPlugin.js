/**
 * Loads Pantheon GCDN bot-bypass tokens into the Cypress config.
 *
 * Call from setupNodeEvents in cypress.config.js:
 *
 *   const { botBypassPlugin } = require("./cypress/support/shrubs/pantheon/botBypassPlugin");
 *   setupNodeEvents(on, config) {
 *     return botBypassPlugin(config);
 *   }
 *
 * Reads the file named by BOT_BYPASS_TOKENS_FILE, the JSON output of
 * `terminus gcdn:bot-bypass <site> --format=json`. Without that variable the
 * config is returned unchanged, so local runs need no tokens. support.js picks
 * a token from config.env.botBypassTokens per request.
 */
const fs = require("node:fs");
const { selectToken } = require("./botBypassToken");

function botBypassPlugin(config, file = process.env.BOT_BYPASS_TOKENS_FILE) {
  if (!file) {
    return config;
  }
  const tokens = JSON.parse(fs.readFileSync(file, "utf8"));
  // Fail before any spec runs rather than in every test.
  if (!selectToken(tokens)) {
    throw new Error(`No usable bot-bypass token in ${file}.`);
  }
  config.env.botBypassTokens = tokens;
  return config;
}

module.exports = { botBypassPlugin };
