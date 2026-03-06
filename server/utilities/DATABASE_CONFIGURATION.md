# Platform-Agnostic Database Configuration

## Overview

The application now supports platform-agnostic database connections, allowing seamless switching between:
- **AWS DocumentDB** (when `CLOUD_PLATFORM=AWS`)
- **Azure CosmosDB** (when `CLOUD_PLATFORM=AZURE`)
- **Local MongoDB** (when `CLOUD_PLATFORM=LOCAL`)

## Architecture

The centralized `DatabaseConnector` module handles all database connections across different platforms, ensuring consistency and reducing code duplication.

**File:** `server/utilities/DatabaseConnector.js`

## Configuration

### Environment Variables

Set the `CLOUD_PLATFORM` environment variable to determine which database to use:

```bash
CLOUD_PLATFORM=AZURE  # Options: AWS, AZURE, LOCAL
```

### 1. Local MongoDB Configuration

```env
CLOUD_PLATFORM=LOCAL
DB_HOST=localhost
DB_PORT=27017
DB_SECRET={"host":"localhost","port":"27017","username":"","password":"","encryptionKey":"<your-key>"}
DB_CONNECTION_OPTIONS={"ssl":false}
```

### 2. AWS DocumentDB Configuration

```env
CLOUD_PLATFORM=AWS
DB_HOST=<your-docdb-cluster>.cluster-xxxxx.us-east-1.docdb.amazonaws.com
DB_PORT=27017
DB_SECRET={"host":"<host>","port":"27017","username":"<username>","password":"<password>","encryptionKey":"<your-key>"}
DB_CONNECTION_OPTIONS={"ssl":true}
```

### 3. Azure CosmosDB Configuration

```env
CLOUD_PLATFORM=AZURE

# Option A: Using Full Connection String
COSMOS_DB_CONNECTION_STRING=AccountEndpoint=https://<your-account>.documents.azure.com:443/;AccountKey=<your-key>;
COSMOS_DB_CONNECTION_OPTIONS={}

# Option B: Using Separate Host and Key
COSMOS_DB_HOST=https://<your-account>.documents.azure.com:443/
COSMOS_DB_KEY=<your-account-key>
```

### Common Database Names

These remain consistent across all platforms:

```env
DB_ADMIN_DATA=klcAdmin
DB_CREDENTIALS_DATA=klcCredentials
DB_PROJECTS_DATA=klcProjects
DB_USER_ROLES_DATA=klcRoles
DB_CHANGE_LOGS=klcChangeLogs
DB_DATASTORE_DATA=klcDataStores
DB_DOCUMENTATION_DATA=klcDocumentation
DB_REPORT_DATA=klcReports
```

## Setup Instructions

### Local Development Setup

1. Run `createLocalEnvironment.js` to generate the `.env` file:
   ```bash
   node createLocalEnvironment.js
   ```

2. Update the `cloudPlatform` variable in `createLocalEnvironment.js` before running:
   ```javascript
   const cloudPlatform = 'LOCAL';  // or 'AZURE' or 'AWS'
   ```

### Azure CosmosDB Setup

1. Update `createLocalEnvironment.js` with your CosmosDB credentials:
   ```javascript
   const cosmosDBCredentials = {
       connectionString: 'AccountEndpoint=https://...'
   };
   ```

2. Set `cloudPlatform = 'AZURE'` in the file

3. Run the setup:
   ```bash
   node createLocalEnvironment.js
   ```

### AWS DocumentDB Setup

1. Update DB_SECRET in `createLocalEnvironment.js` with DocumentDB credentials
2. Set `cloudPlatform = 'AWS'`
3. Ensure SSL is enabled: `DB_CONNECTION_OPTIONS={"ssl":true}`
4. Run the setup

## How It Works

### DatabaseConnector Module

The `DatabaseConnector` exports the following functions:

- **`getDatabaseConfig(dbName)`** - Returns connection configuration based on platform
- **`connectToDatabase(mongoose, dbName)`** - Connects to database using platform-specific config
- **`buildMongoConnectionString(dbName, dbSecret)`** - Builds MongoDB/DocumentDB connection string
- **`parseCosmosDBConnectionString(cosmosConnectionString, dbName)`** - Parses CosmosDB connection string
- **`buildCosmosDBConnectionString(dbName, host, accountKey)`** - Builds CosmosDB connection string

### Updated Interface Files

All MongoDB interface files have been updated to use the centralized connector:

- `MongoDB_Interface_Users.js`
- `MongoDB_Interface_Roles.js`
- `MongoDB_Interface_Credentials.js`
- `MongoDB_Interface_Projects.js`
- `MongoDB_Interface_ChangeLogs.js`
- `MongoDB_Interface_DataStores.js`
- `MongoDB_Interface_Dashboards.js`
- `MongoDB_Interface_Documentation.js`
- `MongoDB_Interface_Reports.js`

### Migration from Old Code

Old code:
```javascript
async function connectToDatabase(dbName) {
    const dbSecret = JSON.parse(process.env.DB_SECRET);
    // ... manual connection string building
    await mongoose.connect(connectionString, connectionOptions);
}
```

New code:
```javascript
const DatabaseConnector = require('../utilities/DatabaseConnector');

// Simple connection
DatabaseConnector.connectToDatabase(mongoose, dbName);
```

## CosmosDB Specific Notes

### Wire Version Compatibility

**Important:** CosmosDB's MongoDB API reports wire version 2 (MongoDB 3.2), which is incompatible with Mongoose 6.x+ and MongoDB driver 4.x+. This application uses:
- **Mongoose 5.13.22** - Last version supporting MongoDB 3.2
- **MongoDB Driver 3.7.4** - Compatible with wire version 2

### Connection String Format

CosmosDB uses MongoDB API compatibility with specific parameters:
- Port: `10255` (CosmosDB's MongoDB compatible port)
- SSL: `true` (required)
- RetryWrites: `false` (CosmosDB doesn't support this feature)
- **AuthSource:** Must be the target database name (NOT 'admin')
- Username: Account name (extracted from endpoint)
- Password: Account key

**Connection String Format:**
```
mongodb://account-name:key@host:10255/database?ssl=true&authSource=database
```

**Important:** CosmosDB requires `authSource` to match the target database name, unlike standard MongoDB which typically uses 'admin'.

**Mongoose 5.x Options:**
```javascript
{
    useNewUrlParser: true,
    useUnifiedTopology: true,
    useCreateIndex: true,
    useFindAndModify: false,
    ssl: true,
    retryWrites: false
}
```

### Limitations

- CosmosDB doesn't support retryable writes (`retryWrites: false`)
- CosmosDB reports wire version 2, requiring older Mongoose/MongoDB driver versions
- Some advanced MongoDB features may not be supported
- Must use Mongoose 5.x for compatibility (Mongoose 6+ requires wire version 6+)
- Connection string is automatically formatted for CosmosDB compatibility

## Switching Platforms

To switch between platforms:

1. Stop the application
2. Update `CLOUD_PLATFORM` in `.env`
3. Ensure platform-specific credentials are configured
4. Restart the application

The application will automatically:
- Use the correct connection string format
- Apply platform-specific connection options
- Log which platform is being used

## Troubleshooting

### Connection Issues

Check console logs for platform-specific connection messages:
```
Using Azure CosmosDB configuration for database: klcAdmin
Successfully connected to AZURE database - klcAdmin
```

### CosmosDB Connection Errors

1. Verify the AccountEndpoint URL is correct
2. Ensure AccountKey is valid and not expired
3. Check that `retryWrites=false` is set in connection options
4. Verify firewall rules allow your IP address

### AWS DocumentDB Connection Errors

1. Ensure SSL is enabled: `"ssl":true`
2. Verify VPC security groups allow connection
3. Check username/password in DB_SECRET
4. Confirm TLS/SSL certificates are properly configured

## Support

For issues or questions, contact the development team or refer to:
- Azure CosmosDB MongoDB API: https://docs.microsoft.com/azure/cosmos-db/mongodb/
- AWS DocumentDB: https://docs.aws.amazon.com/documentdb/
- MongoDB Connection Strings: https://docs.mongodb.com/manual/reference/connection-string/
