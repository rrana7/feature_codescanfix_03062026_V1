describe('Register User Tests', () => {
    beforeEach(() => {
        // Visit the page where the component is rendered
        cy.visit('http://localhost:8080/login');
        // Click on the "Register" tab
        cy.get('[role="tab"]').contains('Register').click();
    });

    it('Displays error if credentials do not match', () => {
        // Input valid username, email, and valid credential but mismatched confirm value
        cy.get('input[name="username"]').type('testuser');
        cy.get('input[name="email"]').type('testuser@example.com');
        cy.get('input[name="password"]').eq(1).type('Password@123');
        cy.get('input[name="confirmPassword"]').type('Password@321');
        cy.get('.ml-auto').contains('REGISTER').click();
        cy.get('.alert-error').should('contain', 'Passwords do not match.');
    });

    it('Registers a new user successfully', () => {
        // Input valid data
        cy.get('input[name="username"]').type('testuser');
        cy.get('input[name="email"]').type('testuser@example.com');
        cy.get('input[name="password"]').eq(1).type('Password@123');
        cy.get('input[name="confirmPassword"]').type('Password@123');

        cy.intercept('POST', 'users').as('createUserRequest');
        cy.get('.ml-auto').contains('REGISTER').click();
        
        // Check for successful submission alert
        cy.get('.success-alert').should('contain', 'User Registered Successfully!');
        
        // Verify the API call
        cy.wait('@createUserRequest').its('response.statusCode').should('eq', 200);
    });

    it('Displays error if user already exixts', () => {
        // Input valid data
        cy.get('input[name="username"]').type('testuser');
        cy.get('input[name="email"]').type('testuser@example.com');
        cy.get('input[name="password"]').eq(1).type('Password@123');
        cy.get('input[name="confirmPassword"]').type('Password@123');
        cy.get('.ml-auto').contains('REGISTER').click();
        cy.get('.alert-error').should('contain', 'User already exists');
    });
});
