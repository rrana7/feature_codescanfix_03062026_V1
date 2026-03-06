describe('Role Component Tests', () => {
    let csrfToken

    beforeEach(() => {
        // Get csrf token
        cy.request({
            method: 'GET',
            url: 'http://localhost:8080/api/csrf-token'
        }).then((response) => {
            const setCookieHeader = response.headers['set-cookie'];
            csrfToken = setCookieHeader[0].split(';')[0].split('=')[1];
        });
        // Logs in before each test
        cy.login();
        
        // Clicks on Settings Button
        cy.get(".settings-menu").click();
        cy.wait(100);
        cy.get(".settings-label").click();
        cy.url().should('include', 'settings');
    });

    it('should give isApplicationManager Permission to test user', () => {
        let updateObj = {
            username: "testuser"
        };
        updateObj[`entitlements.isApplicationManager`] = true;
        cy.request({
            method: 'PATCH',
            url: 'users/testuser',
            headers: {
              'cookie': `csrfToken=${csrfToken}`,
              'csrf-token': csrfToken
            },
            body: updateObj
          }).then((response) => {
            expect(response.status).to.eq(200);
          })
    })

    it('should display a list of roles', () => {
        cy.wait(500);
        cy.get('[data-cy=role-table]').should('be.visible');
        cy.get('[data-cy=role-row]').should('have.length.at.least', 1);
    }) 

    it('successfully adds a new role with specific permissions', () => {
        //Click add role Button
        cy.get('[data-cy="add-role"]').click();

        // Input the role name
        cy.get('[data-cy="role-name-input"]').type('New Manager');

        // Set permissions by checking the appropriate checkboxes
        cy.get('[data-cy="create-project-permission"] input[type="checkbox"]').check();
        cy.get('[data-cy="update-project-permission"] input[type="checkbox"]').check();
        cy.get('[data-cy="delete-project-permission"] input[type="checkbox"]').check();

        // Save the role
        cy.get('[data-cy="save-role-button"]').click();

        // Verify the dialog is closed after saving
        cy.get('[data-cy="add-role-dialog"]').should('not.exist');
    });

    it('should handle error if role name is duplicate', () => {
        //Click add role Button
        cy.get('[data-cy="add-role"]').click();

        // Input the role name
        cy.get('[data-cy="role-name-input"]').type('New Manager');

        // Set permissions by checking the appropriate checkboxes
        cy.get('[data-cy="create-project-permission"] input[type="checkbox"]').check();
        cy.get('[data-cy="delete-project-permission"] input[type="checkbox"]').check();
        cy.get('[data-cy="download-project-permission"] input[type="checkbox"]').check();
        
        // Save the role
        cy.get('[data-cy="save-role-button"]').click();

        // Error on duplicate name
        cy.get('.v-alert').should('contain', 'Role already exists');
    })

    it('toggles the permissions switches for a specific role', () => {
        const roleName = 'New Manager';

        // Iterate over each switch related to the specified role
        cy.contains('[data-cy="role-row"]', roleName).within(() => {
            // Permissions to toggle. Adjust selectors based on actual data-cy values or structure.
            const permissions = ['isApplicationManager', 'createProject', 'updateProject', 'deleteProject', 'downloadProject', 'generateCode'];
            
            permissions.forEach(permission => {
                const switchSelector = `[data-cy="${permission}-switch"] input[type="checkbox"]`;
                cy.get(switchSelector).as('switch')
                    .invoke('prop', 'checked')
                    .then((isChecked) => {
                        cy.get('@switch').click();
                        cy.get('@switch').should('have.prop', 'checked', !isChecked);
                    });
            });
        });
    });
})