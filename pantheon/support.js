/**
 * Gets Cypress past Pantheon's bot protection. Import from support/e2e.js:
 *
 *   import './shrubs/pantheon/support'
 */
const { selectToken } = require('./botBypassToken');
const {
  toRequestOptions,
  withBotBypassHeader,
  redirectTarget,
  redactDeep,
} = require('./botBypassRequest');

const baseUrl = Cypress.config('baseUrl');

// Cypress 16 removed Cypress.env(); cy.env() replaces it from Cypress 15.10.
// Not logged, because the tokens are secrets.
const readTokens = () => {
  if (typeof cy.env === 'function') {
    return cy.env(['botBypassTokens'], { log: false }).then((env) => env.botBypassTokens);
  }
  return cy.wrap(Cypress.env('botBypassTokens'), { log: false });
};

if (baseUrl) {
  const hostname = new URL(baseUrl).hostname;

  /**
   * cy.request() is sent from Node, so cy.intercept() below never sees it.
   * Add the token to its arguments instead. The tokens are read in a root
   * before() hook, which runs ahead of every spec's own before() hooks, so
   * requests made there carry the token too.
   */
  let requestTokens;
  // Browsers stop after 20 redirects too.
  const MAX_REDIRECTS = 20;
  Cypress.Commands.overwrite('request', (originalFn, ...args) => {
    const tokens = requestTokens;
    if (withBotBypassHeader(args, { baseUrl, tokens }) === args) {
      // Not the site, or no token: Cypress handles it unchanged.
      return originalFn(...args);
    }
    const caller = toRequestOptions(args);
    const follow = caller.followRedirect !== false;

    // Follow redirects here rather than in Cypress, which would forward the
    // token to whatever host the site redirects to. Each hop gets the token
    // only if it is on the site.
    const send = (options, hops) => {
      const [sent] = withBotBypassHeader([options], { baseUrl, tokens });
      if (sent === options) {
        return originalFn(options);
      }
      return originalFn({ ...sent, followRedirect: false }).then((response) => {
        const next = follow && hops < MAX_REDIRECTS ? redirectTarget(response, options, baseUrl) : null;
        // The response lists the request headers it sent (requestHeaders,
        // allRequestResponses); keep the token out of anything a spec logs.
        return next ? send(next, hops + 1) : redactDeep(response, tokens);
      });
    };

    // A failed request's error lists the headers it sent; keep the token
    // out of CI logs and reports.
    return send(caller, 0).catch((err) => {
      throw redactDeep(err, tokens);
    });
  });

  /**
   * Gets the browser past both checks:
   *
   * - The sandbox interstitial ("This website is hosted in a sandbox
   *   environment"), which Pantheon serves to browsers but not to curl. Its
   *   Continue button sets this same cookie.
   * - The GCDN challenge: send the token on every request to the site under
   *   test (pages, assets and XHRs). The token is chosen per request, so a
   *   run that outlasts the current token switches to the next one. Tokens
   *   come from botBypassPlugin.js.
   */
  const bypassInBrowser = (tokens) => {
    cy.setCookie('Deterrence-Bypass', '1', { domain: hostname });
    if (!tokens) {
      return;
    }
    // Match the site's host and scheme only: the token must not reach
    // third parties or go over plain http to an https site.
    cy.intercept({ hostname, https: new URL(baseUrl).protocol === 'https:' }, (req) => {
      const token = selectToken(tokens);
      if (token) {
        req.headers[token.header_name] = token.token;
      }
    });
  };

  /**
   * Cypress clears intercepts before each test, and a spec's before() hooks
   * run outside any test: ahead of the first test's beforeEach(), or, in a
   * nested describe(), after earlier tests have finished. So the bypass is
   * set up in a root before() and beforeEach(), and cy.visit() sets it up
   * again whenever a test has started or finished since it last was.
   */
  let bypassReady = false;
  const resetBypass = () => {
    bypassReady = false;
  };
  Cypress.on('test:before:run', resetBypass);
  Cypress.on('test:after:run', resetBypass);

  const ensureBypass = () =>
    readTokens().then((tokens) => {
      requestTokens = tokens;
      bypassInBrowser(tokens);
      bypassReady = true;
    });

  before(() => {
    ensureBypass();
  });

  beforeEach(() => {
    ensureBypass();
  });

  Cypress.Commands.overwrite('visit', (originalFn, ...args) => {
    if (bypassReady) {
      return originalFn(...args);
    }
    // cy.then() would otherwise time out a slow page at defaultCommandTimeout.
    const options = (typeof args[0] === 'object' ? args[0] : args[1]) || {};
    const timeout = (options.timeout || Cypress.config('pageLoadTimeout')) + 10000;
    return ensureBypass().then({ timeout }, () => originalFn(...args));
  });
}
