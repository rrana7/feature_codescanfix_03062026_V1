const { defineConfig } = require("cypress");
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const dotenv = require('dotenv');

module.exports = defineConfig({
  video: true,
  viewportWidth: 1920,
  viewportHeight: 1080,
  numTestsKeptInMemory: 1,
  downloadsFolder: "cypress/downloads",
  e2e: {
    experimentalRunAllSpecs: true,
    baseUrl: "http://localhost:8080/api/",
    setupNodeEvents(on, config) {
      dotenv.config();
      
      config.env.AWS_ACCESS_KEY = process.env.AWS_ACCESS_KEY;
      config.env.AWS_SECRET_KEY = process.env.AWS_SECRET_KEY;
      config.env.TEST_USERNAME = process.env.CYPRESS_TEST_USERNAME || 'testuser';
      config.env.TEST_USER_PWD = process.env.CYPRESS_TEST_USER_PWD;
      config.env.TEST_USER_WRONG_PWD = process.env.CYPRESS_TEST_USER_WRONG_PWD;
      config.env.NEW_USER_PWD = process.env.CYPRESS_NEW_USER_PWD;
      config.env.NEW_USER_WRONG_CONFIRM_PWD = process.env.CYPRESS_NEW_USER_WRONG_CONFIRM_PWD;

      on('after:spec', (spec, results) => {
        if (results && results.video) {
          // Do we have failures for any retry attempts?
          const failures = results.tests.some((test) =>
            test.attempts.some((attempt) => attempt.state === 'failed')
          )
          if (!failures) {
            // delete the video if the spec passed and no tests retried
            fs.unlinkSync(results.video)
          }
        }
      }),
      on('task', {
        fileExists(filename) {
          const downloadsFolder = config.downloadsFolder;
          const filePath = path.join(downloadsFolder, filename);
          return fs.existsSync(filePath);
        },
        deleteFile(filename) {
          const filePath = path.join(config.downloadsFolder, filename);
          fs.unlinkSync(filePath);
          return null;
        },
        readZipFile(filename) {
          const downloadsFolder = config.downloadsFolder;
          const filePath = path.join(downloadsFolder, filename);
          if (fs.existsSync(filePath)) {
              const zip = new AdmZip(filePath);
              const zipEntries = zip.getEntries().map(entry => entry.entryName);
              return zipEntries;
          }
          return null;
        }
      });
      return config;
    }
  },
  component: {
    devServer: {
      framework: "vue",
      bundler: "webpack",
    },
  },
});