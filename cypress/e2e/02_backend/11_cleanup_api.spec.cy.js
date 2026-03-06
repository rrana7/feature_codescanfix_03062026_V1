describe('User API Routes', () => {
    let csrfToken;
  
    beforeEach(() => {
      cy.request({
        method: 'GET',
        url: 'http://localhost:8080/api/csrf-token'
      }).then((response) => {
        // Extract the CSRF token from the cookie or body
        const setCookieHeader = response.headers['set-cookie'];
        csrfToken = setCookieHeader[0].split(';')[0].split('=')[1];
      });
    });
  
    it('should delete the test aws credentials', () => {
        const credentialsType = 'aws';
        const credentialsName = 'Test Sandbox';

        cy.request({
            method: 'DELETE',
            url: `credentials/${credentialsType}/${credentialsName}`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            }
        }).then((response) => {
            expect(response.status).to.eq(204);
        });
    });

    it('should delete the test database credentials', () => {
        const credentialsType = 'sqlite3';
        const credentialsName = 'Test DB';

        cy.request({
            method: 'DELETE',
            url: `credentials/${credentialsType}/${credentialsName}`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            }
        }).then((response) => {
            expect(response.status).to.eq(204);
        });
    });
    
    // Test the DELETE /projects/:projectName/:projectVersion/dataflows/:dataFlowName route
    it('should delete a data flow', () => {
        const projectName = 'TestProject';
        const projectVersion = '1.0.0';
        const dataFlowName = 'NewFlow';

        cy.request({
            method: 'DELETE', 
            url: `projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            }
        }).then((response) => {
              expect(response.status).to.eq(204);
          });
    });

    // Test the DELETE /projects/:projectName/:projectVersion/:projectType route
    it('should delete a project', () => {
        const projectName = 'TestProject';
        const projectVersion = '1.0.0';
        const projectType = 'etl';

        cy.request({
            method: 'DELETE',
            url: `projects/${projectName}/${projectVersion}/${projectType}`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
        }).then((response) => {
            expect(response.status).to.eq(204);
        });
    });

    it('should delete the test user', () => {
        cy.request({
            method: 'DELETE',
            url: 'users/testuser',
            headers: {
              'cookie': `csrfToken=${csrfToken}`,
              'csrf-token': csrfToken
            }
          }).then((response) => {
            expect(response.status).to.eq(200);
          })
    })
  });
  