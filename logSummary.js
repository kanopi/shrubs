const logMessages = require('./logMessages');

Cypress.Commands.add("logSummary", () => {
  if (logMessages.length === 0) {
    cy.log("No log messages were stored.");
    return;
  }

  cy.log("Test run completed. Summary of cy.log messages:");
  logMessages.forEach((message) => {
    cy.log(`- ${message}`);
  });

  // Clear stored messages after logging the summary.
  logMessages.length = 0;
});
