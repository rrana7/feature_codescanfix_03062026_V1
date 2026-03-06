describe('Reset Credentials Functionality Tests', () => {
    beforeEach(() => {
        // Visit the login page where the form is located
        cy.visit('http://localhost:8080/login');
        
        // Navigate to the Reset Credentials tab, ensuring correct selection of the tab
        cy.get('[role="tab"]').contains('Reset Password').click();
    });

    it('shows error messages for empty username field after attempting to change credentials', () => {
        // Click the reset credentials button without entering any details
        cy.get('.ml-auto').contains('RESET PASSWORD').click();
        
        // Assert that an error message is shown for user not found
        cy.get('.error-alert').should('contain', 'User not found');
    });

    it('shows an error if the new credentials do not match', () => {
        // Fill in the form fields with test data
        cy.get('input[name="username"]').type('testuser');
        cy.get('input[name="oldPassword"]').type('oldPassword123');
        cy.get('input[name="newPassword"]').type('newPassword123');
        cy.get('input[name="confirmPassword"]').type('differentPassword123');
        
        // Click the reset credentials button
        cy.get('.ml-auto').contains('RESET PASSWORD').click();
        
        // Assert that an error message is shown for credential mismatch
        cy.get('.error-alert').should('contain', 'Passwords do not match');
    });

    it('shows an error if the old credential is not correct', () => {
        // Fill in the form fields with test data including an incorrect old credential
        cy.get('input[name="username"]').type('testuser');
        cy.get('input[name="oldPassword"]').type('oldPassword123');
        cy.get('input[name="newPassword"]').type('newPassword123');
        cy.get('input[name="confirmPassword"]').type('newPassword123');
        
        // Click the reset credentials button
        cy.get('.ml-auto').contains('RESET PASSWORD').click();
        
        // Assert that an error message is shown for incorrect old credential
        cy.get('.error-alert').should('contain', 'Old Password is incorrect');
    });

    it('allows a successful credential change when valid information is provided', () => {
        // Fill in the form fields with valid test data
        cy.get('input[name="username"]').type('testuser');
        cy.get('input[name="oldPassword"]').type('Password@123');
        cy.get('input[name="newPassword"]').type('Qwer1234');
        cy.get('input[name="confirmPassword"]').type('Qwer1234');
        
        // Intercept the API call for changing the credentials
        cy.intercept('POST', 'resetPassword').as('changeCredentialsRequest');
        
        // Click the reset credentials button
        cy.get('.ml-auto').contains('RESET PASSWORD').click();
        
        // Wait for and check the response of the intercepted request to ensure it's successful
        cy.wait('@changeCredentialsRequest').its('response.statusCode').should('eq', 200);
        
        // Check for a success message indicating successful credential change
        cy.get('.success-alert').should('contain', 'Password Changed Successfully!');
    });
});
