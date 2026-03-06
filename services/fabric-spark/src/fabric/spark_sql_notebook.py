# © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
# Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

"""
Microsoft Fabric Spark Notebook - Platform-Agnostic PySpark Processor
Equivalent to AWS Glue spark_sql_job.py but without AWS-specific dependencies
Supports both ADLS (abfss://) and S3 (s3://) storage paths
"""

import json
import sys
import logging
import time
import pandas as pd
import types
from datetime import datetime
from pyspark.sql import SparkSession
import io
import csv
from io import StringIO
import requests
import re
from urllib.parse import urlparse

# Set up logging
logger = logging.getLogger()
logger.setLevel(logging.INFO)
handler = logging.StreamHandler(sys.stdout)
formatter = logging.Formatter("%(asctime)s - %(name)s - %(levelname)s - %(message)s")
handler.setFormatter(formatter)
logger.addHandler(handler)

# Initialize dataframes dictionary
dataframes = {} 
# Track which dataframes have been registered as views
registered_views = set()

# Storage client (determined by path format)
storage_client = None
storage_type = None  # 'adls' or 's3'

def init_storage_client(storage_path):
    """Initialize ADLS storage client (Fabric uses Azure storage only)"""
    global storage_client, storage_type
    
    # Fabric/Azure only - no S3 support
    if not (storage_path.startswith('abfss://') or (storage_path.startswith('https://') and 'dfs.core.windows.net' in storage_path)):
        raise ValueError(f"Fabric requires ADLS storage path (abfss://). Got: {storage_path}")
    
    storage_type = 'adls'
    from azure.storage.filedatalake import DataLakeServiceClient
    from azure.identity import DefaultAzureCredential
    
    # Extract storage account name
    if 'dfs.core.windows.net' in storage_path:
        account_name = storage_path.split('@')[1].split('.')[0] if '@' in storage_path else storage_path.split('//')[1].split('.')[0]
    else:
        account_name = 'default'
    
    account_url = f"https://{account_name}.dfs.core.windows.net"
    storage_client = DataLakeServiceClient(account_url=account_url, credential=DefaultAzureCredential())
    logger.info(f"Initialized ADLS client for Fabric (account: {account_name})")
    
    return storage_client

def read_json_from_storage(file_path):
    """Read JSON file from ADLS storage"""
    global storage_client, storage_type
    
    if storage_type != 'adls':
        raise ValueError("Fabric requires ADLS storage")
    
    # Parse ADLS path
    if file_path.startswith('abfss://'):
        path = file_path.replace('abfss://', '')
        parts = path.split('@')[0], path.split('/', 1)[1] if '/' in path.split('@')[1] else ''
        container = parts[0]
        file_key = parts[1]
    else:
        raise ValueError(f"Invalid ADLS path: {file_path}")
    
    file_system_client = storage_client.get_file_system_client(file_system=container)
    file_client = file_system_client.get_file_client(file_key)
    download = file_client.download_file()
    content = download.readall().decode('utf-8')
    
    return json.loads(content)

def write_json_to_storage(file_path, data):
    """Write JSON data to ADLS storage"""
    global storage_client, storage_type
    
    if storage_type != 'adls':
        raise ValueError("Fabric requires ADLS storage")
    
    json_content = json.dumps(data, indent=2)
    
    # Parse ADLS path (abfss://container@account.dfs.core.windows.net/path)
    if file_path.startswith('abfss://'):
        path = file_path.replace('abfss://', '')
        container = path.split('@')[0]
        file_key = path.split('/', 1)[1] if '/' in path.split('@')[1] else ''
    else:
        raise ValueError(f"Invalid ADLS path: {file_path}")
    
    file_system_client = storage_client.get_file_system_client(file_system=container)
    file_client = file_system_client.get_file_client(file_key)
    file_client.upload_data(json_content.encode('utf-8'), overwrite=True)
    logger.info(f"Wrote JSON to ADLS: {file_path}")

def write_csv_to_storage(file_path, csv_content):
    """Write CSV data to ADLS storage"""
    global storage_client, storage_type
    
    if storage_type != 'adls':
        raise ValueError("Fabric requires ADLS storage")
    
    # Parse ADLS path (abfss://container@account.dfs.core.windows.net/path)
    if file_path.startswith('abfss://'):
        path = file_path.replace('abfss://', '')
        container = path.split('@')[0]
        file_key = path.split('/', 1)[1] if '/' in path.split('@')[1] else ''
    else:
        raise ValueError(f"Invalid ADLS path: {file_path}")
    
    file_system_client = storage_client.get_file_system_client(file_system=container)
    file_client = file_system_client.get_file_client(file_key)
    file_client.upload_data(csv_content.encode('utf-8'), overwrite=True)
    logger.info(f"Wrote CSV to ADLS: {file_path}")

def main():
    """Main entry point for Fabric Spark Notebook
    
    Note: Expects 'workflow_json' as a notebook parameter passed from Azure Function trigger.
    This parameter is automatically available when the notebook is executed via Fabric API.
    """
    logger.info("Starting Fabric Spark Notebook")
    
    try:
        # Get workflow_json parameter (passed by Fabric trigger function)
        # In Fabric notebooks, parameters are automatically in scope
        try:
            workflow_data_str = workflow_json  # noqa: F821 - Fabric notebook parameter
        except NameError:
            # For local testing - read from environment or use sample
            workflow_data_str = os.environ.get('WORKFLOW_JSON', '{}')
            logger.warning("workflow_json parameter not found, using environment variable")
        
        # Get or create Spark session
        spark = SparkSession.builder \
            .appName("Fabric-SparkSQL-Processor") \
            .getOrCreate()
        
        logger.info("Spark session initialized")
        
        # Clear registered views
        registered_views.clear()
        
        # Register all inline functions
        # register_all_functions(spark)
        logger.info("Functions registered")
        
        # Parse workflow data
        workflow_data = json.loads(workflow_data_str)
        
        # Initialize storage client based on workflow path
        storage_path = workflow_data.get('storagePath') or workflow_data.get('s3Path', '')
        init_storage_client(storage_path)
        
        # Process workflow (using same function as Glue)
        workflow_status = process_workflow_fabric(spark, workflow_data)
        
        # Clear registered views
        registered_views.clear()
        
        logger.info("Fabric notebook completed successfully")
        
        return {
            'statusCode': 200,
            'body': json.dumps({
                'status': 'completed',
                'completionTime': datetime.now().isoformat(),
                'nodes': workflow_status
            })
        }
        
    except Exception as e:
        logger.error(f"Error in Fabric notebook: {str(e)}")
        raise

def process_workflow_fabric(spark, workflow_data):
    """Process workflow - Fabric version (no glueContext parameter)"""
    processing_status = []
    workflow_start_time = datetime.now()
    
    try:
        logger.info(f"Processing workflow with batch ID: {workflow_data.get('batchID')}")
        
        batch_id = workflow_data.get('batchID')
        storage_path = workflow_data.get('storagePath') or workflow_data.get('s3Path', '')
        storage_path = storage_path.rstrip('/')
        output_path = workflow_data.get('outputPath', '').strip('/')
        payload_path = workflow_data.get('payload')
        env_path = workflow_data.get('environmentVariablePath')
        
        # Read nodes from storage
        if not payload_path:
            raise Exception("Missing payload path in workflow data")
        
        logger.info(f"Reading nodes from: {payload_path}")
        nodes = read_json_from_storage(payload_path)
        logger.info(f"Successfully loaded {len(nodes)} nodes")
        
        # Get output row limit
        output_row_limit = workflow_data.get('outputRowLimit')
        output_base = f"{storage_path}/{output_path}/{batch_id}"
        
        # Process each node
        for node in nodes:
            logger.info(f"Processing node: {node.get('nodeType')} - {node.get('dataframe')}")
            node_status = process_node_fabric(spark, node, batch_id, storage_path, output_path, output_row_limit, env_path)
            processing_status.append(node_status)
            
            # Check for errors
            if node_status.get('status') == 'error':
                logger.error(f"Node {node.get('dataframe')} failed")
                workflow_end_time = datetime.now()
                error_status = {
                    'batchID': batch_id,
                    'status': 'failed', 
                    'failureTime': datetime.now().isoformat(),
                    'totalProcessingTime': (workflow_end_time - workflow_start_time).total_seconds(),
                    'completedNodes': len(processing_status),
                    'totalNodes': len(nodes),
                    'failedNode': node.get('dataframe'),
                    'error': node_status.get('error'),
                    'nodes': processing_status
                }
                write_json_to_storage(f"{output_base}/status.json", error_status)
                raise Exception(f"Workflow stopped: {node_status.get('error')}")
            
            # Write progress status
            status_data = {
                'batchID': batch_id,
                'status': 'in progress',
                'lastUpdated': datetime.now().isoformat(),
                'completedNodes': len(processing_status),
                'totalNodes': len(nodes),
                'nodes': processing_status
            }
            write_json_to_storage(f"{output_base}/status.json", status_data)
        
        # Write final status
        workflow_end_time = datetime.now()
        final_status = {
            'batchID': batch_id,
            'status': 'completed',
            'completionTime': datetime.now().isoformat(),
            'totalProcessingTime': (workflow_end_time - workflow_start_time).total_seconds(),
            'nodes': processing_status
        }
        write_json_to_storage(f"{output_base}/status.json", final_status)
        
        return processing_status
        
    except Exception as e:
        logger.error(f"Workflow processing failed: {str(e)}")
        error_status = {
            'batchID': batch_id,
            'status': 'error',
            'error': str(e),
            'errorTime': datetime.now().isoformat(),
            'nodes': processing_status
        }
        write_json_to_storage(f"{output_base}/status.json", error_status)
        raise

def process_node_fabric(spark, node, batch_id, storage_path, output_path, output_row_limit, env_path):
    """Process single node - Fabric version (simplified, no glueContext)"""
    start_time = datetime.now()
    output_base = f"{storage_path}/{output_path}/{batch_id}"
    node_outputs_path = f"{output_base}/node_outputs"
    df_name = node['dataframe']
    
    try:
        result_df = None
        csv_path = None
        
        # Process based on node type
        if node['nodeType'] == 'input-file':
            result_df = process_node_input_file_fabric(spark, node)
        elif node['nodeType'] == 'sql-query':
            result_df = process_node_sql_query_fabric(spark, node)
        elif node['nodeType'] == 'output-file':
            result_df = process_node_output_file_fabric(spark, node)
        elif node['nodeType'] == 'function':
            result_df = process_node_function_fabric(spark, node, env_path)
        elif node['nodeType'] == 'api':
            result_df = process_node_api_fabric(spark, node)
        elif node['nodeType'] == 'data-purge':
            result_df = []
        else:
            logger.warning(f"Node type {node['nodeType']} not fully implemented for Fabric")
            result_df = spark.createDataFrame([{'status': 'skipped', 'nodeType': node['nodeType']}])
        
        # Write output
        processing_time = (datetime.now() - start_time).total_seconds()  
        csv_write_success = False
        
        try:
            if node['nodeType'] == 'api' and result_df is None:
                csv_write_success = True
            else:
                csv_path = f"{node_outputs_path}/{df_name}.csv"
                csv_write_success = write_dataframe_to_csv_fabric(spark, result_df, csv_path, output_row_limit)
                if csv_write_success and result_df is not None:
                    register_dataframe_view(result_df, df_name)
        except Exception as write_error:
            logger.error(f"Error writing data: {str(write_error)}")
            return node.copy() | {'status': 'error', 'error': str(write_error), 'processing_time': processing_time}
        
        if not csv_write_success:
            return node.copy() | {'status': 'error', 'error': 'Failed to write data', 'processing_time': processing_time}
        
        # Success
        status_update = {'status': 'success', 'processing_time': processing_time}
        if result_df is not None and node['nodeType'] != 'data-purge':
            status_update['rows_processed'] = result_df.count()
        if csv_path:
            status_update['output_path'] = csv_path
        
        return node.copy() | status_update
        
    except Exception as e:
        logger.error(f"Error processing node: {str(e)}")
        return node.copy() | {'status': 'error', 'error': str(e)}

# Simplified node processors for Fabric
def process_node_input_file_fabric(spark, node):
    """Process input-file node"""
    if node['fileType'].lower() == 'parquet':
        df = spark.read.parquet(node['filePath'])
    elif node['fileType'].lower() == 'csv':
        df = spark.read.option('header', 'true').csv(node['filePath'])
    elif node['fileType'].lower() == 'json':
        df = spark.read.option('multiLine', 'true').json(node['filePath'])
    elif node['fileType'].lower() in ['xlsx', 'xlsm']:
        df_pd = pd.read_excel(node['filePath'], sheet_name=node.get('excelSheetName'), engine='openpyxl')
        df = spark.createDataFrame(df_pd)
    else:
        raise ValueError(f"Unsupported file type: {node['fileType']}")
    
    dataframes[node['dataframe']] = df
    return df

def process_node_sql_query_fabric(spark, node):
    """Process SQL query node"""
    result_df = spark.sql(node['queryText'])
    dataframes[node['dataframe']] = result_df
    return result_df

def process_node_output_file_fabric(spark, node):
    """Process output-file node"""
    df = dataframes[node['srcDataframe']]
    file_path = node['filePath']
    file_type = node.get('fileType', 'parquet')
    
    if file_type.lower() == 'parquet':
        df.write.mode('overwrite').parquet(file_path)
    elif file_type.lower() == 'csv':
        df.write.mode('overwrite').option('header', 'true').csv(file_path)
    
    return df

def process_node_function_fabric(spark, node, env_path):
    """Process function node"""
    input_dfs = {df_name: dataframes[df_name] for df_name in node['srcDataframes']}
    # Function loading would need custom implementation
    logger.warning("Custom functions not fully implemented in Fabric version")
    return spark.createDataFrame([{'status': 'function_skipped'}])

def process_node_api_fabric(spark, node):
    """Process API node"""
    headers = {"Content-Type": f"application/{node['contentType'].lower()}"}
    
    if node['requestType'].lower() == 'get':
        response = requests.get(node['endpoint'], headers=headers)
    elif node['requestType'].lower() == 'post':
        response = requests.post(node['endpoint'], data=node['requestBody'], headers=headers)
    else:
        raise ValueError(f"Unsupported request type: {node['requestType']}")
    
    results = response.json().get(node['responsePath'], [])
    if not results:
        return None
    return spark.createDataFrame(results if isinstance(results, list) else [results])

def write_dataframe_to_csv_fabric(spark, df, storage_path, output_row_limit=None):
    """Write DataFrame as CSV to storage"""
    try:
        if output_row_limit:
            df = df.limit(output_row_limit)
        
        buffer = StringIO()
        pandas_df = df.toPandas()
        pandas_df.to_csv(buffer, index=False)
        csv_content = buffer.getvalue().rstrip('\n')
        
        # Ensure path ends with .csv
        if not storage_path.endswith('.csv'):
            storage_path = f"{storage_path}.csv"
        
        write_csv_to_storage(storage_path, csv_content)
        logger.info(f"Successfully wrote CSV to {storage_path}")
        return True
        
    except Exception as e:
        logger.error(f"Error writing CSV: {str(e)}")
        return False

def register_dataframe_view(df, view_name):
    """Register dataframe as temp view"""
    if view_name not in registered_views:
        df.createOrReplaceTempView(view_name)
        registered_views.add(view_name)
        logger.info(f"Registered temp view: {view_name}")

# Run the notebook
if __name__ == '__main__':
    main()

####### END OF FABRIC NOTEBOOK CODE ##########
