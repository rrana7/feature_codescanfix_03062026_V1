describe('Role API Routes', () => {
    let csrfToken;
    let roleId;
    beforeEach(() => {
        // Fetch CSRF token before each test
        cy.request({
            method: 'GET',
            url: 'http://localhost:8080/api/csrf-token'
        }).then((response) => {
            const setCookieHeader = response.headers['set-cookie'];
            csrfToken = setCookieHeader[0].split(';')[0].split('=')[1];
        });
    });

    it('gets a list of roles', () => {
        cy.request({
            method: 'GET',
            url: 'roles',
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            }
        }).then((response) => {
            expect(response.status).to.eq(200);
            expect(response.body).to.be.an('array');
        });
    });

    it('creates a new role', () => {
        const newRole = {
            roleName: 'Administrator'
        };

        cy.request({
            method: 'POST',
            url: 'roles',
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: newRole
        }).then((response) => {
            expect(response.status).to.eq(200);
            expect(response.body).to.have.property('roleName', newRole.roleName);
            roleId = response.body._id;
        });
    });

    it('update an existing role', () => {
        const updates = {
            roleName: 'Updated Administrator'
        };
        cy.request({
            method: 'PATCH',
            url: `roles/${roleId}`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: updates
        }).then((response) => {
            expect(response.status).to.eq(200);
            expect(response.body.modifiedCount).to.eq(1);
        });
    });

    it('deletes an existing role', () => {
        cy.request({
            method: 'DELETE',
            url: `roles/${roleId}`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            }
        }).then((response) => {
            expect(response.status).to.eq(200);
        });
    });
});
