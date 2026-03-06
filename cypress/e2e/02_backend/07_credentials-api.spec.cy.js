describe('Credentials API Routes', () => {
    let csrfToken;

    beforeEach(() => {
        cy.request({
            method: 'GET',
            url: 'http://localhost:8080/api/csrf-token'
        }).then((response) => {
            const setCookieHeader = response.headers['set-cookie'];
            csrfToken = setCookieHeader[0].split(';')[0].split('=')[1];
        });
    });

    // Test the GET /credentials route
    it('should return a list of credentials', () => {
        cy.request({
            method: 'GET',
            url: 'credentials',
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            }
        }).then((response) => {
            expect(response.status).to.eq(200);
            expect(response.body).to.be.an('array');
        });
    });

    // Test the POST /credentials route
    it('should create a new credential', () => {
        const newCredential = {
            credentialsType: 'aws',
            credentialsName: 'TestAWSKeys',
            credentialsData: { accessKeyId: 'testaccesskey', secretAccessKey: 'testsecretkey' }
        };

        cy.request({
            method: 'POST',
            url: 'credentials',
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: newCredential
        }).then((response) => {
            expect(response.status).to.eq(201);
            expect(response.body).to.have.property('name', newCredential.credentialsName);
        });
    });

    // Negative test for POST /credentials with missing fields
    it('should handle missing fields error', () => {
        const incompleteCredential = {
            credentialsType: 'aws',
            credentialsName: ''
        };

        cy.request({
            method: 'POST',
            url: 'credentials',
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: incompleteCredential,
            failOnStatusCode: false
        }).then((response) => {
            expect(response.status).to.eq(400);
            expect(response.body.error).to.eq('Missing required fields');
        });
    });

    // Test the GET /credentials/:credentialsType/:credentialsName route
    it('should return a credential', () => {
        const credentialsType = 'aws';
        const credentialsName = 'TestAWSKeys';

        cy.request({
            method: 'GET',
            url: `credentials/${credentialsType}/${credentialsName}`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            }
        }).then((response) => {
            expect(response.status).to.eq(200);
            expect(response.body).to.have.property('accessKeyId');
            expect(response.body).to.have.property('secretAccessKey');
        });
    });

    // Negative test for GET /credentials/:credentialsType/:credentialsName with non-existent credential
    it('should handle credentials not found error', () => {
        const credentialsType = 'aws';
        const credentialsName = 'NonExistentCredential';

        cy.request({
            method: 'GET',
            url: `credentials/${credentialsType}/${credentialsName}`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            failOnStatusCode: false
        }).then((response) => {
            expect(response.status).to.eq(500);
            expect(response.body.error).to.eq('Internal Server Error');
        });
    });

    // Test the PUT /credentials/:credentialsType/:credentialsName route
    it('should update a credential', () => {
        const credentialsType = 'aws';
        const credentialsName = 'TestAWSKeys';
        const updatedCredentialData = {
            credentialsData: { accessKeyId: 'updatedaccesskey', secretAccessKey: 'updatedsecretkey' }
        };

        cy.request({
            method: 'PUT',
            url: `credentials/${credentialsType}/${credentialsName}`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: updatedCredentialData
        }).then((response) => {
            expect(response.status).to.eq(200);
            expect(response.body).to.have.property('name');
            expect(response.body).to.have.property('data');
        });
    });

    // Negative test for PUT /credentials/:credentialsType/:credentialsName with missing fields
    it('should handle missing fields error on update', () => {
        const credentialsType = 'aws';
        const credentialsName = 'TestAWSKeys';

        cy.request({
            method: 'PUT',
            url: `credentials/${credentialsType}/${credentialsName}`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: {},
            failOnStatusCode: false
        }).then((response) => {
            expect(response.status).to.eq(400);
            expect(response.body.error).to.eq('Missing required fields');
        });
    });

    // Negative test for PUT /credentials/:credentialsType/:credentialsName with non-existent credential
    it('should handle credentials not found error on update', () => {
        const credentialsType = 'aws';
        const credentialsName = 'NonExistentCredential';
        const updatedCredentialData = {
            credentialsData: { accessKeyId: 'updatedaccesskey', secretAccessKey: 'updatedsecretkey' }
        };

        cy.request({
            method: 'PUT',
            url: `credentials/${credentialsType}/${credentialsName}`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: updatedCredentialData,
            failOnStatusCode: false
        }).then((response) => {
            expect(response.status).to.eq(500);
            expect(response.body.error).to.eq('Internal Server Error');
        });
    });

    // Test the DELETE /credentials/:credentialsType/:credentialsName route
    it('should delete a credential', () => {
        const credentialsType = 'aws';
        const credentialsName = 'TestAWSKeys';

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

    // Negative test for DELETE /credentials/:credentialsType/:credentialsName with non-existent credential
    it('should handle credentials not found error on delete', () => {
        const credentialsType = 'aws';
        const credentialsName = 'NonExistentCredential';

        cy.request({
            method: 'DELETE',
            url: `credentials/${credentialsType}/${credentialsName}`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            failOnStatusCode: false
        }).then((response) => {
            expect(response.status).to.eq(500);
            expect(response.body.error).to.eq('Internal Server Error');
        });
    });
});
