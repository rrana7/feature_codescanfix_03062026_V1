describe('Dataflows Component Tests', () => {
    beforeEach(() => {
        // Logs in before each test
        cy.login();
        cy.get('button').contains('Projects').click();
    });

    it('shows validation errors for empty required fields', () => {
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
        cy.xpath('//*[@id="klc-page"]/main/nav[1]/div/div[2]/div[1]/div/button[1]/span[3]/i').click();
        cy.get('button').contains('Submit').click();
        cy.get('.error-alert').should('contain', 'Please fill in all required fields.');
    });

    it('allows the user to create a dataflow in etl project', () => {
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
        cy.xpath('//*[@id="klc-page"]/main/nav[1]/div/div[2]/div[1]/div/button[1]/span[3]/i').click();

        //Fill the form
        cy.get('input[name="dataFlowName"]').type('New Flow Name 01');
        cy.get('textarea[name="dataFlowDescription"]').type('Description of the new flow');

        cy.get('button').contains('Submit').click();

        // Dialog should not exist after submit
        cy.get('[data-cy="dataflow-dialog"]').should('not.exist');
    });

    it('allows the user to create a dataflow in rules project', () => {
        cy.get('.cy-test').filter(':contains("Rules Project 01")').click();
        cy.xpath('//*[@id="klc-page"]/main/nav[1]/div/div[2]/div[1]/div/button[1]/span[3]/i').click();

        //Fill the form
        cy.get('input[name="dataFlowName"]').type('New Rules Flow');
        cy.get('textarea[name="dataFlowDescription"]').type('Description of the new rules flow');

        cy.get('button').contains('Submit').click();

        // Dialog should not exist after submit
        cy.get('[data-cy="dataflow-dialog"]').should('not.exist');
    });

    it('displays error if duplicate dataflow name', () => {
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
        cy.xpath('//*[@id="klc-page"]/main/nav[1]/div/div[2]/div[1]/div/button[1]/span[3]/i').click();

        //Fill the form
        cy.get('input[name="dataFlowName"]').type('New Flow Name 01');
        cy.get('textarea[name="dataFlowDescription"]').type('Description of the new flow');

        cy.get('button').contains('Submit').click();
        cy.get('.error-alert').should('contain', 'Backend error adding data flow.');
    });

    it('allows the user to select a dataflow', () => {
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
        cy.get('.cy-dataflow-test').filter(':contains("New Flow Name 01")').click();
        cy.get('[data-cy="dataflow-title"]').should('have.text', 'New Flow Name 01');
    });
    
});
