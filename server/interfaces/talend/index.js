const service = require('./service.js');

async function run(filePath) {
  const jsonData = await service.main(filePath);
  return jsonData;
}

module.exports = {
  run
};
