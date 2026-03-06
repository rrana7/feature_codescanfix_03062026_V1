// ***********************************************
// This example commands.js shows you how to
// create various custom commands and overwrite
// existing commands.
//
// For more comprehensive examples of custom
// commands please read more here:
// https://on.cypress.io/custom-commands
// ***********************************************
//
//
// -- This is a parent command --
// Cypress.Commands.add('login', (email, secret) => { ... })
//
//
// -- This is a child command --
// Cypress.Commands.add('drag', { prevSubject: 'element'}, (subject, options) => { ... })
//
//
// -- This is a dual command --
// Cypress.Commands.add('dismiss', { prevSubject: 'optional'}, (subject, options) => { ... })
//
//
// -- This will overwrite an existing command --
// Cypress.Commands.overwrite('visit', (originalFn, url, options) => { ... })
Cypress.Commands.add('login', (username = Cypress.env('TEST_USERNAME') || 'testuser', pwd = Cypress.env('TEST_USER_PWD')) => {
    cy.visit('http://localhost:8080/login');
    cy.get('input[name="usernameEmail"]').type(username);
    cy.get('input[name="password"]').type(pwd);
    cy.get('button').contains('LOG IN').click();
    cy.url().should('include', '/');
})