![shrubs](https://github.com/kanopi/shrubs/assets/5177009/e0d0ed6e-7e08-43be-9c82-69119bb19ab5)

# Shrubs (Drupal Cypress Support Commands)

Common support commands for Cypress when interacting with Drupal.

*Table of Contents*
* [Requirements](#requirements)
* [Installation](#installation)
* [Upgrading to Cypress 16](#upgrading-to-cypress-16)
* [Available Commands](#available-commands)
* [Pantheon bot protection](#pantheon-bot-protection)
* [Issues](#issues)
* [Maintainers](#maintainers)

## Requirements

* Cypress installed on your local or CI.
* @TODO Document how we have Cypress set up.

## Installation

### Install/update composer installers.

Add two entries in composer.json for an install-type and its path:

```
"installer-types": ["cypress-support"],
"installer-paths": {
 // existing entries omitted...
 "tests/cypress/cypress/support/{$name}": [
   "type:cypress-support"
 ]
}
```

### Tell Cypress where to import the tests

In the `support` folder for where your Cypress tests are located, edit `commands.js` and add the
following:

```
// Import commands.js using ES2015 syntax:
import './shrubs/commands'
```

### Upgrading to Cypress 16

Cypress 16 removed `Cypress.env()` and `cy.exec()`. Shrubs handles both, but a project moving to Cypress 16 needs these changes:

1. **Update Shrubs** to a release with Cypress 16 support: `composer update kanopi/shrubs`.
2. **Use Node 22 or later.** Cypress 16 requires Node `^22`, `^24` or `>=26`. Update `.nvmrc` (or wherever your project pins Node for Cypress) and the Node version your CI installs for the Cypress job.
3. **Update Cypress** in `package.json` (for example `"cypress": "^16.5.0"`), then run `npm install` and commit the lockfile.
4. **Register the Drush task** in `cypress.config.js`. On Cypress 16, `cy.drush()` runs Drush through a `drushExec` task instead of `cy.exec()`; without it, `cy.drush()` fails with an unknown-task error:

   ```js
   module.exports = defineConfig({
     e2e: {
       setupNodeEvents(on, config) {
         require('./cypress/support/shrubs/plugin')(on, config);
       },
     },
   });
   ```

   Keep any tasks you already register. If you also use the [Pantheon bot protection](#pantheon-bot-protection) plugin, register the task first, then `return botBypassPlugin(config);`:

   ```js
   setupNodeEvents(on, config) {
     require('./cypress/support/shrubs/plugin')(on, config);
     return botBypassPlugin(config);
   },
   ```

5. **Check your own specs and support files** for `Cypress.env(` and `cy.exec(`, for example with `grep -rn "Cypress\.env(\|cy\.exec(" cypress/`. Replace `Cypress.env('KEY')` with `cy.env(['KEY']).then((env) => ...)`; `cy.env()` is a command, so it yields its values rather than returning them. Replace `cy.exec()` with a `cy.task()` registered in `setupNodeEvents`. Code that read `Cypress.env('logMessages')` to get `cy.logAndStore()` messages no longer sees them; use `cy.logSummary()`.

Environment values need no change: `cypress.env.json`, `CYPRESS_*` variables and `--env` still work, and `cy.drush()` reads them with `cy.env()`.

Cypress 15 and earlier keep using `cy.exec()` and `Cypress.env()`, and need no config change.

### Requiring Shrubs using Composer

The Shrubs repository is available via Packagist.

Once you have completed the steps above, run the following command:

`composer require kanopi/shrubs`

### Update your CI process to...
@TODO (See what Paul did on Parks)

## Available Commands

### Drupal Cypress autocomplete
Will select the first match from an autocomplete field.
```
cy.autocomplete('input[data-drupal-selector="edit-field-episode-show-0-target-id"]', 'Term Name')
```

### Drupal Cypress ckEditor get
Gets the value of a ckeditor instance.
```
cy.ckeditorGet('#edit-body-wrapper').should('contain', 'hello world')
```

### Drupal Cypress ckEditor type
Set the value of a ckeditor instance.
```
cy.ckeditorType('#field_body-wrapper', 'hello world');
```

### Drupal Cypress drush
Runs Drush commands in multiple environments.
With the correct configuration it can target the following:
* Docksal
* Lando
* DDEV
* Pantheon
* Tugboat

```
cy.drush('status');
```

#### Config examples
Set these in `cypress.env.json`, as `CYPRESS_*` environment variables or with `--env`. They are read with `cy.env()` on Cypress 15.10 and later, including Cypress 16, and with `Cypress.env()` on older versions. On Cypress 16 the command runs through the `drushExec` task (see [Upgrading to Cypress 16](#upgrading-to-cypress-16)); `options` are passed through as they were to `cy.exec()` (`failOnNonZeroExit`, `timeout`, `env`, `log`).
**Docksal**
```json
{
  "DRUSH_IS_DOCKSAL" : true
}
```
**Lando**
```json
{
  "DRUSH_IS_LANDO" : true
}
```
**DDEV**
```json
{
  "DRUSH_IS_DDEV" : true
}
```
**Pantheon**

In the format of `PANTHEON_SITE_ID.ENVIRONMENT_ID`
```json
{
  "DRUSH_IS_PANTHEON" : "mysite.pr-123"
}
```
**Tugboat**
* `DRUSH_IS_TUGBOAT` is your [Tugboat token](https://docs.tugboatqa.com/tugboat-cli/set-an-access-token/index.html)
* `TUGBOAT_INSTANCE_ID` is the ID of the specific Tugboat instance that is targeted [$TUGBOAT_PREVIEW_ID](https://docs.tugboatqa.com/reference/environment-variables/index.html#image-specific-variables)
```json
{
  "DRUSH_IS_TUGBOAT" : "12345abcdef",
  "TUGBOAT_INSTANCE_ID" : "1234567890"
}
```
##### Tugboat CLI

The Tugboat CLI needs a little extra help being installed in AMD64 architecture. For example if you are install the CLI within a CI/CD system like CircleCI or GitHub Actions.

```bash
sudo dpkg --add-architecture amd64
sudo apt-get update
sudo apt-get install libc6:amd64 libstdc++6:amd64
wget https://dashboard.tugboatqa.com/cli/linux/tugboat.tar.gz
sudo tar -zxf tugboat.tar.gz -C /usr/local/bin/
```

### Drupal Cypress login
Login through the default Drupal login form.
Sets a default login but also passing custom login details

```
cy.login(); // login as a default user.
cy.login('user', 'password'); // as a specific user
```

Assuming there is some other process to create the user.

### Drupal Cypress login as a specific user
Uses a Drush one time login links to login as a specific user.
```
cy.loginOneTimeLink('myusername');
```

### Drupal Cypress logout
Logs out of the current session
```
cy.logout();
```

### Ajax Click

There a clicks that can generate a blocking ajax request. I.E. Opening modals or
slideouts that load content with an ajax request.

The function will wrap an intercept/wait combination around the click to make
sure the tests don't continue until the ajax request as completed.

It's also meant to deal with the anti-pattern of using [wait()](https://docs.cypress.io/guides/references/best-practices#Unnecessary-Waiting) for clicks that trigger ajax requests.

**Example**
```
cy.ajaxClick("a.product-name", '/jsonapi/*/**')
```

This replaces code that would look like this.

```
const jsonApiRequest5 = 'jsonApiRequest' + Math.random();
cy.intercept('GET', '/jsonapi/*/**').as(jsonApiRequest5)
cy.get('a.product-name').click();
cy.wait('@' + jsonApiRequest5).its('response.statusCode').should('eq', 200)
```
or
```
cy.get('a.product-name').click();
cy.wait(5000)
```

### Drupal Cypress add item to media library
Uploads a file to the media library and selects it in the field.

Can optionally set the type of media uploaded if there is more than one type available.

Files are expected to be in the `fixtures` folder at the same level as `support` and
`e2e`.  In most cases, that will be `/tests/cypress/cypress/fixtures`.
```
cy.mediaLibraryAdd('#field_media_assets-media-library-wrapper', 'sample.png');
cy.mediaLibraryAdd('#field_media_assets-media-library-wrapper', 'sample.mp3', 'audio');
```

### Drupal Cypress select item in the media library
Open a media browser modal and selects an existing media item

Can optionally set the type of media uploaded if there is more than one type available.

Files are expected to be in the `fixtures` folder.

```
cy.mediaLibrarySelect('#field_media_assets-media-library-wrapper', 'sample.png');
cy.mediaLibrarySelect('#field_media_assets-media-library-wrapper', 'sample.png', 'image');
```

### Drupal Cypress upload file
Upload a file through a file field
Files should be in the `fixtures` folder.
```
cy.uploadFile('#file-field-wrapper', 'example.png');`
```

### logAndStore(message)
Logs a message and stores it in an internal array to be retrieved later using
`cy.logSummary();`

```
cy.logAndStore('This is a log message.');
```

### logSummary()

Outputs all stored log messages at the end of a test run.

```
cy.logSummary();
```

Example with after() Hook
```
describe('Example Test with log summary', () => {
  beforeEach(() => {
    cy.visit('/example-page');
  });

  it('should log multiple steps', () => {
    cy.logAndStore('Step 1: Visiting the page.');
    cy.logAndStore('Step 2: Clicking a button.');
    cy.logAndStore('Step 3: Validating output.');
  });

  after(() => {
    cy.logSummary();
  });
});
```

## Pantheon bot protection

Pantheon blocks Cypress on two fronts:

* **Sandbox interstitial.** Since [May 2025](https://docs.pantheon.io/release-notes/2025/05/interstitial-pages),
  sandbox sites serve browsers a "hosted in a sandbox environment" page. Its Continue button sets a
  `Deterrence-Bypass` cookie.
* **Global CDN bot protection.** The CDN challenges headless browsers unless each request carries a
  bot-bypass token from [terminus-gcdn-plugin](https://github.com/pantheon-systems/terminus-gcdn-plugin).
  A site has a `current` token and a `next` one whose windows overlap.

The files in `pantheon/` handle both. Tokens are sent only to the site under test, never to third-party
hosts, and are chosen per request: `current` until five minutes before it expires, then `next`, so a run
that crosses the expiry keeps working.

### 1. Load the support file

In `support/e2e.js`:

```js
import './shrubs/pantheon/support'
```

This sets the `Deterrence-Bypass` cookie on the site's host before each test, in a spec's own
`before()` hooks and on any `cy.visit()` between tests, and sends the bot-bypass header when tokens
are loaded (step 2): on page loads, assets and XHRs through `cy.intercept()`, and on `cy.request()`
calls to the site's host, which `cy.intercept()` never sees. If a `cy.request()` fails, the token is
replaced with `REDACTED` in the error, so it stays out of CI logs and reports. It replaces the older
`visit()` overwrite with a `Deterrence-Bypass` visit header, which covered `cy.visit()` only.

### 2. Load the tokens in `cypress.config.js`

```js
const { botBypassPlugin } = require("./cypress/support/shrubs/pantheon/botBypassPlugin");

module.exports = defineConfig({
  e2e: {
    setupNodeEvents(on, config) {
      return botBypassPlugin(config);
    },
  },
});
```

`botBypassPlugin` reads the file named by `BOT_BYPASS_TOKENS_FILE` and fails the run before any spec
starts if no token in it is usable. Without the variable it does nothing, so local runs need no tokens.

### 3. Fetch the tokens in CI

```bash
terminus -n self:plugin:install pantheon-systems/terminus-gcdn-plugin:^0.5
terminus -n gcdn:bot-bypass "$TERMINUS_SITE" --format=json > /tmp/bot-bypass-tokens.json
export BOT_BYPASS_TOKENS_FILE=/tmp/bot-bypass-tokens.json
```

Keep the file outside any folder CI stores as an artifact: the tokens are secrets.

For tools outside Cypress, `botBypassHeader.js` prints the header to send now, and exits non-zero when no
token is usable:

```bash
SHRUBS=tests/cypress/cypress/support/shrubs
# "x-pantheon-bot-bypass: <token>", for curl -H
curl -I -H "$(node $SHRUBS/pantheon/botBypassHeader.js)" "$SITE_URL"
# {"x-pantheon-bot-bypass": "<token>"}, e.g. for the ci-tools orb's pa11y/sdtt extra-headers
node $SHRUBS/pantheon/botBypassHeader.js --json > /tmp/bot-bypass-headers.json
```

### Tests

The token selection and `cy.request()` rules have unit tests that need only Node:

```bash
node --test pantheon/*.test.js
```

## Issues
For issues and support, please use the issue queue at https://www.drupal.org/project/issues/shrubs?categories=All

## Maintainers

Current maintainers:
 * [thejimbirch](https://www.drupal.org/u/thejimbirch)
 * [paulsheldrake](https://www.drupal.org/u/paulsheldrake)

This project is sponsored by:
 * [Kanopi studios](https://www.drupal.org/kanopi-studios)
