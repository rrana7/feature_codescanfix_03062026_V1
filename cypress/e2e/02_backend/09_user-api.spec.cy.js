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
  
    it('gets a list of users', () => {
      cy.request({
        method: 'GET',
        url: 'users',
        headers: {
          'cookie': `csrfToken=${csrfToken}`,
          'csrf-token': csrfToken
        }
      }).then((response) => {
        expect(response.status).to.eq(200);
        expect(response.body.length).to.be.greaterThan(0)
      });
    });
  
    it('creates a new user', () => {
      const newUser = {
        username: 'testUser20',
        email: 'testuser20@example.com',
        password: Cypress.env('NEW_USER_PWD')
      };
  
      cy.request({
        method: 'POST',
        url: 'users',
        headers: {
          'cookie': `csrfToken=${csrfToken}`,
          'csrf-token': csrfToken
        },
        body: newUser
      }).then((response) => {
        // Check that the server responds with a 201 Created status
        expect(response.status).to.eq(200);
  
        // Check that the response body contains the expected username and email
        expect(response.body.username).to.eq(newUser.username);
        expect(response.body.email).to.eq(newUser.email);
  
        // If your response includes an ID or any other data, you can perform additional checks
        expect(response.body).to.have.property('_id');
      });
    });

    it('updates an existing user', () => {
        let updateObj = {
            username: "testUser20"
        };
        updateObj[`entitlements.isApplicationManager`] = false;
        cy.request({
            method: 'PATCH',
            url: 'users/testUser20',
            headers: {
              'cookie': `csrfToken=${csrfToken}`,
              'csrf-token': csrfToken
            },
            body: updateObj
          }).then((response) => {
            expect(response.status).to.eq(200);
          })
    })

    it('resets the password of an existing user', () => {
        let updateObj = {
            username: "testUser20",
            oldPassword: Cypress.env('NEW_USER_PWD'),
            newPassword: Cypress.env('NEW_USER_PWD'),
            confirmPassword: Cypress.env('NEW_USER_WRONG_CONFIRM_PWD')
        }
        cy.request({
            method: 'POST',
            url: 'resetPassword',
            headers: {
              'cookie': `csrfToken=${csrfToken}`,
              'csrf-token': csrfToken
            },
            body: updateObj
          }).then((response) => {
            expect(response.status).to.eq(200);
          })
    })

    it('deletes an existing user', () => {
        cy.request({
            method: 'DELETE',
            url: 'users/testUser20',
            headers: {
              'cookie': `csrfToken=${csrfToken}`,
              'csrf-token': csrfToken
            }
          }).then((response) => {
            expect(response.status).to.eq(200);
          })
    })
  });
  