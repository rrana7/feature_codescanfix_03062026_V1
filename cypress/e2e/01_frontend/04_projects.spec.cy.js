describe('Project Component Tests', () => {
    beforeEach(() => {
        // Logs in before each test
        cy.login();
    });

    it('displays validation errors for empty fields', () => {
        cy.get('.create-project-btn').click();
        cy.wait(500);

        // Simulate submission with empty fields
        cy.get('.v-card-actions').contains('Submit').click();

        // Check for validation message
        cy.get('.error-alert').should('contain', 'Please fill in all required fields.');
        cy.wait(500);
    });

    it('creates a new etl project successfully', () => {
        cy.get('.create-project-btn').click();
        cy.wait(200);

        // select dropdown 
        cy.get('[data-cy="project-type"]').click();
        cy.wait(500);

        // Proceed with selection
        cy.contains('.v-list-item', 'Extract, Transform, Load (ETL)').click();
        cy.get('input[name="projectName"]').type('Web Project 01');
        cy.get('textarea[name="projectDescription"]').type('A new project for web development.');
        cy.get('input[name="projectVersion"]').type('1.0.0');

        // Submit the form
        cy.get('.v-card-actions').contains('Submit').click();

        // Dialog should not exist after submit
        cy.get('[data-cy="project-dialog"]').should('not.exist');
    });

    it('creates a new rules project successfully', () => {
        cy.get('.create-project-btn').click();
        cy.wait(200);

        // select dropdown 
        cy.get('[data-cy="project-type"]').click();
        cy.wait(500);

        // Proceed with selection
        cy.contains('.v-list-item', 'Business Rules').click();
        cy.get('input[name="projectName"]').type('Rules Project 01');
        cy.get('textarea[name="projectDescription"]').type('A new rules project.');
        cy.get('input[name="projectVersion"]').type('1.0.0');

        // Submit the form
        cy.get('.v-card-actions').contains('Submit').click();

        // Dialog should not exist after submit
        cy.get('[data-cy="project-dialog"]').should('not.exist');
    });

    it('handles backend failure when creating a project', () => {
        cy.get('.create-project-btn').click();
        cy.wait(500);

        // Fill the form
        cy.get('[data-cy="project-type"]').click();
        cy.wait(500);

        // Proceed with selection
        cy.contains('.v-list-item', 'Extract, Transform, Load (ETL)').click();
        cy.get('input[name="projectName"]').type('Web Project 01');
        cy.get('textarea[name="projectDescription"]').type('A new project for web development.');
        cy.get('input[name="projectVersion"]').type('1.0.0');

        // Submit the form
        cy.get('.v-card-actions').contains('Submit').click();
        
        // Check for the error message
        cy.get('.v-alert').should('contain', 'Backend error creating project.');
    });
    
    it('allows the user to select a project', () => {
        // Open the projects dropdown menu
        cy.get('button').contains('Projects').click();

        // This test will click the given project in the list
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
        cy.wait(500);
        cy.get('[data-cy="project-title"]').should('have.text', 'Web Project 01');
    });
});
