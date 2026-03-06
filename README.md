# KLC Low Code

An extension of KPMG Low Code (KLC), this module provides users a way to model and validate data transformation processes.

## Description

The platform is an intuitive data analytics tool designed to empower users to consume data from various sources and build complex workflows using drag-and-drop functionality. Users can simulate these workflows and observe outputs at each stage for validation. The platform streamlines data preparation and transformation while supporting the ingestion of data transformation workflows from ETL tools like Talend, which facilitates the transition for clients moving from packaged solutions to cloud-native capabilities. Once workflows are validated, users can generate YAML and PySpark code with a single click, enabling seamless integration and automation in their data processes.

## Initial Setup

1. Clone the repository to your local machine:
    ```sh
    git clone https://github.com/kpmg-us/blaze-modeling-platform.git
    cd blaze-modeling-platform
    ```

2. Install the required dependencies with VPN not connected:
    ```sh
    npm install
    ```

3. Ensure that MongoDB is set up and accessible on your system. For development purposes, download the ZIP file of [MongoDB v8.0.0](https://www.mongodb.com/try/download/community) and extract it into a `mongodb` folder within the project root directory. Additionally, create a new, empty folder within the same directory to store MongoDB data.
    ```plaintext
    project-root/
    └── mongodb/
        ├── MongoDB-8.0.0/
        │   ├── bin/
        │   └── <other-extracted-files-and-folders>/
        └── Data-8.0.0/
    ```

**Note:** Change the port in mongod.cfg to port 38130. Port is defaulted as 27108 
("C:\Program Files\MongoDB\Server\8.0\bin\mongod.cfg")

4. Update the `start-app.bat` script if necessary to match the paths on your system:
    ```bat
    REM Navigate to the MongoDB executable directory
    pushd .\mongodb\MongoDB-8.0.0\bin

    REM Start MongoDB with the specified dbpath and port
    start cmd.exe /k "mongod.exe --port 38130 --dbpath ..\..\Data-8.0.0"--setParameter diagnosticDataCollectionEnabled=false

    REM Return to the original directory
    popd

    REM Start the Node.js front-end server using npm
    start cmd.exe /k "npm run serve"

    REM Start the Node.js backend server using npm
    start cmd.exe /k "node .\server\server.js"
    ```

5. Update the `createLocalEnvironment.js` file with the necessary credentials by filling in the following variables:

    * s3FileStoreAwsCreds: update the accessKeyId and secretAccessKey.
        * Users will also need to add AWS_ACCESS_KEY_ID and AWS_SCRET_ACCESS_KEY_ID if aws cli credentials not configured locally
    * s3SqliteDbAwsCreds: update the accessKeyId and secretAccessKey. (Not Used Currently)
    * genAiChatModelCreds: update the azureOpenAIApiKey.(Not Used Currently)

## Service Provider Configuration

The application supports flexible, independent configuration of each service provider. You can mix and match providers based on your deployment needs by editing `createLocalEnvironment.js`.

### Independent Service Providers

Each service can be configured independently in the `updateEnvFile()` function. Set the following variables at the top of the function:

```javascript
// Storage Provider: AWS (S3), AZURE (ADLS), LOCAL (File System)
const storageProvider = 'AWS';

// Document Database Provider: AWS_DOCUMENTDB, AZURE_COSMOSDB, LOCAL_MONGODB
const documentDBProvider = 'LOCAL_MONGODB';

// Relational Database Provider: LOCAL, SERVER
const relationalDBProvider = 'SERVER';

// LLM Provider: AWS_BEDROCK, AZURE_FOUNDRY, OLLAMA, WORKBENCH
const llmProvider = 'AWS_BEDROCK';

// Embeddings Provider: AWS_BEDROCK, AZURE_FOUNDRY, OLLAMA, WORKBENCH
const embeddingsProvider = 'AWS_BEDROCK';
```

### Common Configuration Scenarios

**Full AWS Stack:**
```javascript
storageProvider = 'AWS'
documentDBProvider = 'AWS_DOCUMENTDB'
relationalDBProvider = 'SERVER'
llmProvider = 'AWS_BEDROCK'
embeddingsProvider = 'AWS_BEDROCK'
```

**Full Azure Stack:**
```javascript
storageProvider = 'AZURE'
documentDBProvider = 'AZURE_COSMOSDB'
relationalDBProvider = 'SERVER'
llmProvider = 'AZURE_FOUNDRY'
embeddingsProvider = 'AZURE_FOUNDRY'
```

**Hybrid (AWS Storage with Azure AI):**
```javascript
storageProvider = 'AWS'
documentDBProvider = 'LOCAL_MONGODB'
relationalDBProvider = 'SERVER'
llmProvider = 'AZURE_FOUNDRY'
embeddingsProvider = 'AZURE_FOUNDRY'
```

**Local Development:**
```javascript
storageProvider = 'LOCAL'
documentDBProvider = 'LOCAL_MONGODB'
relationalDBProvider = 'LOCAL'
llmProvider = 'OLLAMA'
embeddingsProvider = 'OLLAMA'
```

### Credentials Configuration

Update the corresponding credential sections in `createLocalEnvironment.js`:

- **AWS Credentials**: `awsCredentials` (for Bedrock, S3, etc.)
- **Azure Credentials**: `azureCredentials` (for ADLS), `cosmosDBCredentials` (for CosmosDB), `azureAIFoundryCredentials` (for AI Foundry)
- **Local MongoDB**: Configure in `DB_SECRET` environment variable
- **PostgreSQL (Vector DB)**: 
  - Configure credentials in `aiVectDbSecret` (username and password)
  - `LOCAL`: Automatically uses `localhost` with SSL disabled
  - `SERVER`: Automatically uses remote server (currently AWS RDS) with SSL enabled
  - Server hostname is configured in the PostgreSQL Configuration section

6. Generate a `.env` file containing local environment variables:
    ```sh
    node createLocalEnvironment.js
    ```

## Running for Development

1. Run the `start-app.bat` script to start MongoDB, the frontend server, and the backend server. Navigate to the root folder of the Vue project and execute the following:
    ```sh
    .\start-app.bat
    ```

    This script will:
    * Start MongoDB on port `38130` with the specified `dbpath`.
    * Start the Vue.js frontend with hot-reload enabled.
    * Start the Node.js backend server.

## Building for Production

1. Run the `build-app.bat` script to build the application. The new files will be written to a new `build` folder.
    ```sh
    .\build-app.bat
    ```
    
    This script will:
    * Delete the existing `build` folder and then create a new `build` folder.
    * Runs command to build Vue.js front end code.
    * Run script to obfuscate the backend code.

## Creating a Docker Image

### Docker Engine Set up

1. Ensure that Docker is installed and running on your machine. If you are connected to the KPMG VPN, please disable it before proceeding.
    Make Sure of the following Docker Settings:
    * Do not use WSL 2 based engine, if this is turned on (> General), you will need to unistall docker -> remove WSL files from computer -> reinstall docker (if you try to reinstall docker before removing WSL files, docker will automitically use WSL 2 based engine)
    * Use manual proxy configuration (> Advanced > Proxies> Bypass proxy settings for these hosts & domains): registry-1.docker.com,*.docker.com,10.0.0.0/8
    * Set resources (> Resources > Advanced) CPU limit: 3, Memory limit: 1GB, Swap: 1GB, Disk Usage Limit: 475.11GB (default)

### Docker Build

1. Open a new command prompt or terminal and navigate to the directory containing your Dockerfile. Run the following command to create a new Docker image:
    ```sh
    docker build -t kpmg-low-code:latest .
    ```
   This command will build a new Docker image tagged as `kpmg-low-code:latest` using the Dockerfile in the current directory.

2. To test the newly created image, you can run it using the command below. Before running the command, make sure to configure a new `env.list` file with the necessary environment variables.
    ```sh
    docker run --env-file env.list -p 443:443 kpmg-low-code:latest
    ```
   This command will start a new container based on the `kpmg-low-code:latest` image, set the environment variables defined in the `env.list` file, and map port 443 from the container to port 443 on the host machine.

3. Once the container is running, you can access the application in your web browser by navigating to `localhost:443/login`.

**Note:** If your application is connecting to a MongoDB instance running on `localhost` within the container, you need to modify the MongoDB connection hostname in your env.local file. Instead of using `localhost` or `127.0.0.1`, use the special DNS name `host.docker.internal` as the hostname. This allows the container to communicate with the MongoDB instance running on the host machine.

## Deployment

1. Update Task Definition (see services README)

2. Restart ECS Service
    * For currently running task: Update Service -> change desired tasks to 0 -> update
    * For new task: Update Service -> Select force new deployment -> change desired tasks to 1 -> update

## For Deployment on Client-Side

1. Remove sql-lite, dev dependencies and change mongoose version to 7.4.4 in package.json and run npm install

2. Download the klc-data-integration-flows\build folder

3. Download spark.zip and spark_sql_job.py (in services\spark-glue\src\glue)

4. Create a folder with these contents and zip it

5. Upload the newly created zipped folder to SFTP on the KPMG-side

6. Download the zipped folder via SFTP on the client-side

7. Delete any PEM files, review package.json and package-lock.json for any changes

8. Upload build folder under lowCodePlatform in hly-klcetl-ecs-service git repo 

9. Push hly-klcetl-ecs-service pipeline then hly-klcetl-deploy-main pipeline (update the task definition here if changed: tfe\task_definitions)

10. Ensure image was updated (Amazon ECR -> Private registry -> Repositories -> klcetl/hly-klcetl-ecr)

11. Follow step 7 of Building for Production with the klcetl-ecs-visualizer/klcetl-fargate-elb2 service

12. Update Spark code (klcetl-glue-spark-sql-processor) by uploading spark.zip and spark_sql_job.py (rename to glue-spark-sql-processor.py) to AWS UI