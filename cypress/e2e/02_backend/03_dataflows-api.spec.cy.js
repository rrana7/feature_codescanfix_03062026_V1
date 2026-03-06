describe('Data Flow API Routes', () => {
    const projectName = 'TestProject';
    const projectVersion = '1.0.0';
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

    // Test the GET /projects/:projectName/:projectVersion/dataflows route
    it('should return a list of data flows', () => {
        cy.request({method: "GET",
            url: `projects/${projectName}/${projectVersion}/dataflows`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            }
        }).then((response) => {
              expect(response.status).to.eq(200);
              expect(response.body).to.be.an('array');
          });
    });

    // Test the POST /projects/:projectName/:projectVersion/dataflows route
    it('should create a new data flow', () => {
        const newFlow = {
            dataFlowName: 'NewFlow',
            dataFlowDescription: 'This is a new data flow.'
        };

        cy.request({
            method: 'POST', 
            url: `projects/${projectName}/${projectVersion}/dataflows`, 
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: newFlow
        })
          .then((response) => {
              expect(response.status).to.eq(201);
              expect(response.body.name).to.eq(newFlow.dataFlowName);
          });
    });

    // Negative test for POST /dataflows with missing fields
    it('should handle missing fields error', () => {
        const incompleteFlow = {
            dataFlowName: 'IncompleteFlow'
            // Missing description
        };

        cy.request({
            method: 'POST',
            url: `projects/${projectName}/${projectVersion}/dataflows`,
            body: incompleteFlow,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            failOnStatusCode: false
        }).then((response) => {
            expect(response.status).to.eq(400);
            expect(response.body.error).to.eq('Missing required fields');
        });
    });

    // // Test the DELETE /projects/:projectName/:projectVersion/dataflows/:dataFlowName route
    // it('should delete a data flow', () => {
    //     const dataFlowName = 'NewFlow';

    //     cy.request({
    //         method: 'DELETE', 
    //         url: `projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}`,
    //         headers: {
    //             'cookie': `csrfToken=${csrfToken}`,
    //             'csrf-token': csrfToken
    //         }
    //     }).then((response) => {
    //           expect(response.status).to.eq(204);
    //       });
    // });

    // Negative test for DELETE /dataflows with missing dataFlowName
    it('should handle missing dataFlowName in delete API', () => {
        cy.request({
            method: 'DELETE',
            url: `projects/${projectName}/${projectVersion}/dataflows/`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            failOnStatusCode: false
        }).then((response) => {
            expect(response.status).to.eq(204);
        });
    });
});
