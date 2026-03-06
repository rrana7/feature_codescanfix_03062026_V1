describe('Project DataFlow Import API Routes', () => {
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
    const uploadFile = (url, formData, csrfToken) => {
        return new Cypress.Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open('POST', url);
            xhr.setRequestHeader('csrf-token', csrfToken);

            xhr.onload = () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                    resolve(xhr);
                } else {
                    reject(xhr);
                }
            };

            xhr.onerror = () => reject(xhr);
            xhr.send(formData);
        });
    };

    // Test the POST /projects/:projectName/:projectVersion/dataflows/import route
    it('should import a dataflow with JSON file', () => {
        const projectName = 'TestProject';
        const projectVersion = '1.0.0';
        const dataFlowName = 'NewFlow';
        const dataFlowDescription = 'This is a new data flow.';
        const fileType = 'json';
        const fileName = 'sample.json';

        cy.fixture(fileName, 'binary').then((fileContent) => {
            const blob = Cypress.Blob.binaryStringToBlob(fileContent, 'application/json');

            const formData = new FormData();
            formData.append('dataFlowName', dataFlowName);
            formData.append('dataFlowDescription', dataFlowDescription);
            formData.append('fileType', fileType);
            formData.append('file', blob, fileName);

            const url = `projects/${projectName}/${projectVersion}/dataflows/import`;

            uploadFile(url, formData, csrfToken).then((xhr) => {
                const response = JSON.parse(xhr.responseText);
                expect(xhr.status).to.eq(201);
                expect(response.name).to.eq(dataFlowName);
                expect(response.description).to.eq(dataFlowDescription);
                expect(response.data).to.have.property('id');
                expect(response.data).to.have.property('flow');
            }).catch((xhr) => {
                // Handle errors
                console.error('Failed with status', xhr.status);
            });
        });
    });

    // Negative test for POST /projects/:projectName/:projectVersion/dataflows/import with missing fields
    it('should handle missing fields error', () => {
        const projectName = 'TestProject';
        const projectVersion = '1.0.0';

        const formData = new FormData();
        formData.append('dataFlowName', '');
        formData.append('dataFlowDescription', '');
        formData.append('fileType', '');

        const url = `projects/${projectName}/${projectVersion}/dataflows/import`;

        uploadFile(url, formData, csrfToken).then((xhr) => {
            const response = JSON.parse(xhr.responseText);
            expect(xhr.status).to.eq(400);
            expect(response.error).to.eq('Missing required fields');
        }).catch((xhr) => {
            // Handle errors
            console.error('Failed with status', xhr.status);
        });
    });

    // it('should import a dataflow with legacy KLC file', () => {
    //     const projectName = 'TestProject';
    //     const projectVersion = '1.0.0';
    //     const dataFlowName = 'LegacyDataFlow';
    //     const dataFlowDescription = 'A description of the legacy flow';
    //     const fileType = 'legacy-klc';

    //     const fileName = 'legacy-klc.json';
    //     cy.fixture(fileName, 'binary').then((fileContent) => {
    //         const blob = Cypress.Blob.binaryStringToBlob(fileContent, 'application/json');

    //         const formData = new FormData();
    //         formData.append('dataFlowName', dataFlowName);
    //         formData.append('dataFlowDescription', dataFlowDescription);
    //         formData.append('fileType', fileType);
    //         formData.append('file', blob, fileName);

    //         const url = `http://localhost:8080/api/projects/${projectName}/${projectVersion}/dataflows/import`;

    //         uploadFile(url, formData, csrfToken).then((xhr) => {
    //             const response = JSON.parse(xhr.responseText);
    //             expect(xhr.status).to.eq(201);
    //             expect(response).to.have.property('name', dataFlowName);
    //             expect(response).to.have.property('description', dataFlowDescription);
    //             expect(response.data).to.have.property('id');
    //             expect(response.data).to.have.property('flow');
    //         }).catch((xhr) => {
    //             console.error('Failed with status', xhr.status);
    //         });
    //     });
    // });

    it('should handle invalid file type error', () => {
        const projectName = 'TestProject';
        const projectVersion = '1.0.0';
        const dataFlowName = 'NewFlow';
        const dataFlowDescription = 'This is a new data flow.';
        const fileType = 'invalid-type';

        const fileName = 'sample.txt';
        cy.fixture(fileName, 'binary').then((fileContent) => {
            const blob = Cypress.Blob.binaryStringToBlob(fileContent, 'text/plain');

            const formData = new FormData();
            formData.append('dataFlowName', dataFlowName);
            formData.append('dataFlowDescription', dataFlowDescription);
            formData.append('fileType', fileType);
            formData.append('file', blob, fileName);

            const url = `projects/${projectName}/${projectVersion}/dataflows/import`;

            uploadFile(url, formData, csrfToken).then((xhr) => {
                const response = JSON.parse(xhr.responseText);
                expect(xhr.status).to.eq(400);
                expect(response.error).to.eq('Invalid import file type');
            }).catch((xhr) => {
                console.error('Failed with status', xhr.status);
            });
        });
    });
});
