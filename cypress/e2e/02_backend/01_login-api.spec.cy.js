describe('Login API Tests', () => {
    let csrfToken;

    beforeEach(() => {
        // Set up csrf token before each test
        cy.request({
            method: 'GET',
            url: 'http://localhost:8080/api/csrf-token'
          }).then((response) => {
            // Extract the CSRF token from the cookie or body
            const setCookieHeader = response.headers['set-cookie'];
            csrfToken = setCookieHeader[0].split(';')[0].split('=')[1];
          });
    });

    it('successfully logs in with valid credentials', () => {
        cy.request({
            method: 'POST',
            url: 'login',
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: { userName: 'testuser', password: Cypress.env('TEST_USER_PWD') }
        }).then((response) => {
            expect(response.status).to.eq(200);
            expect(response.body).to.have.property('username', 'testuser');
        });
    });

    it('fails to log in with invalid credentials', () => {
        cy.request({
            method: 'POST',
            url: 'login',
            failOnStatusCode: false,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: { userName: 'validUser', password: Cypress.env('TEST_USER_WRONG_PWD') }
        }).then((response) => {
            expect(response.status).to.eq(500);
            expect(response.body.message).to.eq('Invalid username or password. Please try again');
        });
    });

    it('locks the account after 3 consecutive failed login attempts', () => {
        const loginAttempts = Array(2).fill({ userName: 'testuser', password: Cypress.env('TEST_USER_WRONG_PWD') });

        // Make 2 failed login attempts
        cy.wrap(loginAttempts).each((attempt) => {
            cy.request({
                method: 'POST',
                url: 'login',
                failOnStatusCode: false,
                headers: {
                    'cookie': `csrfToken=${csrfToken}`,
                    'csrf-token': csrfToken
                },
                body: attempt
            });
        }).then(() => {
            // The 3rd attempt to check the account lock
            cy.request({
                method: 'POST',
                url: 'login',
                failOnStatusCode: false,
                headers: {
                    'cookie': `csrfToken=${csrfToken}`,
                    'csrf-token': csrfToken
                },
                body: { userName: 'testuser', password: Cypress.env('TEST_USER_WRONG_PWD') }
            }).then((response) => {
                expect(response.body.message).to.eq('Account has been locked due to too many invalid login attempts. Please contact an application admin.');
            });
        });
    });

    it('prevents login if the user is not active', () => {
        cy.request({
            method: 'POST',
            url: 'login',
            failOnStatusCode: false,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: { userName: 'testuser', password: Cypress.env('TEST_USER_WRONG_PWD') }
        }).then((response) => {
            expect(response.status).to.eq(500);
            expect(response.body.message).to.eq('User is not Active. Please contact an application admin!');
        });
    });

    it('resets the state of the test user', () => {
        let updateObj = {
            username: "testuser",
            invalidLoginAttempts: 0,
            isActive: true
        };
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
});
