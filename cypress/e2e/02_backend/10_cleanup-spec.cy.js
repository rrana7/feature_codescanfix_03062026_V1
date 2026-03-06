describe('Cleanup Tests', () => {

    beforeEach(() => {
        cy.login();
    });

    it('allows user to delete an etl dataflow', () => {
        cy.get('button').contains('Projects').click();
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
        // select a dataflow
        cy.contains('.v-list-item', 'New Flow Name 01').within(() => {
            cy.get('[data-cy ="delete-dataflow-btn"]').click();
        });
        cy.get('.delete-confirm').click();
    });

    it('allows user to delete an rules dataflow', () => {
      cy.get('button').contains('Projects').click();
      cy.get('.cy-test').filter(':contains("Rules Project 01")').click();
      // select a dataflow
      cy.contains('.v-list-item', 'New Rules Flow').within(() => {
          cy.get('[data-cy ="delete-dataflow-btn"]').click();
      });
      cy.get('.delete-confirm').click();
  });

    it('allows the user to delete a etl project', () => {
        // Open the projects dropdown menu
        cy.get('button').contains('Projects').click();

        cy.contains('.v-list-item', 'Web Project 01').within(() => {
            cy.get('.delete-project-btn').click();
        });
        cy.get('.delete-confirm').click();
    });

    it('allows the user to delete a rules project', () => {
      // Open the projects dropdown menu
      cy.get('button').contains('Projects').click();

      cy.contains('.v-list-item', 'Rules Project 01').within(() => {
          cy.get('.delete-project-btn').click();
      });
      cy.get('.delete-confirm').click();
  });

    it('should delete a role', () => {
        cy.get(".settings-menu").click();
        cy.wait(100);
        cy.get(".settings-label").click();
        cy.url().should('include', 'settings');
        const roleToDelete = 'New Manager';

        cy.get('[data-cy="role-table"]').contains('tr', roleToDelete)
          .within(() => {
            cy.get('.role-delete-btn').click();
          });

          cy.get('[data-cy="delete-role-dialog"]').should('be.visible')
          .and('contain', 'Are you sure you want to delete role?')
          .and('contain', roleToDelete);

          cy.get('[data-cy="confirm-delete-role"]').click();

        // Ensure the dialog is closed
        cy.get('[data-cy="delete-role-dialog"]').should('not.exist');

        // Optionally, assert the disappearance of the user row or check API call for deletion
        cy.get('[data-cy="role-table"]').should('not.contain', roleToDelete);
    })

    
})

