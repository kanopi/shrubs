const logMessages = require('./logMessages');

Cypress.Commands.add("logAndStore", (message) => {
  cy.log(message);
  logMessages.push(message);
});
