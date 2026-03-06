describe('User Component Tests', () => {

    beforeEach(() => {
        // Custom command to log in the user using valid credentials
        cy.login();
        
        // Clicks on the Settings Button to open the settings menu
        cy.get(".settings-menu").click();
        
        // Wait briefly to ensure the settings menu is fully loaded
        cy.wait(100);
        
        // Clicks on the Settings label to navigate to the settings page
        cy.get(".settings-label").click();
        
        // Verify that the URL includes 'settings', confirming navigation to the correct page
        cy.url().should('include', 'settings');
    });

    it('should display a list of users', () => {
        // Wait briefly to allow user list to load
        cy.wait(500);
        
        // Assert that the user table is visible on the page
        cy.get('[data-cy=user-table]').should('be.visible');
        
        // Assert that there is at least one user row in the table
        cy.get('[data-cy=user-row]').should('have.length.at.least', 1);
    });

    it('should create a new user', () => {
        // Click the add user button to open the add user dialog
        cy.get('.add-user-btn').click();
        
        // Fill in the user details in the form
        cy.get('input[name="username"]').type('TestUser01');
        cy.get('input[name="email"]').type('testuser01@gmail.com');
        
        // Submit the form by clicking the Save button
        cy.get('.save-user-btn').click();
        
        // Assert that the add user dialog is no longer visible, indicating successful creation
        cy.get('[data-cy=add-user-dialog]').should('not.exist');
    });

    it('should handle error if user is duplicate', () => {
        // Click the add user button to open the add user dialog
        cy.get('.add-user-btn').click();
        
        // Fill in the user details in the form, using an existing username and email
        cy.get('input[name="username"]').type('TestUser01');
        cy.get('input[name="email"]').type('testuser01@gmail.com');
        
        // Submit the form by clicking the Save button
        cy.get('.save-user-btn').click();
        
        // Assert that an error message is shown indicating the user already exists
        cy.get('.v-alert').should('contain', 'User already exists');
    });

    it('should check if the user has default entitlements', () => {
        // Find the last user row and verify the state of entitlement checkboxes
        cy.get('[data-cy="user-row"]:last').find('.v-checkbox input[type="checkbox"]') 
        .each(($el, index) => {
            // Skip the first index (assumed non-entitlement checkbox)
            if (index > 0) {
                // Verify that the entitlement checkboxes are checked by default
                cy.wrap($el).invoke('prop', 'checked').should('be.true');
            }
        });
    });

    it('should update the entitlements', () => {
        // Find the last user row and toggle the entitlement checkboxes
        cy.get('[data-cy="user-row"]:last').find('.v-checkbox input[type="checkbox"]') 
        .each(($el, index) => {
            // Skip the first index (assumed non-entitlement checkbox)
            if (index > 0) {
                // Validates that checkbox is not disabled and can be checked
                cy.wrap($el).should('not.be.disabled').check().should('be.checked');
                
                // Toggle the checkbox back to unchecked state for verification
                cy.wrap($el).uncheck().should('not.be.checked');
                
                // Wait briefly to allow state change to take effect
                cy.wait(200);
                
                // Toggle the checkbox back to checked state for final confirmation
                cy.wrap($el).check().should('be.checked');
            }
        });
    });
});
