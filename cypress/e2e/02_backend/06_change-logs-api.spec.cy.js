describe('ChangeLogs API Routes', () => {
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
  
    // Test the POST /changeLogs route
    it('should create a new change log', () => {
      const newChangeLog = {
        jiraId: 'JIRA-1234',
        comments: 'This is a comment for the change log',
        projectName: 'TestProject',
        projectVersion: '1.0.0',
        dataFlowName: 'TestDataFlow',
        user: 'testuser'
      };
  
      cy.request({
        method: 'POST',
        url: 'changeLogs',
        headers: {
          'cookie': `csrfToken=${csrfToken}`,
          'csrf-token': csrfToken
        },
        body: newChangeLog
      }).then((response) => {
        expect(response.status).to.eq(200);
        expect(response.body).to.have.property('jiraId', newChangeLog.jiraId); // Assumes response has a 'success' flag
      });
    });
  
    // Negative test for POST /changeLogs with missing fields
    it('should handle missing fields error', () => {
      const incompleteChangeLog = {
        jiraId: '',
        comments: 'This is a comment for the change log',
        projectName: 'TestProject',
        projectVersion: '',
        dataFlowName: '',
        user: 'testuser'
      };
  
      cy.request({
        method: 'POST',
        url: 'changeLogs',
        headers: {
          'cookie': `csrfToken=${csrfToken}`,
          'csrf-token': csrfToken
        },
        body: incompleteChangeLog,
        failOnStatusCode: false
      }).then((response) => {
        expect(response.status).to.eq(500);
      });
    });

  });
  