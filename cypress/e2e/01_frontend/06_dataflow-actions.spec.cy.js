describe('Dataflows Actions Tests', () => {
    beforeEach(() => {
        // Logs in before each test
        cy.login();

        // Select a project
        cy.get('button').contains('Projects').click();
    });

    it('should be able to import a etl dataflow', () => {
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
        cy.get('.cy-dataflow-test').filter(':contains("New Flow Name 01")').click();
        cy.xpath('//*[@id="klc-page"]/main/div/div[2]/div[2]/div[1]/button[4]').click();

        cy.get('[data-cy="import-type-dropdown"]').should('be.visible').click();

        cy.wait(500);

        cy.contains('.v-list-item', 'JSON File').click();

        // Upload a file
        const fileName = 'sample.json';
        cy.fixture(fileName).then(fileContent => {
            cy.get('[data-cy="import-dialog"] input[type="file"]')
                .attachFile({
                    fileContent,
                    fileName,
                    mimeType: 'application/json'
                });
        });

        cy.get('[data-cy="import-dialog"] [data-cy="submit-import"]').click(); // Submit the import
        cy.get('[data-cy="import-dialog"]').should('not.exist');

        // Enable jira tracking for etl flow
        cy.get('[data-cy="settings-btn"]').click();
        cy.get('[data-cy="settings-modal"]').should("be.visible");

        cy.get('[data-cy="jira-tracking"]').within(() => {
            cy.get('input[type="radio"]').check('true', { force: true });
        });
        cy.get('[data-cy="jira-tracking"]').within(() => {
            cy.get('input[type="radio"]').should('be.checked').and('have.value', 'true');
        });

        cy.get('[data-cy="settings-modal"]').find('[data-cy="save-settings"]').click();
        cy.wait(500);
        cy.get('[data-cy="settings-modal"]').should("not.exist");

        // save the dataflow by adding change log
        cy.get('[data-cy="save-flow').click();

        cy.wait(500);

        cy.get('[data-cy="checkin-event-dialog"]').should('be.visible');

        cy.get('[data-cy="jira-issue-id-input"]').type('JIRA-1234');

        cy.get('[data-cy="comments-input"]').type('This is a comment for the change log.');

        cy.get('[data-cy="save-button"]').click();
    });

    it('should be able to save node properties', () => {
        // Select a dataflow
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
        cy.get('.cy-dataflow-test').filter(':contains("New Flow Name 01")').click();

        // Adjust the dataflow
        cy.xpath('//*[@id="data-flow-canvas"]/div/div[3]/button[3]').click();

        // Input node values
        cy.xpath('//*[@id="data-flow-canvas"]/div/div[1]/div[1]/div/div[2]/div[1]/div/div[1]/div/div[1]/div[2]').click();
        cy.wait(500);

        cy.get('[data-cy="select-credentials"]').should('be.visible').click();
        cy.wait(500);

        cy.contains('.v-list-item', '- Add New Credentials -').click();
        cy.get('[data-cy="credentials-name"]').type('Test Sandbox');
        cy.get('[data-cy="accessKeyId"]').type(Cypress.env('AWS_ACCESS_KEY'));
        cy.get('[data-cy="secretAccessKey"]').type(Cypress.env('AWS_SECRET_KEY'));
        cy.get('[data-cy="save-credentials-btn"]').click();

        cy.get('[data-cy="save-node"]').click();
        cy.get('.v-alert').should('contain', 'Saved node properties.');

        // Input node values
        cy.xpath('//*[@id="data-flow-canvas"]/div/div[1]/div[1]/div/div[2]/div[2]/div/div[1]/div/div[1]/div[2]').click();
        cy.wait(500);

        cy.get('[data-cy="select-credentials"]').should('be.visible').click();

        cy.wait(500);

        cy.contains('.v-list-item', 'Test Sandbox').click();

        cy.get('[data-cy="save-node"]').click();
        cy.get('.v-alert').should('contain', 'Saved node properties.');

        // Input node values
        cy.xpath('//*[@id="data-flow-canvas"]/div/div[1]/div[1]/div/div[2]/div[3]/div/div[1]/div/div[1]/div[2]').click();
        cy.wait(500);

        cy.get('[data-cy="select-credentials"]').should('be.visible').click();

        cy.wait(500);

        cy.contains('.v-list-item', 'Test Sandbox').click();

        cy.get('[data-cy="save-node"]').click();
        cy.get('.v-alert').should('contain', 'Saved node properties.');

        // Output node values
        cy.xpath('//*[@id="data-flow-canvas"]/div/div[1]/div[1]/div/div[2]/div[15]/div/div[1]/div/div[1]/div[2]').click();
        cy.wait(500);

        cy.get('[data-cy="select-connection"]').should('be.visible').click();
        cy.wait(500);

        cy.contains('.v-list-item', '- Add New Connection -').click();
        cy.get('[data-cy="connection-name"]').type('Test DB');
        cy.get('[data-cy="database-name"]').find('input').type('kyc_demo.db');
        cy.get('[data-cy="save-db-btn"]').click();

        cy.get('[data-cy="save-node"]').click();
        cy.get('.v-alert').should('contain', 'Saved node properties.');

        // Output node values
        cy.xpath('//*[@id="data-flow-canvas"]/div/div[1]/div[1]/div/div[2]/div[17]/div/div[1]/div/div[1]/div[2]').click();
        cy.wait(500);

        cy.get('[data-cy="select-connection"]').should('be.visible').click();

        cy.wait(500);

        cy.contains('.v-list-item', 'Test DB').click();

        cy.get('[data-cy="save-node"]').click();
        cy.get('.v-alert').should('contain', 'Saved node properties.');

        // Output node values
        cy.xpath('//*[@id="data-flow-canvas"]/div/div[1]/div[1]/div/div[2]/div[16]/div/div[1]/div/div[1]/div[2]').click();
        cy.wait(500);

        cy.get('[data-cy="select-credentials-output"]').should('be.visible').click();

        cy.wait(500);

        cy.contains('.v-list-item', 'Test Sandbox').click();

        cy.get('[data-cy="save-node"]').click();
        cy.get('.v-alert').should('contain', 'Saved node properties.');

        // Save the dataflow
        cy.get('[data-cy="save-flow').click();

        cy.wait(500);
        // cy.get('[data-cy="checkin-event-dialog"]').should('be.visible');
        // cy.get('[data-cy="jira-issue-id-input"]').type('Saved node properties');
        // cy.get('[data-cy="save-button"]').click();
    });

    it('should save environment variables', () => {
        // Select a dataflow
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
        cy.get('.cy-dataflow-test').filter(':contains("New Flow Name 01")').click();

        cy.get('[data-cy="env-vars-btn"]').click();

        cy.get('[data-cy="add-new-variable"]').click();
        cy.get('[data-cy="add-new-variable"]').click();
        cy.get('[data-cy="add-new-variable"]').click();

        const testVariables = [
            { key: 's3_prefix', value: 'demos/know-your-client/data' },
            { key: 's3_bucket_name', value: 'kpmg-low-code' },
            { key: 'actg_prd', value: '202504' },
        ];

        // Add values to each row
        testVariables.forEach((variable, index) => {
            cy.get('tbody tr').eq(index).within(() => {
                cy.get('[data-cy="variable-name"]').type(variable.key);
                cy.get('[data-cy="variable-value"]').type(variable.value);
            });
        });

        // Save environment variables
        cy.get('[data-cy="save-env-vars"]').click();
        cy.get('[data-cy="env-vars-dialog"]').should('not.exist');

         // Save the dataflow
        cy.get('[data-cy="save-flow').click();

        cy.wait(500);
        // cy.get('[data-cy="checkin-event-dialog"]').should('be.visible');
        // cy.get('[data-cy="jira-issue-id-input"]').type('Saved environment properties');
        // cy.get('[data-cy="save-button"]').click();

    })

    it('should execute the dataflow and download execution results', () => {
        // Select a dataflow
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
        cy.get('.cy-dataflow-test').filter(':contains("New Flow Name 01")').click();

        // Execute the flow
        cy.get('[data-cy="execute-flow"]').click();
        cy.wait(35000);

        // Check if the execution result is visible
        cy.get('[data-cy="execution-result-tab"]').contains('output_ineligible').parent().should('be.visible');
        cy.get('[data-cy="execution-result-tab"]').contains('triage_ineligible').parent().should('be.visible');
        cy.get('[data-cy="execution-result-tab"]').contains('output_eligible').parent().should('be.visible');

        // Click the download button
        cy.get('[data-cy="download-execution-result"]').click();
        cy.wait(300);
        
        // Verify if the file is downloaded
        const downloadedFilename = 'output_eligible.zip';
        cy.task('fileExists', downloadedFilename).should('be.true');
        
        cy.task('deleteFile', downloadedFilename);
    })

    it('should be able to generate code for the etl dataflow', () => {
        // Select a dataflow
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
        cy.get('.cy-dataflow-test').filter(':contains("New Flow Name 01")').click();

        // Test for YAML File
        cy.get('[data-cy="generate-code"]').click();
        cy.get('[data-cy="generate-code-dialog"]').should('be.visible');
        cy.get('[data-cy="select-code-type"]').should('be.visible').click();

        cy.contains('.v-list-item', 'YAML File').click();

        cy.get('[data-cy="generate-submit"]').click();
        cy.get('[data-cy="generate-code-dialog"]').should('not.exist');
        cy.wait(500);

        // Verify if the file is downloaded
        const downloadedYAMLFilename = 'WebProject01_100_GeneratedOutput.zip';
        cy.task('fileExists', downloadedYAMLFilename).should('be.true');

        // Test for JSON File
        cy.get('[data-cy="generate-code"]').click();
        cy.get('[data-cy="generate-code-dialog"]').should('be.visible');
        cy.get('[data-cy="select-code-type"]').should('be.visible').click();

        cy.contains('.v-list-item', 'JSON File').click();

        cy.get('[data-cy="generate-submit"]').click();
        cy.get('[data-cy="generate-code-dialog"]').should('not.exist');
        cy.wait(500);

        // Verify if the file is downloaded
        const downloadedJSONFilename = 'WebProject01_100_GeneratedOutput.zip';
        cy.task('fileExists', downloadedJSONFilename).should('be.true');

        // Test for Python File
        cy.get('[data-cy="generate-code"]').click();
        cy.get('[data-cy="generate-code-dialog"]').should('be.visible');
        cy.get('[data-cy="select-code-type"]').should('be.visible').click();

        cy.contains('.v-list-item', 'Python (PySpark) Code').click();
        
        // Ensure the checkbox is checked
        cy.get('[data-cy="change-log"]').find('input[type="checkbox"]').check().should('be.checked');

        cy.get('[data-cy="generate-submit"]').click();
        cy.get('[data-cy="generate-code-dialog"]').should('not.exist');
        cy.wait(500);

        // Verify if the file is downloaded
        const downloadedPysparkFilename = 'WebProject01_100_GeneratedOutput.zip';
        cy.task('fileExists', downloadedPysparkFilename).should('be.true');

        // Check contents of the zip file
        const changeLogFileName = 'WebProject01_100_NewFlowName01_changeLog.md';
        cy.task('readZipFile', downloadedPysparkFilename).then((zipEntries) => {
            expect(zipEntries).to.include('NewFlowName01.py');
            expect(zipEntries).to.include(changeLogFileName);
        });
        cy.task('deleteFile', downloadedPysparkFilename);
    })

    it('should be able to import a rules dataflow', () => {
        cy.get('.cy-test').filter(':contains("Rules Project 01")').click();
        cy.get('.cy-dataflow-test').filter(':contains("New Rules Flow")').click();
        cy.xpath('//*[@id="klc-page"]/main/div/div[2]/div[2]/div[1]/button[4]').click();

        cy.get('[data-cy="import-type-dropdown"]').should('be.visible').click();

        cy.wait(500);

        cy.contains('.v-list-item', 'Legacy KLC Project JSON File').click();

        // Upload a file
        const fileName = 'LegacyKLC_DTUDemo_V1.json';
        cy.fixture(fileName).then(fileContent => {
            cy.get('[data-cy="import-dialog"] input[type="file"]')
                .attachFile({
                    fileContent,
                    fileName,
                    mimeType: 'application/json'
                });
        });

        cy.get('[data-cy="import-dialog"] [data-cy="submit-import"]').click(); // Submit the import

        // Enable Jira tracking for rules flow
        cy.get('[data-cy="settings-btn"]').click();
        cy.get('[data-cy="settings-modal"]').should("be.visible");

        cy.get('[data-cy="jira-tracking"]').within(() => {
            cy.get('input[type="radio"]').check('true', { force: true });
        });
        cy.get('[data-cy="jira-tracking"]').within(() => {
            cy.get('input[type="radio"]').should('be.checked').and('have.value', 'true');
        });

        cy.get('[data-cy="settings-modal"]').find('[data-cy="save-settings"]').click();

        cy.get('[data-cy="settings-modal"]').should("not.exist");

        // save the dataflow by adding change log
        cy.get('[data-cy="import-dialog"]').should('not.exist');

        cy.get('[data-cy="save-flow').click();

         cy.wait(500);

        cy.get('[data-cy="checkin-event-dialog"]').should('be.visible');

        cy.get('[data-cy="jira-issue-id-input"]').type('JIRA-1234');

        cy.get('[data-cy="comments-input"]').type('This is a comment for the change log.');

        cy.get('[data-cy="save-button"]').click();
    });

    it('should be able to save node properties and execute the rules flow', () => {
        // Select a dataflow
        cy.get('.cy-test').filter(':contains("Rules Project 01")').click();
        cy.get('.cy-dataflow-test').filter(':contains("New Rules Flow")').click();

        // Ensure the dataflow canvas is visible
        cy.get('#data-flow-canvas').should('be.visible');

        // Adjust the dataflow
        cy.xpath('//*[@id="data-flow-canvas"]/div/div[3]/button[3]').click();

        // Execute the dataflow
        cy.get('[data-cy="execute-flow"]').click();
        cy.wait(1000);

        // Check if the execution result is visible
        cy.get('[data-cy="execution-result-tab"]').contains('output_data').parent().should('be.visible');

        // Click the download button
        cy.get('[data-cy="download-execution-result"]').click();
        cy.wait(200);
        // Verify if the file is downloaded
        const downloadedFilename = 'output_data.zip';
        cy.task('fileExists', downloadedFilename).should('be.true');
    
        // Delete the file
        cy.task('deleteFile', downloadedFilename);
    });

    it('should be able to generate code for the rules dataflow', () => {
        // Select a dataflow
        cy.get('.cy-test').filter(':contains("Rules Project 01")').click();
        cy.get('.cy-dataflow-test').filter(':contains("New Rules Flow")').click();

        // Test for JSON File
        cy.get('[data-cy="generate-code"]').click();
        cy.get('[data-cy="generate-code-dialog"]').should('be.visible');
        cy.get('[data-cy="select-code-type"]').should('be.visible').click();

        cy.contains('.v-list-item', 'JSON File').click();

        // Ensure the checkbox is checked
        cy.get('[data-cy="change-log"]').find('input[type="checkbox"]').check().should('be.checked');

        cy.get('[data-cy="generate-submit"]').click();
        cy.get('[data-cy="generate-code-dialog"]').should('not.exist');
        cy.wait(500);

        // Verify if the file is downloaded
        const downloadedJSONFilename = 'RulesProject01_100_GeneratedOutput.zip';
        cy.task('fileExists', downloadedJSONFilename).should('be.true');
        const changeLogFileName = 'RulesProject01_100_NewRulesFlow_changeLog.md';

        // Check contents of the zip file
        cy.task('readZipFile', downloadedJSONFilename).then((zipEntries) => {
            expect(zipEntries).to.include('NewRulesFlow.json');
            expect(zipEntries).to.include(changeLogFileName);
        });
        
        // Test for JavaScript (Node.js) Code File
        cy.get('[data-cy="generate-code"]').click();
        cy.get('[data-cy="generate-code-dialog"]').should('be.visible');
        cy.get('[data-cy="select-code-type"]').should('be.visible').click();

        cy.contains('.v-list-item', 'JavaScript (Node.js) Code').click();

        cy.get('[data-cy="generate-submit"]').click();
        cy.get('[data-cy="generate-code-dialog"]').should('not.exist');
        cy.wait(500);

        // Verify if the file is downloaded
        const downloadedNodeJsFilename = 'RulesProject01_100_GeneratedOutput.zip';
        cy.task('fileExists', downloadedNodeJsFilename).should('be.true');

        cy.task('deleteFile', downloadedNodeJsFilename);
    })

    it('should be able to generate bpmn for the rules dataflow', () => {
        // Select a dataflow
        cy.get('.cy-test').filter(':contains("Rules Project 01")').click();
        cy.get('.cy-dataflow-test').filter(':contains("New Rules Flow")').click();

        // Test for JSON File
        cy.get('[data-cy="generate-code"]').click();
        cy.get('[data-cy="generate-code-dialog"]').should('be.visible');
        cy.get('[data-cy="select-code-type"]').should('be.visible').click();

        cy.contains('.v-list-item', 'BPMN').click();

        // Ensure the checkbox is checked
        cy.get('[data-cy="change-log"]').find('input[type="checkbox"]').check().should('be.checked');

        cy.get('[data-cy="generate-submit"]').click();
        cy.get('[data-cy="generate-code-dialog"]').should('not.exist');
        cy.wait(500);

        // Verify if the file is downloaded
        const downloadedBPMNFilename = 'RulesProject01_100_GeneratedBPMN.zip';
        cy.task('fileExists', downloadedBPMNFilename).should('be.true');
        const changeLogFileName = 'RulesProject01_100_NewRulesFlow_changeLog.md';

        // Check contents of the zip file
        cy.task('readZipFile', downloadedBPMNFilename).then((zipEntries) => {
            expect(zipEntries).to.include(changeLogFileName);
        });

        cy.task('deleteFile', downloadedBPMNFilename);
    })

    

    it('displays an error when required fields are missing', () => {
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
        // Create a dataflow
        cy.xpath('//*[@id="klc-page"]/main/nav[1]/div/div[2]/div[1]/div/button[1]/span[3]/i').click();

        //Fill the form
        cy.get('input[name="dataFlowName"]').type('New Flow Name 02');
        cy.get('textarea[name="dataFlowDescription"]').type('Description of the new flow');

        cy.get('button').contains('Submit').click();

        cy.xpath('//*[@id="klc-page"]/main/div/div[2]/div[2]/div[1]/button[4]').click();

        // Attempt to submit without selecting a file or file type
        cy.get('[data-cy="import-dialog"] [data-cy="submit-import"]').click();

        // Check for an error alert
        cy.get('[data-cy="import-dialog"] .v-alert').should('contain.text', 'Both fields are required.');

        //clean up the dataflow
        cy.get('[data-cy="import-dialog"] [data-cy="cancel-import"]').click();

        cy.contains('.v-list-item', 'New Flow Name 02').within(() => {
            cy.get('[data-cy ="delete-dataflow-btn"]').click();
        });
        cy.get('.delete-confirm').click();
    });

    it('rejects unsupported file types', () => {
        cy.get('.cy-test').filter(':contains("Web Project 01")').click();
        // Create a dataflow
        cy.xpath('//*[@id="klc-page"]/main/nav[1]/div/div[2]/div[1]/div/button[1]/span[3]/i').click();

        //Fill the form
        cy.get('input[name="dataFlowName"]').type('New Flow Name 02');
        cy.get('textarea[name="dataFlowDescription"]').type('Description of the new flow');

        cy.get('button').contains('Submit').click();

        cy.xpath('//*[@id="klc-page"]/main/div/div[2]/div[2]/div[1]/button[4]').click();

        // Select file type
        cy.get('[data-cy="import-type-dropdown"]').should('be.visible').click();

        cy.wait(500);

        cy.contains('.v-list-item', 'JSON File').click();


        // Upload an unsupported file type
        cy.get('[data-cy="import-dialog"] input[type="file"]').attachFile('sample.txt');

        // Check for an error message
        cy.get('[data-cy="import-dialog"] .v-alert').should('contain.text', 'Please upload a JSON, YAML, or Talend Item file');

        //clean up the dataflow
        cy.get('[data-cy="import-dialog"] [data-cy="cancel-import"]').click();
        cy.contains('.v-list-item', 'New Flow Name 02').within(() => {
            cy.get('[data-cy ="delete-dataflow-btn"]').click();
        });
        cy.get('.delete-confirm').click();
    });

})