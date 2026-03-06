describe('Project DataFlow Duplicate API Routes', () => {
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

    // Test to duplicate a dataflow
    it('should duplicate a dataflow', () => {
        const projectName = 'Web Project 01';
        const projectVersion = '1.0.0';
        const dataFlowName = 'New Flow Name 01';
        const newDataFlowName = 'DuplicatedDataFlow';

        cy.request({
            method: 'POST',
            url: `projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/duplicate`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: {
                newDataFlowName
            }
        }).then((response) => {
            expect(response.status).to.eq(200);
            expect(response.body).to.have.property('name', newDataFlowName);
        });
    });

    // Negative test for POST /projects/:projectName/:projectVersion/dataflows/:dataFlowName/duplicate with missing fields
    it('should handle missing fields error in duplicate API', () => {
        const projectName = 'Web Project 01';
        const projectVersion = '1.0.0';
        const dataFlowName = 'New Flow Name 01';

        cy.request({
            method: 'POST',
            url: `projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/duplicate`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: {},
            failOnStatusCode: false
        }).then((response) => {
            expect(response.status).to.eq(500);
            // expect(response.body.error).to.eq('Missing required fields');
        });
    });

    it('should handle invalid data flow name error', () => {
        const projectName = 'Web Project 01';
        const projectVersion = '1.0.0';
        const dataFlowName = 'InvalidDataFlow';
        const newDataFlowName = 'DuplicatedDataFlow';

        cy.request({
            method: 'POST',
            url: `http://localhost:8080/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/duplicate`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: {
                newDataFlowName
            },
            failOnStatusCode: false
        }).then((response) => {
            expect(response.status).to.eq(500); // Assuming invalid data flow name results in a server error
            expect(response.body.error).to.eq('Internal Server Error');
        });
    });

    // Test the DELETE /projects/:projectName/:projectVersion/dataflows/:dataFlowName route
    it('should delete the duplicated data flow', () => {
        const projectName = 'Web Project 01';
        const projectVersion = '1.0.0';
        const dataFlowName = 'DuplicatedDataFlow';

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

    it('should generate code for a specific data flow', () => {
        const projectName = 'Web Project 01';
        const projectVersion = '1.0.0';
        const dataFlowName = 'New Flow Name 01';
        const codeType = 'json';
        const includeChangeLog = false;

        cy.request({
            method: 'POST',
            url: `projects/${projectName}/${projectVersion}/dataflows/generateCode`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: {
                codeType,
                dataFlowName,
                includeChangeLog
            }
        }).then((response) => {
            expect(response.status).to.eq(200);
            expect(response.body).to.have.property('fileName');
            expect(response.body).to.have.property('fileType');
        });
    });

    // Negative test for missing required parameters
    it('should handle missing required parameters error in generate code API', () => {
        const projectName = 'Web Project 01';
        const projectVersion = '1.0.0';

        cy.request({
            method: 'POST',
            url: `projects/${projectName}/${projectVersion}/dataflows/generateCode`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: {
                dataFlowName: 'TestDataFlow',
                includeChangeLog: true
            },
            failOnStatusCode: false
        }).then((response) => {
            expect(response.status).to.eq(400);
            expect(response.body.error).to.eq('Missing required parameters');
        });
    });

    it('should handle invalid code type error in generate code API', () => {
        const projectName = 'Web Project 01';
        const projectVersion = '1.0.0';
        const dataFlowName = 'New Flow Name 01';
        const codeType = 'invalid';
        const includeChangeLog = true;

        cy.request({
            method: 'POST',
            url: `projects/${projectName}/${projectVersion}/dataflows/generateCode`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: {
                codeType,
                dataFlowName,
                includeChangeLog
            },
            failOnStatusCode: false
        }).then((response) => {
            expect(response.status).to.eq(500);
            expect(response.body.error).to.eq('Internal Server Error');
        });
    });

    // Test for downloading the dataflow
    it('should download data flow as JSON and changeLog as MD', () => {
        const projectName = 'Web Project 01';
        const projectVersion = '1.0.0';
        const dataFlowName = 'New Flow Name 01';

        cy.request({
            method: 'POST',
            url: `projects/${projectName}/${projectVersion}/dataflows/download`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: {
                dataFlowName
            }
        }).then((response) => {
            expect(response.status).to.eq(200);
            expect(response.body).to.have.property('fileName').that.contains('.zip');
            expect(response.body).to.have.property('fileType').that.eq('application/zip');
        });
    });

    // Test to execute a node
    it('should execute a node within a data flow with etl project type', () => {
        const projectName = 'Web Project 01';
        const projectVersion = '1.0.0';
        const dataFlowName = 'New Flow Name 01';
        const nodeId = 'dndnode_1';
        const projectType = 'etl';
        const nodeData = {
            "id": "dndnode_1",
            "type": "input-file",
            "props": {
            "name": null,
            "alias": "kyc_personal",
            "description": null,
            "dataBackbone": null,
            "fileType": "csv",
            "fileDelimiter": null,
            "fileHasHeaders": "yes",
            "fileSource": "s3",
            "fileName": null,
            "fileData": null,
            "s3Credentials": "Test Sandbox",
            "s3BucketName": "kpmg-low-code",
            "s3FilePath": "demos/know-your-client/data/kyc_personal.csv",
            "fileRowLimit": null,
            "validated": true
            }
        }
        const inputData = {};

        cy.request({
            method: 'POST',
            url: `projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/nodes/${nodeId}/execute`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: {
                projectType,
                nodeData,
                inputData
            }
        }).then((response) => {
            expect(response.status).to.eq(200);
            expect(response.body).to.have.property('nodeId');
        });
    });

    // Negative test case for missing required parameters in execute API
    it('should handle missing required parameters error in execute API', () => {
        const projectName = 'Web Project 01';
        const projectVersion = '1.0.0';
        const dataFlowName = 'New Flow Name 01';
        const nodeId = 'dndnode_1';

        cy.request({
            method: 'POST',
            url: `projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/nodes/${nodeId}/execute`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: {
                projectType: '',
                nodeData: null,
                inputData: null,
                codeType: 'json'
            },
            failOnStatusCode: false
        }).then((response) => {
            expect(response.status).to.eq(500);
        });
    });

    // Test to generate bpmn files for the data flow
    it('should generate bpmn for a specific data flow', () => {
        const projectName = 'Rules Project 01';
        const projectVersion = '1.0.0';
        const dataFlowName = 'New Rules Flow';
        const includeChangeLog = false;

        cy.request({
            method: 'POST',
            url: `projects/${projectName}/${projectVersion}/dataflows/generateBPMN`,
            headers: {
                'cookie': `csrfToken=${csrfToken}`,
                'csrf-token': csrfToken
            },
            body: {
                dataFlowName,
                includeChangeLog
            }
        }).then((response) => {
            expect(response.status).to.eq(200);
            expect(response.body).to.have.property('fileName');
            expect(response.body).to.have.property('fileType');
        });
    });
});
