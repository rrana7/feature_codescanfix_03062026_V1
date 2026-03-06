describe('Login Component Tests', () => {
  beforeEach(() => {
    cy.visit('http://localhost:8080/login');
  });

  it('allows the user to log in', () => {
    // Fill in the username and credential fields
    cy.get('input[name="usernameEmail"]').type('testuser');
    cy.get('input[name="password"]').type('Qwer1234');

    // Submit the form by clicking the LOG IN button
    cy.get('button').contains('LOG IN').click();

    // Check if the user is redirected to the home page or dashboard
    cy.url().should('include', '/');
  });

  it('shows an error message on failed login', () => {
    // Input invalid credentials
    cy.get('input[name="usernameEmail"]').type('wronguser@example.com');
    cy.get('input[name="password"]').type('wrongpassword');

    // Submit the form
    cy.get('button').contains('LOG IN').click();

    // Check for an error alert
    cy.get('.v-alert').should('contain', 'Invalid username or password. Please try again');
  });
});
