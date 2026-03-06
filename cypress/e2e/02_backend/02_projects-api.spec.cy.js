describe('Project API Routes', () => {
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

    // Test the GET /projects route
    it('should return a list of projects', () => {
        cy.request({
            method: 'GET',
            url: 'projects',
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            }
        }).then((response) => {
            expect(response.status).to.eq(200);
            expect(response.body).to.be.an('array');
        });
    });

    // Test the POST /projects route
    it('should create a new project', () => {
        const newProject = {
            projectType: 'etl',
            projectName: 'TestProject',
            projectDescription: 'A description of the test project',
            projectVersion: '1.0.0'
        };

        cy.request({
            method: 'POST',
            url: `projects`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: newProject
        }).then((response) => {
            expect(response.status).to.eq(201);
            expect(response.body).to.have.property('projectName', newProject.projectName);
        });
    });

    // Negative test for POST /projects with missing fields
    it('should handle missing fields error', () => {
        const incompleteProject = {
            projectName: 'IncompleteProject',
            projectDescription: 'Missing version and type'
        };

        cy.request({
            method: 'POST',
            url: `projects`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: incompleteProject,
            failOnStatusCode: false
        }).then((response) => {
            expect(response.status).to.eq(400);
            expect(response.body.error).to.eq('Missing required fields');
        });
    });

    // Negative test for DELETE /projects with missing parameters
    it('should handle missing parameters in delete API', () => {
        cy.request({
            method: 'DELETE',
            url: `projects/missingName/1.0.0/etl`,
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
