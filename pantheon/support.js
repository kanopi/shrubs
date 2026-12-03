/**
 * Gets Cypress past Pantheon's bot protection. Import from support/e2e.js:
 *
 *   import './shrubs/pantheon/support'
 */
const { selectToken } = require('./botBypassToken');

const baseUrl = Cypress.config('baseUrl');
const botBypassTokens = Cypress.env('botBypassTokens');

/**
 * Send the GCDN bot-bypass token on every request to the site under test:
 * pages, assets and XHRs. The token is chosen per request, so a run that
 * outlasts the current token switches to the next one. Tokens come from
 * botBypassPlugin.js.
 */
if (botBypassTokens && baseUrl) {
  beforeEach(() => {
    // Match the site's host only: the token must not reach third parties.
    cy.intercept({ hostname: new URL(baseUrl).hostname }, (req) => {
      const token = selectToken(botBypassTokens);
      if (token) {
        req.headers[token.header_name] = token.token;
      }
    });
  });
}

/**
 * Skip the sandbox interstitial ("This website is hosted in a sandbox
 * environment"), which Pantheon serves to browsers but not to curl. Its
 * Continue button sets this same cookie.
 */
if (baseUrl) {
  beforeEach(() => {
    cy.setCookie('Deterrence-Bypass', '1', { domain: new URL(baseUrl).hostname });
  });
}
