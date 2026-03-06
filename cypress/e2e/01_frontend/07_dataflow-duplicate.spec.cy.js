describe('Dataflow Duplicate Tests', () => {
    beforeEach(() => {
        // Logs in before each test
        cy.login();

        // Select a project
        cy.get('button').contains('Projects').click();
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
    });

    it('should duplicate a dataflow', () => {
        // Select a dataflow
        cy.get('.cy-dataflow-test').filter(':contains("New Flow Name 01")').click();
        cy.get('[data-cy="duplicate-flow"]').click();

        // check if the duplicate dataflow dialog is visisble
        cy.get('[data-cy="duplicate-dialog"]').should('be.visible');
        cy.get('.v-card-title').contains('New Dataflow Name'); 

        // Enter the new dataflow name and submit
        cy.get('input[name="newDataFlowName"]').type('Duplicate_Test');
        cy.get('[data-cy="save-duplicate-flow"]').click();

        // Dialog should not exist after submit
        cy.get('[data-cy="duplicate-dialog"]').should('not.exist');
    })

    it('should display validation error with missing name', () => {
        // Check if the dialog is open
        cy.get('.cy-dataflow-test').filter(':contains("New Flow Name 01")').click();
        cy.get('[data-cy="duplicate-flow"]').click();
        cy.get('[data-cy="duplicate-dialog"]').should('be.visible');
    
        // Attempt to submit without entering name
        cy.get('[data-cy="save-duplicate-flow"]').click();
    
        // Ensure the validation error is displayed
        cy.get('.v-alert').should('be.visible').should('contain.text', 'Error in saving dataflow');
    });

    it('delete the duplicate dataflow', () => {
        // select a dataflow
        cy.contains('.v-list-item', 'Duplicate_Test').within(() => {
            cy.get('[data-cy ="delete-dataflow-btn"]').click();
        });
        cy.get('.delete-confirm').click();
    });
})