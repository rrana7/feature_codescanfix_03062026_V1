describe('User Permissions Tests', () => {
    beforeEach(() => {
        cy.login();
        
        // Clicks on Settings Button
        cy.get(".settings-menu").click();
        cy.wait(100);
        cy.get(".settings-label").click();
        cy.url().should('include', 'settings');
    });

    it('should update application-manager entitlement', () => {
        cy.get('[data-cy="user-row"]:last').within(() => {
            // Update the "Application Manager" entitlement
            cy.get('[data-cy="application-manager-cell"]').within(() => {
                cy.get('.v-checkbox input[type="checkbox"]').should('not.be.disabled').check().should('be.checked');
                cy.get('.v-checkbox input[type="checkbox"]').uncheck().should('not.be.checked');
                cy.wait(200);
                cy.get('.v-checkbox input[type="checkbox"]').check().should('be.checked');
            });
    
        });
    });
   
    it('should check if updated application-manager entitlement is applied to the user', () => {
        cy.login('TestUser01', 'Qwer1234');

        cy.wait(200);
        cy.get(".settings-menu").click();
        cy.wait(200);
        cy.get(".settings-label").click();
        cy.url().should('include', 'settings');
        cy.get('[data-cy="user-management-heading"]').should('be.visible');
    })

    it('should update Create/Upload Project entitlement', () => {
        cy.get('[data-cy="user-row"]:last').within(() => {
        
            // Update the "Create/Upload Project" entitlement
            cy.get('[data-cy="create-upload-cell"]').within(() => {
                cy.get('.v-checkbox input[type="checkbox"]').should('not.be.disabled').check().should('be.checked');
                cy.get('.v-checkbox input[type="checkbox"]').uncheck().should('not.be.checked');
            });
        });
    });

    it('should check if updated Create/Upload entitlement is applied to the user', () => {
        cy.login('TestUser01', 'Qwer1234');

        cy.wait(200);
        cy.get('[data-cy="create-project-btn"]').should('not.exist');

        cy.get('button').contains('Projects').click();
        cy.get('.cy-test').filter(':contains("Test Project 01")').click();

        cy.get('[data-cy="create-dataflow-btn"]').should('not.exist');

        cy.get('.cy-dataflow-test').filter(':contains("DF_01")').click();
        cy.get('[data-cy="import-flow-btn"]').should('not.exist');

    })

    it('should update Update Project entitlement', () => {
        cy.get('[data-cy="user-row"]:last').within(() => {
    
            // Update the "Update Project" entitlement
            cy.get('[data-cy="update-cell"]').within(() => {
                cy.get('.v-checkbox input[type="checkbox"]').should('not.be.disabled').check().should('be.checked');
                cy.get('.v-checkbox input[type="checkbox"]').uncheck().should('not.be.checked');
            });
    
        });
    });

    it('should check if Update entitlement is applied to the user', () => {
        cy.login('TestUser01', 'Qwer1234');

        cy.wait(200);
        cy.get('button').contains('Projects').click();
        cy.get('.cy-test').filter(':contains("Test Project 01")').click();

        cy.get('.cy-dataflow-test').filter(':contains("DF_01")').click();
        cy.get('[data-cy="save-flow"]').should('not.exist');

    })

    it('should update Delete Project entitlement', () => {
        cy.get('[data-cy="user-row"]:last').within(() => {
    
            // Update the "Delete Project" entitlement
            cy.get('[data-cy="delete-cell"]').within(() => {
                cy.get('.v-checkbox input[type="checkbox"]').should('not.be.disabled').check().should('be.checked');
                cy.get('.v-checkbox input[type="checkbox"]').uncheck().should('not.be.checked');
            });
    
        });
    });

    it('should check if Delete entitlement is applied to the user', () => {
        cy.login('TestUser01', 'Qwer1234');

        cy.wait(200);
        cy.get('button').contains('Projects').click();

        cy.contains('.v-list-item', 'Test Project 01').within(() => {
            cy.get('.delete-project-btn').should('not.exist');
        });

        cy.get('.cy-test').filter(':contains("Test Project 01")').click();

        cy.contains('.v-list-item', 'DF_01').within(() => {
            cy.get('[data-cy ="delete-dataflow-btn"]').should('not.exist');
        });

    })

    it('should update Generate Code entitlement', () => {
        cy.get('[data-cy="user-row"]:last').within(() => {
    
            // Update the "Generate Code" entitlement
            cy.get('[data-cy="generate-cell"]').within(() => {
                cy.get('.v-checkbox input[type="checkbox"]').should('not.be.disabled').check().should('be.checked');
                cy.get('.v-checkbox input[type="checkbox"]').uncheck().should('not.be.checked');
            });
    
        });
    });

    it('should check if Generate Code entitlement is applied to the user', () => {
        cy.login('TestUser01', 'Qwer1234');

        cy.wait(200);
        cy.get('button').contains('Projects').click();

        cy.get('.cy-test').filter(':contains("Test Project 01")').click();
        cy.get('.cy-dataflow-test').filter(':contains("DF_01")').click();

        cy.get('[data-cy="generate-code-btn"]').should('not.exist');
    
    })

    it('should disable all entitlement checkboxes when a valid role is selected', () => {
        // Select the last user row for simplicity
        const userRowSelector = '[data-cy="user-row"]:last';
        
        // Open the role dropdown and select a role (assuming roles are not dynamic for simplicity)
        cy.get(`${userRowSelector} [data-cy="role-select"]`).click();
        cy.get('.v-overlay__content .v-list-item').contains('New Manager').click();

        // Check if checkboxes are disabled
        cy.get('[data-cy="user-row"]:last').find('.v-checkbox input[type="checkbox"]') 
        .each(($el, index) => {
            if (index > 0) {
                cy.wrap($el).should('be.disabled')
            }
        })
    });

    it('should delete a user', () => {
        const usernameToDelete = 'TestUser01';

        cy.get('[data-cy="user-table"]').contains('tr', usernameToDelete)
          .within(() => {
            cy.get('.user-delete-btn').click();
          });

        // Optionally, assert the disappearance of the user row or check API call for deletion
        cy.get('[data-cy="user-table"]').should('not.contain', usernameToDelete);
    });
})