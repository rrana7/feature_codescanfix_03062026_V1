const componentConfig = {
    // File Input Components
    "tFileInputDelimited": {
        "type": "input-file",
        "props": {
            "alias": { "source": "xml", "paramName": "UNIQUE_NAME" },
            "fileSource": { "source": "static", "value": "s3" },
            "s3Credentials": { "source": "static", "value": "" },
            "s3BucketName": { "source": "xml", "paramName": "S3_BUCKET" },
            "s3FilePath": { "source": "xml", "paramName": "S3_FILEPATH" },
            "fileType": { "source": "static", "value": "csv" },
            "fileHasHeaders": { "source": "static", "value": "yes" },
            "validated": { "source": "static", "value": true }
        }
    },
    "tFileInputXML": {
        "type": "input-file",
        "props": {
            "fileType": { "source": "static", "value": "xml" },
            "fileSource": { "source": "static", "value": "s3" },
            "xPath": { "source": "xml", "paramName": "XPATH" }
        }
    },
    "tFileInputParquet": {
        "type": "input-file",
        "props": {
            "alias": { "source": "xml", "paramName": "UNIQUE_NAME" },
            "fileSource": { "source": "static", "value": "s3" },
            "s3Credentials": { "source": "static", "value": "" },
            "s3BucketName": { "source": "xml", "paramName": "S3_BUCKET" },
            "s3FilePath": { "source": "xml", "paramName": "S3_FILEPATH" },
            "fileType": { "source": "static", "value": "parquet" },
            "fileHasHeaders": { "source": "static", "value": "yes" },
            "validated": { "source": "static", "value": true }
        }
    },
    "tFileInputJSON": {
        "type": "input-file",
        "props": {
            "fileType": { "source": "static", "value": "json" },
            "fileSource": { "source": "static", "value": "local" },
            //"fileName": { "source": "xml", "paramName": "FILENAME" },
            "loopPath": { "source": "xml", "paramName": "LOOP_PATH" }
        }
    },
    "tS3Get": {
        "type": "input-file", // Define the type according to your categorization
        "props": {
            "accessKey": { "source": "xml", "paramName": "ACCESS_KEY" },
            "secretKey": { "source": "xml", "paramName": "SECRET_KEY" },
            "bucketName": { "source": "xml", "paramName": "BUCKET_NAME" },
            "key": { "source": "xml", "paramName": "KEY" },
            "filePath": { "source": "xml", "paramName": "FILE" }
            // Add any additional property mappings
        }
    },
    'tRedshiftInput': {
        "skip": false,
        "type": "input-database",
        "props": {
            // "fileType": { "source": "static", "value": "Redshift" },
            "alias": { "source": "xml", "paramName": "UNIQUE_NAME" },
            "queryText": { "source": "xml", "paramName": "QUERY" },
            "validated": { "source": "static", "value": true }
        }
    },
    'tHiveInput': {
        "skip": false,
        "type": "input-database",
        "props": {
            // "fileType": { "source": "static", "value": "Redshift" },
            "alias": { "source": "xml", "paramName": "UNIQUE_NAME" },
            "queryText": { "source": "xml", "paramName": "QUERY" },
            "validated": { "source": "static", "value": true }
        }
    },
    'tJDBCInput': {
        "skip": false,
        "type": "input-database",
        "props": {
            // "fileType": { "source": "static", "value": "Redshift" },
            "alias": { "source": "xml", "paramName": "UNIQUE_NAME" },
            "queryText": { "source": "xml", "paramName": "QUERY" },
            "validated": { "source": "static", "value": true }
        }
    },
    'tJDBCOutput': {
        "skip": false,
        "type": "output-database",
        "props": {
            // "fileType": { "source": "static", "value": "Redshift" },
            "alias": { "source": "xml", "paramName": "UNIQUE_NAME" },
            "queryText": { "source": "xml", "paramName": "QUERY" },
            "validated": { "source": "static", "value": true }
        }
    },
    // SQL Query Components
    "tSQLRow": {
        "skip": false,
        "type": "sql-query",
        "props": {
            "queryText": { "source": "xml", "paramName": "QUERY" },
            "validated": { "source": "static", "value": true }
        }
    },
    "tSQLExec": {
        "type": "sql-query",
        "props": {
            "queryText": { "source": "xml", "paramName": "QUERY" }
        }
    },
    "tSybaseRow": {
        "type": "sql-query",
        "props": {
            "queryText": { "source": "xml", "paramName": "QUERY" }
        }
    },
    "tOracleRow": {
        "type": "sql-query",
        "props": {
            "queryText": { "source": "xml", "paramName": "QUERY" }
        }
    },
    "tMysqlRow": {
        "type": "sql-query",
        "props": {
            "queryText": { "source": "xml", "paramName": "QUERY" }
        }
    },
    "tMSSQLRow": {
        "type": "sql-query",
        "props": {
            "queryText": { "source": "xml", "paramName": "QUERY" }
        }
    },
    "tPostgresqlRow": {
        "type": "sql-query",
        "props": {
            "queryText": { "source": "xml", "paramName": "QUERY" }
        }
    },
    "tVerticaRow": {
        "type": "sql-query",
        "props": {
            "queryText": { "source": "xml", "paramName": "QUERY" }
        }
    },
    "tInformixRow": {
        "type": "sql-query",
        "props": {
            "queryText": { "source": "xml", "paramName": "QUERY" }
        }
    },
    "tRedshiftRow": {
        "type": "sql-query",
        "props": {
            "queryText": { "source": "xml", "paramName": "QUERY" }
        }
    },
    "tTeradataRow": {
        "type": "sql-query",
        "props": {
            "queryText": { "source": "xml", "paramName": "QUERY" }
        }
    },
    // "tMap": {
    //   "type": "sql-query",
    //   "props": {
    //     "alias": {"source": "xml", "paramName": "UNIQUE_NAME"},
    //     "lookupTable": {"source": "xml", "paramName": "LOOKUP_TABLE"},
    //     "joinConditions": {"source": "xml", "paramName": "JOIN_CONDITIONS"},
    //     "inputTable": {"source": "xml", "paramName": "INPUT_TABLE"},
    //     "outputTable": {"source": "xml", "paramName": "OUTPUT_TABLE"},
    //     "expressions": {"source": "xml", "paramName": "EXPRESSION_TABLE"}
    //   }
    // },
    // File Output Components
    "tFileOutputDelimited": {
        "type": "output-file",
        "props": {
            "fileType": { "source": "static", "value": "csv" },
            "fileTarget": { "source": "static", "value": "local" },
            //"fileName": { "source": "xml", "paramName": "FILENAME" },
            //"fieldSeparator": { "source": "xml", "paramName": //"fieldSeparator" },
            "rowSeparator": { "source": "xml", "paramName": "ROWSEPARATOR" }
        }
    },
    "tS3Put": {
        "type": "output-file",
        "props": {
            "fileType": { "source": "static", "value": "csv" },
            "fileTarget": { "source": "static", "value": "local" },
            //"fileName": { "source": "xml", "paramName": "FILENAME" },
            //"fieldSeparator": { "source": "xml", "paramName": //"fieldSeparator" },
            "rowSeparator": { "source": "xml", "paramName": "ROWSEPARATOR" }
        }
    },
    "tFileOutputXML": {
        "type": "output-file",
        "props": {
            "fileType": { "source": "static", "value": "xml" },
            "fileTarget": { "source": "static", "value": "local" },
            //"fileName": { "source": "xml", "paramName": "FILENAME" },
            "rootTag": { "source": "xml", "paramName": "ROOTTAG" },
            "encoding": { "source": "xml", "paramName": "ENCODING" }
        }
    },
    "tWriteJSONField": {
        "type": "output-file",
        "props": {
            "fileType": { "source": "static", "value": "json" },
            "fileTarget": { "source": "static", "value": "local" },
            //"fileName": { "source": "xml", "paramName": "FILENAME" }
        }
    },
    "tFileOutputParquet": {
        "type": "output-file",
        "props": {
            "fileType": { "source": "static", "value": "parquet" },
            "fileTarget": { "source": "static", "value": "s3" },
            "fileName": { "source": "xml", "paramName": "FILENAME" },
            "s3Credentials": { "source": "static", "value": "" },
            "s3BucketName": { "source": "xml", "paramName": "S3_BUCKET" },
            "s3FilePath": { "source": "xml", "paramName": "S3_FILEPATH" },
            "validated": { "source": "static", "value": true }
        }
    },
    "tAggregateRow": {
        "type": "sql-query",
        "props": {
            "groupBy": { "source": "xml", "paramName": "GROUP_BY" },
            "operations": { "source": "xml", "paramName": "OPERATIONS" }
        }
    },
    "tFilterRow": {
        "type": "sql-query",
        "props": {
            "conditions": { "source": "xml", "paramName": "CONDITIONS" }
        }
    },
    "tFilterColumn": {
        "type": "sql-query",
        "props": {
            "conditions": { "source": "xml", "paramName": "CONDITIONS" }
        }
    },
    "tUnite": {
        "type": "sql-query",
        "props": {
            "conditions": { "source": "xml", "paramName": "CONDITIONS" }
        }
    },
    "tHiveOutput": {
        "type": "output-database",
        "props": {
            "alias": { "source": "xml", "paramName": "UNIQUE_NAME" },
            "validated": { "source": "static", "value": true }
        }
    },
    "tReplicate": {
        "type": "output-file",
        "props": {
            "fileType": { "source": "static", "value": "csv" },
            //"fileName": { "source": "xml", "paramName": "FILENAME" },
            //"fieldSeparator": { "source": "xml", "paramName": //"fieldSeparator" },
            "rowSeparator": { "source": "xml", "paramName": "ROWSEPARATOR" }
        }
    },
    "tPartition": {
        "type": "sql-query",
        "props": {
            "conditions": { "source": "xml", "paramName": "CONDITIONS" }
        }
    },
    "tFixedFlowInput": {
        "type": "input-file",
        "props": {
            "alias": { "source": "xml", "paramName": "UNIQUE_NAME" },
            "fileSource": { "source": "static", "value": "local" },
            "s3Credentials": { "source": "static", "value": "" },
            "s3BucketName": { "source": "xml", "paramName": "S3_BUCKET" },
            "s3FilePath": { "source": "xml", "paramName": "S3_FILEPATH" },
            "fileType": { "source": "static", "value": "csv" },
            "fileHasHeaders": { "source": "static", "value": "yes" },
            "validated": { "source": "static", "value": true }
        }
    },
    //Skipped components
    "tJava": {
        "skip": true
    },
    "tDie": {
        "skip": true
    },
    "tLogRow": {
        "skip": true
    },
    "tRedshiftCommit": {
        "skip": true
    },
    "tRedshiftClose": {
        "skip": true
    },
    "jlet_AWS_setup": {
        "skip": true
    },
    "tPreJob": {
        "skip": true
    },
    "jlet_PreJob": {
        "skip": true
    },
    "tRedshiftRollback": {
        "skip": true
    },
    "tRedshiftConnection": {
        "skip": true
    },
    'tCacheIn': {
        "skip": true
    },
    'tHashInput': {
        "skip": true
    },
    'tCacheOut': {
        "skip": true
    },
    'tHashOutput': {
        "skip": true
    },
    'tJavaRow': {
        "skip": true
    },
    'tFileList': {
        "skip": true
    },
    'tFlowToIterate': {
        "skip": true
    },
    "tRunJob": {
        "skip": true
    }
};

module.exports = componentConfig;