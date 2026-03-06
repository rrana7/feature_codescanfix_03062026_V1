#© 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
#Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

import json
import sys
import logging
import time
import boto3
import pandas as pd
import types
from datetime import datetime
from pyspark.sql import SparkSession
from awsglue.transforms import *
from awsglue.utils import getResolvedOptions
from pyspark.context import SparkContext
from awsglue.context import GlueContext
from awsglue.job import Job
from awsglue.dynamicframe import DynamicFrame  # Add this import
from urllib.parse import urlparse
import io
import csv
from io import StringIO
import requests


# Set up logging
logger = logging.getLogger()
logger.setLevel(logging.INFO)
handler = logging.StreamHandler(sys.stdout)
formatter = logging.Formatter("%(asctime)s - %(name)s - %(levelname)s - %(message)s")
handler.setFormatter(formatter)
logger.addHandler(handler)

def process_workflow(spark, glueContext, workflow_data):
    """Process the workflow using Spark"""
    # List to store processing status
    processing_status = []
    workflow_start_time = datetime.now()  # Add workflow start time
    try:
        logger.info(f"Processing workflow with batch ID: {workflow_data.get('batchID')}")

        batch_id = workflow_data.get('batchID')
        s3_path = workflow_data.get('s3Path', '').rstrip('/')
        output_path = workflow_data.get('outputPath', '').strip('/')
        payload_s3_path = workflow_data.get('payload')
        env_path = workflow_data.get('environmentVariablePath')
        
        # Read payload (nodes) from S3 JSON file
        if not payload_s3_path:
            raise Exception("Missing payload S3 path in workflow data")
            
        logger.info(f"Reading nodes from S3 path: {payload_s3_path}")
        path_without_prefix = payload_s3_path.replace('s3://', '')
        bucket = path_without_prefix.split('/')[0]
        key = '/'.join(path_without_prefix.split('/')[1:])
        
        try:
            response = s3.get_object(Bucket=bucket, Key=key)
            nodes_json = response['Body'].read().decode('utf-8')
            nodes = json.loads(nodes_json)
            logger.info(f"Successfully loaded {len(nodes)} nodes from S3")
        except Exception as e:
            logger.error(f"Failed to read nodes from S3 path {payload_s3_path}: {str(e)}")
            raise
        
        # Write JSON output
        try:
            output_row_limit = workflow_data.get('outputRowLimit')
        except KeyError:
            output_row_limit = None

        output_base = f"{s3_path}/{output_path}/{batch_id}"            
        
        for node in nodes:
            logger.info(f"Processing node: {node.get('nodeType')} - {node.get('dataframe')}")
            node_status = processNode(spark, glueContext, node, batch_id, s3_path, output_path, output_row_limit, env_path)
            processing_status.append(node_status)
            
            # Check if node processing failed
            if node_status.get('status') == 'error':
                logger.error(f"Node {node.get('dataframe')} failed with error: {node_status.get('error')}")
                # Write error status and exit early
                workflow_end_time = datetime.now()
                total_processing_time = (workflow_end_time - workflow_start_time).total_seconds()
                error_status = {
                    'batchID': batch_id,
                    'status': 'failed',
                    'failureTime': datetime.now().isoformat(),
                    'totalProcessingTime': total_processing_time,
                    'completedNodes': len(processing_status),
                    'totalNodes': len(nodes),
                    'failedNode': node.get('dataframe'),
                    'error': node_status.get('error'),
                    'nodes': processing_status
                }
                write_status_to_s3(f"{output_base}/status.json", error_status)
                raise Exception(f"Workflow stopped due to node failure: {node_status.get('error')}")
            
            status_data = {
                'batchID': batch_id,
                'status': 'in progress',
                'lastUpdated': datetime.now().isoformat(),
                'completedNodes': len(processing_status),
                'totalNodes': len(nodes),
                'nodes': processing_status
            }
            write_status_to_s3(f"{output_base}/status.json", status_data)


        # Calculate total processing time
        workflow_end_time = datetime.now()
        total_processing_time = (workflow_end_time - workflow_start_time).total_seconds()

        # Write final status
        final_status = {
            'batchID': batch_id,
            'status': 'completed',
            'completionTime': datetime.now().isoformat(),
            'totalProcessingTime': total_processing_time,  # Add total processing time
            'nodes': processing_status
        }
        write_status_to_s3(f"{output_base}/status.json", final_status)
    
        return processing_status   
     
    except Exception as e:
        logger.error(f"Workflow processing failed: {str(e)}")
        # Write error status
        error_status = {
            'batchID': batch_id,
            'status': 'error',
            'error': str(e),
            'errorTime': datetime.now().isoformat(),
            'nodes': processing_status
        }
        write_status_to_s3(f"{output_base}/status.json", error_status)
        raise
 
def processNode(spark, glueContext, node, batch_id, s3_path, output_path,output_row_limit, env_path):
    """Process a single node in the workflow"""
    start_time = datetime.now()
    output_base = f"{s3_path}/{output_path}/{batch_id}"
    node_outputs_path = f"{output_base}/node_outputs"
    df = node['dataframe']

    try:
        result_df = None
        csv_path = None
        child_status = None
        
        # Process node based on type
        if node['nodeType'] == 'input-database' and node['databaseType'] == "glue":
            result_df = process_node_input_database(
                spark, glueContext, node
            )

        elif node['nodeType'] == 'output-database' and node['databaseType'] == "glue":
            result_df = process_node_output_database(
                spark, node
            )

        elif node['nodeType'] == 'input-file':
            result_df = process_node_input_file(
                spark, node
            )

        elif node['nodeType'] == 'sql-query':
            result_df = process_node_sql_query(
                spark, node
            )

        elif node['nodeType'] == 'output-file':
            result_df = process_node_output_file(
                spark, node
                )

        elif node['nodeType'] == 'data-purge':
            result_df = process_node_data_purge(
                spark, node)
            result_df = []

        elif node['nodeType'] == 'function':
            result_df = process_node_function(
                spark, node, env_path
            )

        elif node['nodeType'] == 'replicate-file':
            result_df = process_node_replicate_file(
                spark, node
            )

        elif node['nodeType'] == 'dataflow':
            result_df, child_status = process_node_dataflow(
                spark, glueContext, node, batch_id, s3_path, output_path,output_row_limit, env_path
            )
            
        elif node['nodeType'] == 'api':
            result_df = process_node_api(
                spark, node
            )

        # Calculate processing time and prepare status
        processing_time = (datetime.now() - start_time).total_seconds()

        # Write output to S3 and calculate the JSON writing time
        output_csv_time_start = datetime.now()
        csv_write_success = False
        
        try:
            if node['nodeType'] == 'api' and result_df is None:
                csv_write_success = True  # No data to write
            
            elif node['nodeType'] == 'data-purge':
                #Write output to S3
                csv_path = f"{node_outputs_path}/{node['dataframe']}.csv"
                csv_write_success = write_dataframe_to_csv(spark, result_df, csv_path, True, outputRowLimit=output_row_limit)

            else:
                #Write output to S3
                csv_path = f"{node_outputs_path}/{node['dataframe']}.csv"
                csv_write_success = write_dataframe_to_csv(spark, result_df, csv_path, outputRowLimit=output_row_limit)
                if csv_write_success:
                    register_dataframe_view(result_df, df)
                    
        except Exception as write_error:
            logger.error(f"Error writing data to S3 for node {node.get('nodeType')}: {str(write_error)}")
            # Calculate partial processing time
            processing_time = (datetime.now() - start_time).total_seconds()
            
            node_status = node.copy()
            node_status.update({
                'status': 'error',
                'error': f"Failed to write data to S3: {str(write_error)}",
                'processing_time': processing_time
            })
            
            return node_status

        output_csv_time_end = datetime.now()
        output_csv_time = (output_csv_time_end - output_csv_time_start).total_seconds()

        # Only mark as success if data was written successfully
        if not csv_write_success:
            processing_time = (datetime.now() - start_time).total_seconds()
            node_status = node.copy()
            node_status.update({
                'status': 'error',
                'error': 'Failed to write data to S3',
                'processing_time': processing_time,
                'output_csv_time': output_csv_time
            })
            
            return node_status

        node_status = node.copy()
        
        status_update = {
            'status': 'success',
            'processing_time': processing_time,
            'output_csv_time': output_csv_time
        }
        
        if result_df is not None:
            if node['nodeType'] == 'data-purge':
                status_update['rows_processed'] = 0 
            else: 
                status_update['rows_processed'] = result_df.count()
        if csv_path is not None:
            status_update['output_path'] = csv_path
        if child_status is not None:
            status_update['child_nodes'] = child_status
        
        node_status.update(status_update)

        logger.info(f"Returning Node Status: {node_status}")

        return node_status
        
    except Exception as e:
        logger.error(f"Error processing node {node.get('nodeType')}: {str(e)}")
        node_status = node.copy()
        
        status_update = {
            'status': 'error',
            'error': str(e)
        }

        node_status.update(status_update)

        logger.info(f"Returning Node Status: {node_status}")

        return node_status

def process_node_input_database(spark, glueContext, node):
    """Process input-database node type"""
    # Get cross-account role if specified
    cross_account_role_arn = node.get('crossAccountRoleArn')
    
    # Handle both single table and list of tables
    database_tables = node['databaseTable']
    if not isinstance(database_tables, list):
        if isinstance(database_tables, str) and ',' in database_tables:
            # Split comma-separated string into list of table names
            database_tables = [table.strip() for table in database_tables.split(',')]
        else:
            database_tables = [database_tables]
    
    # Load and register each table from Glue catalog
    for table_name in database_tables:
        logger.info(f"Loading table {node['databaseName']}.{table_name} from Glue catalog")
        df = get_data_from_glue_catalog(
            glueContext, 
            node['databaseName'], 
            table_name,
            cross_account_role_arn
        )
        # Normalize column names to trim spaces
        df = normalize_column_names(df)
        # Register DataFrame as a temporary view for Spark SQL
        register_dataframe_view(df, table_name)

    # Remove database name from query if it exists
    query_text = node['queryText']
    if 'databaseName' in node:
        db_prefix = f"{node['databaseName']}."
        query_text = query_text.replace(db_prefix, '')

    # Translate SQL Server/Access datetime functions to PySpark SQL equivalents
    import re
    query_text = translate_sql_functions(query_text)
    
    # Convert SQL Server/Access style brackets to Spark SQL backticks
    # Replace [column name] with `column name`, trimming spaces inside brackets
    def replace_bracket(match):
        column_name = match.group(1).strip()
        return f'`{column_name}`'
    
    query_text = re.sub(r'\[([^\]]+)\]', replace_bracket, query_text)
    
    # Auto-wrap column names with spaces in backticks (safety net if AI forgot brackets)
    query_text = auto_wrap_columns_with_spaces(query_text)

    # Execute SQL query (can reference all loaded tables)
    result_df = spark.sql(query_text)
    
    # Handle duplicate column names from JOINs
    result_df = handle_duplicate_columns(result_df)
    
    dataframes[node['dataframe']] = result_df
    
    return result_df

def process_node_output_database(spark, node):
    """Process output-database node type"""
    # Extract workgroup from node parameters
    workgroup = node.get('workgroup') if node.get('workgroup') else None
    
    df = dataframes[node['srcDataframe']]
    should_truncate = node.get('truncate', 'false')
    file_type = 'parquet'
    
    if should_truncate:
        drop_table_query = f"DROP TABLE IF EXISTS `{node['databaseName']}.{node['databaseTable']}`"
        
        # Configure Athena parameters for drop table
        athena_params = {
            'QueryString': drop_table_query,
            'QueryExecutionContext': {'Database': node['databaseName']}
        }
        
        # Add workgroup if exists, otherwise add output location
        if workgroup:
            athena_params['WorkGroup'] = workgroup
        else:
            athena_params['ResultConfiguration'] = {
                'OutputLocation': f"{db_output_path}/{node['databaseTable']}_athena_results"
            }
        
        response = athena_client.start_query_execution(**athena_params)
        
        query_execution_id = response['QueryExecutionId']
        while True:
            response = athena_client.get_query_execution(QueryExecutionId=query_execution_id)
            if response['QueryExecution']['Status']['State'] in ['SUCCEEDED', 'FAILED', 'CANCELLED']:
                break
            time.sleep(1)
    
    output_path = f"{db_output_path}/{node['databaseTable']}"
    writer = df.write.mode("overwrite" if should_truncate else "append")
    
    if file_type == 'parquet':
        writer.format("parquet").save(output_path)
        file_format = "STORED AS PARQUET"
    
    columns = [f"`{field.name}` {field.dataType.simpleString()}" for field in df.schema.fields]
    create_table_query = (
        f"CREATE EXTERNAL TABLE IF NOT EXISTS `{node['databaseName']}.{node['databaseTable']}`("
        f"{','.join(columns)}"
        f") {file_format} "
        f"LOCATION '{output_path}'"
    )
    
    # Configure Athena parameters for create table
    athena_params = {
        'QueryString': create_table_query,
        'QueryExecutionContext': {'Database': node['databaseName']}
    }
    
    # Add workgroup if exists, otherwise add output location
    if workgroup:
        athena_params['WorkGroup'] = workgroup
        logger.info(f"Using workgroup: {workgroup}")
    else:
        athena_params['ResultConfiguration'] = {
            'OutputLocation': f"{db_output_path}/{node['databaseTable']}_athena_results"
        }
        logger.info(f"Using output location: {db_output_path}/{node['databaseTable']}_athena_results")
    
    response = athena_client.start_query_execution(**athena_params)
    
    # Wait for query completion
    query_execution_id = response['QueryExecutionId']
    while True:
        response = athena_client.get_query_execution(QueryExecutionId=query_execution_id)
        state = response['QueryExecution']['Status']['State']
        if state in ['SUCCEEDED', 'FAILED', 'CANCELLED']:
            if state != 'SUCCEEDED':
                error_message = response['QueryExecution']['Status'].get('StateChangeReason', 'Unknown error')
                raise Exception(f"Query failed with state {state}: {error_message}")
            break
        time.sleep(1)
        
    return df


def process_node_input_file(spark, node):
    """Process input-file node type"""
    # Handle cross-account role assumption if specified
    s3_credentials = None
    if node.get('crossAccountRoleArn'):
        try:
            s3_credentials = assume_cross_account_role(node['crossAccountRoleArn'])
            logger.info(f"Successfully assumed cross-account role for input-file: {node['crossAccountRoleArn']}")
        except Exception as e:
            logger.error(f"Failed to assume cross-account role {node['crossAccountRoleArn']}: {str(e)}")
            raise
    
    if node['fileType'].lower() == 'parquet':
        df = spark.read.parquet(node['filePath'])
    elif node['fileType'].lower() == 'csv':
        df = spark.read.option('header', 'true').csv(node['filePath'])
        # Trim column names to remove leading/trailing spaces
        df = normalize_column_names(df)
    elif node['fileType'].lower() == 'json':
        # Try reading with multiLine option first (for pretty-printed JSON)
        try:
            df = spark.read.option('multiLine', 'true').json(node['filePath'])
        except:
            # Fallback to single-line JSON
            df = spark.read.json(node['filePath'])
        
        # Check if DataFrame only contains corrupt records
        if df.columns == ['_corrupt_record']:
            raise ValueError(f"Failed to parse JSON file at {node['filePath']}. Check JSON format and structure.")
        
        # If we have corrupt records column along with other columns, log a warning
        if '_corrupt_record' in df.columns:
            corrupt_count = df.filter(df['_corrupt_record'].isNotNull()).count()
            if corrupt_count > 0:
                logger.warning(f"JSON file contains {corrupt_count} corrupt records that could not be parsed")
        
        # Normalize column names to trim spaces
        df = normalize_column_names(df)
    elif node['fileType'].lower() in ['xlsx', 'xlsm']:
        # Read Excel file using pandas and openpyxl
        # Use dtype=object to allow mixed types per column, then convert to strings to avoid Spark schema conflicts
        df_pd = pd.read_excel(node['filePath'], sheet_name=node.get('excelSheetName', None), engine='openpyxl', dtype=object)
        
        # Trim column names to remove leading/trailing spaces
        df_pd.columns = df_pd.columns.str.strip()
        
        # Convert all columns to string to handle mixed types consistently
        for col in df_pd.columns:
            df_pd[col] = df_pd[col].astype(str)
        
        # Convert pandas DataFrame to Spark DataFrame
        df = spark.createDataFrame(df_pd)

    dataframes[node['dataframe']] = df
    
    return df

def process_node_sql_query(spark, node):
    """Process sql-query node type"""
    
    query_text = node['queryText']
    import re
    
    # Translate SQL Server/Access datetime functions to PySpark SQL equivalents
    query_text = translate_sql_functions(query_text)
    
    # Convert SQL Server/Access style brackets to Spark SQL backticks
    # Replace [column name] with `column name`, trimming spaces inside brackets
    def replace_bracket(match):
        column_name = match.group(1).strip()
        return f'`{column_name}`'
    
    query_text = re.sub(r'\[([^\]]+)\]', replace_bracket, query_text)
    
    # Auto-wrap column names with spaces in backticks (safety net if AI forgot brackets)
    query_text = auto_wrap_columns_with_spaces(query_text)
    
    result_df = spark.sql(query_text)
    
    # Handle duplicate column names from JOINs
    result_df = handle_duplicate_columns(result_df)
    
    dataframes[node['dataframe']] = result_df
        
    return result_df

def process_node_output_file(spark, node):
    """Process output-file node type"""
    df = dataframes[node['srcDataframe']]

    # Handle cross-account role assumption if specified
    s3_credentials = None
    if node.get('crossAccountRoleArn'):
        try:
            s3_credentials = assume_cross_account_role(node['crossAccountRoleArn'])
            logger.info(f"Successfully assumed cross-account role for output-file: {node['crossAccountRoleArn']}")
        except Exception as e:
            logger.error(f"Failed to assume cross-account role {node['crossAccountRoleArn']}: {str(e)}")
            raise

    if 'fileType' not in node:
        node['fileType'] = 'parquet'

    # Process file path to remove filename if present
    file_path = node['filePath']
    file_extension = f".{node['fileType'].lower()}"
    
    if file_path.endswith(file_extension):
        # Remove just the file extension
        file_path = file_path[:-len(file_extension)]

    # Collect all partition keys (primary and secondary)
    all_partition_keys = []
    
    # Handle primary partition keys
    if 'partitionKey' in node or 'primaryPartitionKeys' in node:
        primary_key_str = node.get('partitionKey') or node.get('primaryPartitionKeys')
        if primary_key_str:
            primary_keys = [key.strip() for key in primary_key_str.split(',')]
            all_partition_keys.extend(primary_keys)
    
    # Handle secondary partition keys
    if 'secondaryPartitionKeys' in node and node['secondaryPartitionKeys']:
        secondary_key_str = node['secondaryPartitionKeys']
        secondary_keys = [key.strip() for key in secondary_key_str.split(',')]
        all_partition_keys.extend(secondary_keys)
    
    if all_partition_keys:
        # Validate all partition keys exist in dataframe
        for key in all_partition_keys:
            if key not in df.columns:
                raise ValueError(f"Partition key '{key}' not found in dataframe columns")
        
        logger.info(f"Using partition keys: {all_partition_keys}")

        if node['fileType'].lower() == 'parquet':
            df.write.mode('overwrite').partitionBy(*all_partition_keys).parquet(file_path)
        elif node['fileType'].lower() == 'csv':
            df.write.mode('overwrite').partitionBy(*all_partition_keys).option('header', 'true').csv(file_path)
    
    else:
        if node['fileType'].lower() == 'parquet':
            df.write.mode('overwrite').parquet(file_path)
        elif node['fileType'].lower() == 'csv':
            df.write.mode('overwrite').option('header', 'true').csv(file_path)
        elif node['fileType'].lower() == 'xlsx':
            # Write Excel file using pandas with openpyxl
            # Convert Spark DataFrame to pandas
            df_pd = df.toPandas()
            sheet_name = node.get('excelSheetName', 'Sheet1') or 'Sheet1'
            
            # Ensure file_path has .xlsx extension
            xlsx_path = file_path if file_path.endswith('.xlsx') else f"{file_path}.xlsx"
            
            # Parse S3 path to get bucket and key
            parsed = urlparse(xlsx_path)
            bucket = parsed.netloc
            key = parsed.path.lstrip('/')
            
            # Download existing workbook if present for multi-sheet support
            existing_buffer = None
            try:
                response = s3.get_object(Bucket=bucket, Key=key)
                existing_buffer = io.BytesIO(response['Body'].read())
                logger.info(f"Loaded existing Excel workbook from {xlsx_path} for multi-sheet write")
            except s3.exceptions.NoSuchKey:
                logger.info(f"No existing workbook at {xlsx_path}, creating new one")
            except Exception:
                logger.info(f"No existing workbook at {xlsx_path}, creating new one")
            
            output_buffer = io.BytesIO()
            if existing_buffer:
                # Append sheet to existing workbook
                import openpyxl
                wb = openpyxl.load_workbook(existing_buffer)
                # Remove existing sheet with same name if present
                if sheet_name in wb.sheetnames:
                    del wb[sheet_name]
                ws = wb.create_sheet(title=sheet_name)
                # Write headers
                headers = list(df_pd.columns)
                ws.append(headers)
                # Write data rows
                for _, row in df_pd.iterrows():
                    ws.append(list(row))
                wb.save(output_buffer)
            else:
                # Create new workbook
                with pd.ExcelWriter(output_buffer, engine='openpyxl') as writer:
                    df_pd.to_excel(writer, sheet_name=sheet_name, index=False)
            
            output_buffer.seek(0)
            s3.put_object(Bucket=bucket, Key=key, Body=output_buffer.getvalue())
            logger.info(f"Successfully wrote sheet '{sheet_name}' to Excel workbook at {xlsx_path}")
    
    return df

def process_node_data_purge(spark, node):
    """Process data-purge node type"""
    del node['trgDataframe']
    return None

def process_node_function(spark, node, env_path):
    """Process function node type"""
    input_dfs = {df_name: dataframes[df_name] for df_name in node['srcDataframes']}
    function_code = download_function_from_s3(node['functionName'], node['projectName'])
    
    # Try to replace environment variables, but continue if it fails
    try:
        env_vars = load_environment_variables(env_path)
        if env_vars:  # Only replace if we actually have environment variables
            function_code = replace_env_placeholders(function_code, env_vars)
            logger.info("Environment variable replacement completed successfully")
    except Exception as env_error:
        logger.warning(f"Environment variable processing failed, using original function code: {str(env_error)}")
        # Continue with original function code
    
    custom_function = load_custom_function(function_code, node['functionName'])
    
    result_df = custom_function(spark, **input_dfs)
    dataframes[node['dataframe']] = result_df
    
    return result_df

def process_node_replicate_file(spark, node):
    """Process replicate-file node type"""
    # Handle cross-account role assumption if specified
    s3_credentials = None
    if node.get('crossAccountRoleArn'):
        try:
            s3_credentials = assume_cross_account_role(node['crossAccountRoleArn'])
            logger.info(f"Successfully assumed cross-account role for replicate-file: {node['crossAccountRoleArn']}")
        except Exception as e:
            logger.error(f"Failed to assume cross-account role {node['crossAccountRoleArn']}: {str(e)}")
            raise
            
    replicate_file(
        node['srcS3BucketName'],
        node['srcS3FilePath'],
        node['trgS3BucketName'],
        node['trgS3FilePath'],
        s3_credentials
    )

    result_df = spark.createDataFrame([{
        'source': f"{node['srcS3BucketName']}/{node['srcS3FilePath']}",
        'target': f"{node['trgS3BucketName']}/{node['trgS3FilePath']}",
        'status': 'success',
        'error': '',
    }])
    
    return result_df

def process_node_dataflow(spark, glueContext, node, batch_id, s3_path, output_path,output_row_limit, env_path):
    """Process dataflow node type"""
    child_status = []
    
    # Process each child node recursively
    for child_node in node.get('childNodes', []):
        # Process the child node using processNode
        child_node_status = processNode(
            spark,
            glueContext, 
            child_node, 
            batch_id,
            s3_path,
            output_path, 
            output_row_limit,
            env_path
        )
        child_status.append(child_node_status)
        
    # Create result dataframe for the dataflow node
    result_df = spark.createDataFrame([{
        'flowName': f"{node['dataFlowName']}",
        'status': 'success'
    }])
    
    return result_df, child_status
    
    
def process_node_api(spark, node):
    """Process api node type"""
    try:
        headers = {"Content-Type": f"application/{node['contentType'].lower()}"}

        if node['requestType'].lower() == 'get':
            response = requests.get(node['endpoint'], headers=headers)
    
        elif node['requestType'].lower() == 'post':
            response = requests.post(node['endpoint'], data=node['requestBody'], headers=headers)

        elif node['requestType'].lower() == 'put':
            response = requests.put(node['endpoint'], data=node['requestBody'], headers=headers)
    
        elif node['requestType'].lower() == 'delete':
            response = requests.delete(node['endpoint'], headers=headers)

    except requests.exceptions.RequestException as e:
        logger.error(f"API call failed: {e}")
        raise
    
    results_json = response.json()
    keys = list(results_json.keys())

    # If responsePath is not in API results, return empty DF
    if node['responsePath'] not in keys:
        return None
    
    results = results_json.get(node['responsePath'], [])
    
    # If it's None or empty, return empty DF
    if not results:
        return None
    
    # If it's already a list, return as is
    if isinstance(results, list):
        return spark.createDataFrame(results)
    
    # If it's a dictionary, wrap it in a list
    if isinstance(results, dict):
        return spark.createDataFrame([results])
    
    # For any other case, return empty list
    return None


def load_environment_variables(env_s3_path):
    """Load environment variables from S3 and return them as a dictionary"""
    
    try:
        # Get environment path from workflow data        
        if not env_s3_path:
            logger.info("No environment variables path provided, returning empty dict")
            return {}
            
        logger.info(f"Loading environment variables from: {env_s3_path}")
        
        # Parse S3 path with validation
        if not env_s3_path.startswith('s3://'):
            logger.error(f"Invalid S3 path format: {env_s3_path}")
            return {}
            
        path_without_prefix = env_s3_path.replace('s3://', '')
        path_parts = path_without_prefix.split('/')
        
        if len(path_parts) < 2:
            logger.error(f"Invalid S3 path structure: {env_s3_path}")
            return {}
            
        bucket = path_parts[0]
        key = '/'.join(path_parts[1:])
        
        if not bucket or not key:
            logger.error(f"Empty bucket or key in S3 path: {env_s3_path}")
            return {}
        
        try:
            # Read environment variables from S3
            logger.info(f"Reading from S3 bucket: {bucket}, key: {key}")
            response = s3.get_object(Bucket=bucket, Key=key)
            env_json = response['Body'].read().decode('utf-8')
            
            # Validate JSON format
            if not env_json.strip():
                logger.warning("Environment variables file is empty")
                return {}
                
            try:
                logger.info("Attempting to parse environment variables JSON")
                env_vars = json.loads(env_json)
                logger.info("Successfully parsed environment variables JSON")
            except json.JSONDecodeError as json_error:
                logger.error(f"Invalid JSON format in environment variables file: {str(json_error)}")
                return {}
            
            # Validate that env_vars is a dictionary
            if not isinstance(env_vars, dict):
                logger.error(f"Environment variables must be a JSON object, got: {type(env_vars)}")
                return {}
            
            if not env_vars:
                logger.info("No environment variables found in file")
                return {}
            
            logger.info(f"Successfully loaded {len(env_vars)} environment variables")
            return env_vars
            
        except Exception as s3_error:
            if hasattr(s3_error, 'response') and s3_error.response.get('Error', {}).get('Code') == 'NoSuchKey':
                logger.error(f"Environment variables file not found: {env_s3_path}")
            elif hasattr(s3_error, 'response') and s3_error.response.get('Error', {}).get('Code') == 'NoSuchBucket':
                logger.error(f"S3 bucket not found: {bucket}")
            else:
                logger.error(f"Failed to read environment variables from S3: {str(s3_error)}")
            return {}
            
    except Exception as e:
        logger.error(f"Unexpected error in load_environment_variables: {str(e)}")
        return {}

def replace_env_placeholders(function_code, env_vars):
    """Replace ${variable_name} placeholders with environment variable values, including nested JSON properties"""
    import re
    
    try:
        # Find all ${variable_name} patterns, including dot notation for nested JSON
        pattern = r'\$\{([^}]+)\}'
        
        def replace_match(match):
            var_path = match.group(1).strip()
            
            # Check if it's a nested path (contains dots)
            if '.' in var_path:
                return replace_nested_env_variable(var_path, match.group(0), env_vars)
            else:
                # Simple environment variable
                env_value = env_vars.get(var_path)
                
                if env_value is not None:
                    logger.info(f"Replacing ${{{var_path}}} with environment variable value")
                    # Convert to string if needed
                    if isinstance(env_value, (dict, list)):
                        logger.info(f"Converting complex env value to JSON for {var_path}")
                        return json.dumps(env_value)
                    elif isinstance(env_value, bool):
                        return str(env_value).lower()
                    else:
                        return str(env_value)
                else:
                    logger.warning(f"Environment variable '{var_path}' not found, keeping placeholder")
                    return match.group(0)  # Return original placeholder if env var not found
        
        # Replace all placeholders
        replaced_code = re.sub(pattern, replace_match, function_code)
        
        return replaced_code
        
    except Exception as e:
        logger.error(f"Error replacing environment placeholders: {str(e)}")
        return function_code  # Return original code if replacement fails

def replace_nested_env_variable(var_path, original_placeholder, env_vars):
    """Handle nested JSON environment variables like data_backbone.glue_table_name"""
    
    try:
        # Split the path into parts
        path_parts = var_path.split('.')
        root_var = path_parts[0]
        nested_path = path_parts[1:]
        
        # Get the root environment variable
        root_value = env_vars.get(root_var)
        
        if root_value is None:
            logger.warning(f"Root environment variable '{root_var}' not found for nested path '{var_path}'")
            return original_placeholder
        
        # If root_value is already a dict/list, use it directly; otherwise parse as JSON
        if isinstance(root_value, (dict, list)):
            json_data = root_value
        else:
            # Try to parse as JSON string
            try:
                logger.info(f"Parsing JSON from root environment variable '{root_var}'")
                raw_value = str(root_value)
                
                # Try to fix common JSON formatting issues
                try:
                    # First try parsing as-is
                    json_data = json.loads(raw_value)
                except json.JSONDecodeError:
                    # If that fails, try fixing single quotes to double quotes
                    logger.info(f"Initial JSON parse failed, attempting to fix formatting for '{root_var}'")
                    fixed_value = raw_value.replace("'", '"')
                    json_data = json.loads(fixed_value)
                
                logger.info(f"Successfully parsed JSON from '{root_var}'")
            except json.JSONDecodeError as json_error:
                logger.error(f"Failed to parse JSON from environment variable '{root_var}': {str(json_error)}")
                logger.error(f"Raw value was: {str(root_value)[:200]}...")  # Log first 200 chars for debugging
                return original_placeholder
        
        # Navigate through the nested path
        current_data = json_data
        current_path = root_var
        
        for path_part in nested_path:
            current_path += f".{path_part}"
            
            if isinstance(current_data, dict):
                if path_part in current_data:
                    current_data = current_data[path_part]
                else:
                    logger.warning(f"Key '{path_part}' not found in JSON at path '{current_path}'")
                    return original_placeholder
            elif isinstance(current_data, list):
                try:
                    index = int(path_part)
                    if 0 <= index < len(current_data):
                        current_data = current_data[index]
                    else:
                        logger.warning(f"Array index '{path_part}' out of bounds at path '{current_path}' (length: {len(current_data)})")
                        return original_placeholder
                except ValueError:
                    logger.warning(f"Invalid array index '{path_part}' at path '{current_path}'")
                    return original_placeholder
            else:
                logger.warning(f"Cannot navigate further from '{current_path}' - value is not an object or array: {type(current_data)}")
                return original_placeholder
        
        # Convert the final value to string
        if isinstance(current_data, (dict, list)):
            # Complex objects as JSON strings
            logger.info(f"Converting nested value to JSON for path {var_path}")
            result = json.dumps(current_data)
            logger.info(f"Replacing ${{{var_path}}} with nested JSON value")
            return result
        elif isinstance(current_data, bool):
            # Booleans as lowercase strings for JSON compatibility
            result = str(current_data).lower()
            logger.info(f"Replacing ${{{var_path}}} with nested boolean: {result}")
            return result
        else:
            # Everything else (strings, numbers, None) as strings
            result = str(current_data).strip('`')  # Remove backticks if present
            logger.info(f"Replacing ${{{var_path}}} with nested value: {result}")
            return result
            
    except Exception as e:
        logger.error(f"Error processing nested environment variable '{var_path}': {str(e)}")
        return original_placeholder

 ##Helper Functions

def register_all_functions(spark):
    """Register all inline functions from S3 directory"""
    try:

        path_without_prefix = inline_function_s3_path.replace('s3://', '')
        bucket = path_without_prefix.split('/')[0]
        prefix = '/'.join(path_without_prefix.split('/')[1:]) + '/'
        
        # List all Python files in the inline functions directory
        response = s3.list_objects_v2(Bucket=bucket, Prefix=prefix)
        
        if 'Contents' in response:
            for obj in response['Contents']:
                if obj['Key'].endswith('.py'):
                    # Get the function content
                    response = s3.get_object(Bucket=bucket, Key=obj['Key'])
                    function_code = response['Body'].read().decode('utf-8')
                    
                    # Get function name from filename (remove .py extension)
                    func_name = obj['Key'].split('/')[-1][:-3]
                    
                    try:
                        # Create a new module namespace
                        module = types.ModuleType(func_name)
                        
                        # Execute the function code in the module's namespace
                        exec(function_code, module.__dict__)
                        
                        # Get the function from the module
                        if hasattr(module, func_name):
                            function = getattr(module, func_name)
                            # Register the function with Spark SQL
                            spark.udf.register(func_name, function)
                            logger.info(f"Registered inline UDF: {func_name}")
                    except Exception as func_error:
                        logger.warning(f"Failed to register inline function {func_name}: {str(func_error)}")
                        continue
        
    except Exception as e:
        logger.error(f"Error registering inline functions: {str(e)}")
        raise

def write_dataframe_to_csv(spark,df, s3_path, purge=False, outputRowLimit=None):
    """Write DataFrame as a single csv file to S3"""
    try:
        logger.info(f"Converting DataFrame to csv and writing to: {s3_path}")
        
        if purge:
           # Create an empty DataFrame with the same schema
           # Create an empty CSV string
            csv_content = ""
            
            # Write to S3 as a single file
            path_without_prefix = s3_path.replace('s3://', '')
            bucket = path_without_prefix.split('/')[0]
            key = '/'.join(path_without_prefix.split('/')[1:])
            
            # Ensure the key ends with .csv
            if not key.endswith('.csv'):
                key = f"{key}.csv"
                
            logger.info(f"Writing to bucket: {bucket}, key: {key}")
            
            response = s3.put_object(
                Bucket=bucket,
                Key=key,
                Body=csv_content
            )
            
            logger.info(f"Successfully wrote empty csv file to {s3_path}")
            return True

        else:
            # Apply row limit if specified
            if outputRowLimit is not None:
                logger.info(f"Limiting output to {outputRowLimit} rows")
                df = df.limit(outputRowLimit)

            # Convert DataFrame to CSV string buffer
            buffer = StringIO()
            pandas_df = df.toPandas()  # Convert Spark DataFrame to Pandas
            pandas_df.to_csv(buffer, index=False)
            csv_content = buffer.getvalue().rstrip('\n')  # Remove trailing newline

            # Upload to S3 with specific filename

             # Write to S3 as a single file
            path_without_prefix = s3_path.replace('s3://', '')
            bucket = path_without_prefix.split('/')[0]
            key = '/'.join(path_without_prefix.split('/')[1:])
            
            # Ensure the key ends with .json
            if not key.endswith('.csv'):
                key = f"{key}.csv"
                
            logger.info(f"Writing to bucket: {bucket}, key: {key}")
            
            response = s3.put_object(
                Bucket=bucket,
                Key=key,
                Body=csv_content
            )
            
            logger.info(f"Successfully wrote csv file to {s3_path}")
            return True

    except Exception as e:
        logger.error(f"Error writing DataFrame to csv: {str(e)}")
        raise

def download_function_from_s3(function_name, projectName):
    """Download Python function file from S3 and return its content"""
    try:
        
        path_without_prefix = custom_function_s3_path.replace('s3://', '')
        bucket = path_without_prefix.split('/')[0]
        key = f"{'/'.join(path_without_prefix.split('/')[1:])}/{projectName}/{function_name}.py"
        
        response = s3.get_object(Bucket=bucket, Key=key)
        function_code = response['Body'].read().decode('utf-8')
        return function_code
    except Exception as e:
        logger.error(f"Error downloading function from S3: {str(e)}")
        raise

def load_custom_function(function_code, function_name):
    """Load custom function from string code"""
    try:
        # Create a new module namespace
        import types
        module = types.ModuleType(function_name)
        
        # Execute the function code in the new module's namespace
        exec(function_code, module.__dict__)
        
        # Get the function from the module
        if not hasattr(module, function_name):
            raise ValueError(f"Function '{function_name}' not found in the module")
        
        return getattr(module, function_name)
    except Exception as e:
        logger.error(f"Error loading custom function: {str(e)}")
        raise

def get_data_from_glue_catalog(glueContext, database, table, cross_account_role_arn=None):
    """
    Retrieve data from Glue Data Catalog with proper data type preservation
    
    :param glueContext: GlueContext
    :param database: Glue database name
    :param table: Table name in the Glue catalog
    :param cross_account_role_arn: Optional cross-account role ARN (catalog_id extracted from this)
    :return: PySpark DataFrame with proper data types
    """
    try:
        # Build catalog parameters
        catalog_params = {
            'database': database,
            'table_name': table
        }
        
        # If cross-account role is specified, extract catalog ID from ARN
        if cross_account_role_arn:
            # Extract account ID from role ARN: arn:aws:iam::123456789012:role/RoleName
            catalog_id = cross_account_role_arn.split(':')[4]
            catalog_params['catalog_id'] = catalog_id
            logger.info(f"Using cross-account catalog ID: {catalog_id} for {database}.{table}")
        
        # Read from Glue catalog - this preserves all data types (INT, BIGINT, DOUBLE, TIMESTAMP, etc.)
        dynamic_frame = glueContext.create_dynamic_frame.from_catalog(**catalog_params)
        
        # Convert to Spark DataFrame
        df = dynamic_frame.toDF()
        
        logger.info(f"Successfully loaded table {database}.{table} with schema: {df.schema}")
        return df
        
    except Exception as e:
        logger.error(f"Error reading from Glue catalog {database}.{table}: {str(e)}")
        raise Exception(f"Failed to read from Glue catalog: {str(e)}")
        
        
def replicate_file(src_bucket, src_path, trg_bucket, trg_path, credentials=None):
    """
    Replicate a file from source S3 location to target S3 location.
    """
    try:
        # Use provided credentials or default client
        client = create_s3_client(credentials) if credentials else s3
        
        # Copy source file to target location
        copy_source = {
            'Bucket': src_bucket,
            'Key': src_path
        }
        
        # Use the provided input for the target bucket and path
        client.copy_object(
            CopySource=copy_source,
            Bucket=trg_bucket,
            Key=trg_path
        )
        logger.info(f"Successfully replicated file from s3://{src_bucket}/{src_path} to s3://{trg_bucket}/{trg_path}")
        
    except Exception as e:
        logger.error(f"Error replicating file: {str(e)}")
        raise

def write_status_to_s3(s3_path, status_data):
    """Write status data to S3"""
    try:
        
        path_without_prefix = s3_path.replace('s3://', '')
        bucket = path_without_prefix.split('/')[0]
        key = '/'.join(path_without_prefix.split('/')[1:])
        
        s3.put_object(
            Bucket=bucket,
            Key=key,
            Body=json.dumps(status_data, indent=2),
            ContentType='application/json'
        )
    except Exception as e:
        logger.error(f"Error writing status to S3: {str(e)}")
        raise

def handle_duplicate_columns(df):
    """Handle duplicate column names by renaming duplicates with 'right_' prefix"""
    try:
        columns = df.columns
        
        # Find duplicate column names
        seen = {}
        duplicates = set()
        
        for col in columns:
            if col in seen:
                duplicates.add(col)
            else:
                seen[col] = 0
            seen[col] += 1
        
        if not duplicates:
            return df  # No duplicates, return as-is
        
        logger.info(f"Detected duplicate columns from JOIN: {list(duplicates)}")
        
        # Rename duplicate columns
        # Keep the first occurrence as-is, rename subsequent occurrences
        new_columns = []
        column_count = {}
        
        for col in columns:
            if col not in column_count:
                column_count[col] = 0
            
            column_count[col] += 1
            
            # First occurrence keeps original name, subsequent get prefixed
            if column_count[col] == 1:
                new_columns.append(col)
            else:
                new_col_name = f"right_{col}"
                new_columns.append(new_col_name)
                logger.info(f"Renaming duplicate column '{col}' to '{new_col_name}'")
        
        # Apply new column names
        df = df.toDF(*new_columns)
        
        return df
        
    except Exception as e:
        logger.warning(f"Could not handle duplicate columns: {str(e)}")
        return df

def translate_sql_functions(query_text):
    """Translate SQL Server/Access functions to PySpark SQL equivalents"""
    import re
    
    # DateTime function mappings (case-insensitive)
    function_mappings = {
        # Access/SQL Server DateTime functions to PySpark
        r'DateTimeMonth\s*\(': 'month(',
        r'DateTimeYear\s*\(': 'year(',
        r'DateTimeDay\s*\(': 'day(',
        r'DateTimeHour\s*\(': 'hour(',
        r'DateTimeMinute\s*\(': 'minute(',
        r'DateTimeSecond\s*\(': 'second(',
        r'DateTimeQuarter\s*\(': 'quarter(',
        r'DateTimeWeek\s*\(': 'weekofyear(',
        
        # SQL Server specific functions
        r'\bYEAR\s*\(': 'year(',
        r'\bMONTH\s*\(': 'month(',
        r'\bDAY\s*\(': 'day(',
        r'\bDATEPART\s*\(\s*YEAR\s*,': 'year(',
        r'\bDATEPART\s*\(\s*MONTH\s*,': 'month(',
        r'\bDATEPART\s*\(\s*DAY\s*,': 'day(',
        r'\bDATEPART\s*\(\s*QUARTER\s*,': 'quarter(',
        r'\bDATEPART\s*\(\s*WEEK\s*,': 'weekofyear(',
        r'\bDATEPART\s*\(\s*HOUR\s*,': 'hour(',
        
        # String functions
        r'\bLEN\s*\(': 'length(',
        r'\bSUBSTRING\s*\(': 'substr(',
        
        # Conversion functions
        r'\bCONVERT\s*\(\s*VARCHAR': 'CAST(',
        r'\bISNULL\s*\(': 'coalesce(',
    }
    
    translated_query = query_text
    
    for pattern, replacement in function_mappings.items():
        translated_query = re.sub(pattern, replacement, translated_query, flags=re.IGNORECASE)
    
    # Convert VARCHAR to STRING (PySpark doesn't support VARCHAR)
    # Handles: CAST(... AS VARCHAR) or CAST(... AS VARCHAR(n))
    translated_query = re.sub(r'\bVARCHAR(?:\(\d+\))?\b', 'STRING', translated_query, flags=re.IGNORECASE)
    
    # Convert NUMERIC to DOUBLE (PySpark doesn't support NUMERIC)
    # Handles: CAST(... AS NUMERIC) or CAST(... AS NUMERIC(p,s))
    translated_query = re.sub(r'\bNUMERIC(?:\(\d+(?:,\d+)?\))?\b', 'DOUBLE', translated_query, flags=re.IGNORECASE)
    
    # Log if any translations were made
    if translated_query != query_text:
        logger.info(f"Translated SQL functions in query")
        logger.debug(f"Original: {query_text}")
        logger.debug(f"Translated: {translated_query}")
    
    return translated_query

def normalize_column_names(df):
    """Normalize DataFrame column names by trimming leading/trailing spaces"""
    try:
        # Get current column names and trim them
        old_columns = df.columns
        new_columns = [col.strip() for col in old_columns]
        
        # Only rename if there are changes
        if old_columns != new_columns:
            logger.info(f"Normalizing column names: {list(zip(old_columns, new_columns))}")
            # Rename columns
            for old_col, new_col in zip(old_columns, new_columns):
                if old_col != new_col:
                    df = df.withColumnRenamed(old_col, new_col)
        
        return df
    except Exception as e:
        logger.warning(f"Could not normalize column names: {str(e)}")
        return df

def register_dataframe_view(df, view_name):
    """Register dataframe as temp view if not already registered"""
    if view_name not in registered_views:
        df.createOrReplaceTempView(view_name)
        registered_views.add(view_name)
        logger.info(f"Registered view: {view_name}")

def auto_wrap_columns_with_spaces(query_text):
    """
    Automatically wrap column names containing spaces or special characters in backticks.
    This is a safety net for cases where the AI didn't add brackets.
    Special characters include: %, $, #, @, &, *, etc.
    """
    import re
    from pyspark.sql import SparkSession
    
    # Get all column names from all registered dataframes that need wrapping
    columns_needing_wrap = set()
    
    # Pattern to detect special characters that require backticks
    special_char_pattern = re.compile(r'[%$#@&*+\-/\\|<>!^~:;,.\[\]{}()=]')
    
    try:
        # Get current Spark session
        spark = SparkSession.builder.getOrCreate()
        
        for view_name in registered_views:
            # Get the schema for this view
            df = spark.table(view_name)
            for col in df.columns:
                # Add to set if column has spaces OR special characters
                if (' ' in col or special_char_pattern.search(col)) and col not in columns_needing_wrap:
                    columns_needing_wrap.add(col)
        
        if not columns_needing_wrap:
            return query_text  # No columns need wrapping, nothing to do
        
        # Sort by length (longest first) to avoid partial matches
        sorted_columns = sorted(columns_needing_wrap, key=len, reverse=True)
        
        wrapped_query = query_text
        wrapped_any = False
        
        # Helper function to check if position is inside backtick-quoted string
        def is_inside_backticks(text, pos):
            """Check if position is inside a backtick-quoted region"""
            # Count backticks before this position
            backtick_count = text[:pos].count('`')
            # If odd number of backticks before, we're inside a quoted region
            return backtick_count % 2 == 1
        
        for col_name in sorted_columns:
            # Find all occurrences of the column name (case-insensitive)
            escaped_col = re.escape(col_name)
            
            # Simple approach: find the exact column name, then check context
            # We'll manually verify it's not already wrapped and not inside quotes
            temp_query = wrapped_query
            offset = 0
            
            matches = []
            while True:
                # Find next occurrence (case-insensitive)
                lower_temp = temp_query.lower()
                lower_col = col_name.lower()
                pos = lower_temp.find(lower_col)
                
                if pos == -1:
                    break
                
                # Calculate actual position in original query
                actual_pos = offset + pos
                end_pos = actual_pos + len(col_name)
                
                # Check if already wrapped in backticks
                has_backtick_before = actual_pos > 0 and wrapped_query[actual_pos - 1] == '`'
                has_backtick_after = end_pos < len(wrapped_query) and wrapped_query[end_pos] == '`'
                
                # Check if inside a backtick-quoted region
                inside_backticks = is_inside_backticks(wrapped_query, actual_pos)
                
                # Only wrap if NOT already wrapped and NOT inside backticks
                if not has_backtick_before and not has_backtick_after and not inside_backticks:
                    matches.append((actual_pos, end_pos, wrapped_query[actual_pos:end_pos]))
                
                # Move past this occurrence
                temp_query = temp_query[pos + len(col_name):]
                offset += pos + len(col_name)
            
            # Apply wrapping in reverse order to preserve positions
            for start_pos, end_pos, matched_text in reversed(matches):
                wrapped_query = wrapped_query[:start_pos] + f'`{matched_text}`' + wrapped_query[end_pos:]
                wrapped_any = True
                reason = "spaces and special chars" if (' ' in col_name and special_char_pattern.search(col_name)) else \
                         "spaces" if ' ' in col_name else "special chars"
                logger.info(f"Auto-wrapped column ({reason}): '{col_name}' → `{col_name}`")
        
        if wrapped_any:
            logger.info("Query after auto-wrapping columns:")
            logger.debug(wrapped_query)
        
        return wrapped_query
        
    except Exception as e:
        logger.warning(f"Could not auto-wrap columns with special chars: {str(e)}")
        return query_text  # Return original query if wrapping fails


def assume_cross_account_role(role_arn):
    """
    Assume a cross-account role and return credentials
    """
    try:
        sts_client = boto3.client('sts')
        response = sts_client.assume_role(
            RoleArn=role_arn,
            RoleSessionName=f'glue-cross-account-{int(time.time())}'
        )
        
        credentials = {
            'AccessKeyId': response['Credentials']['AccessKeyId'],
            'SecretAccessKey': response['Credentials']['SecretAccessKey'],
            'SessionToken': response['Credentials']['SessionToken']
        }
        
        logger.info(f"Successfully assumed cross-account role: {role_arn}")
        return credentials
        
    except Exception as e:
        logger.error(f"Failed to assume cross-account role {role_arn}: {str(e)}")
        raise


def create_s3_client(credentials):
    """
    Create S3 client with provided credentials
    """
    return boto3.client(
        's3',
        aws_access_key_id=credentials['AccessKeyId'],
        aws_secret_access_key=credentials['SecretAccessKey'],
        aws_session_token=credentials['SessionToken']
    )


def create_athena_client(credentials):
    """
    Create Athena client with provided credentials
    """
    return boto3.client(
        'athena',
        aws_access_key_id=credentials['AccessKeyId'],
        aws_secret_access_key=credentials['SecretAccessKey'],
        aws_session_token=credentials['SessionToken']
    )


####### GLUE SPECIFIC CODE ##########

# First, get the required arguments
required_args = ['JOB_NAME']
args = getResolvedOptions(sys.argv, required_args)

# Then, try to get optional arguments one by one
try:
    workflow_json = getResolvedOptions(sys.argv, ['workflow_json'])['workflow_json']
except:
    workflow_json = None

try:
    custom_function_s3_path = getResolvedOptions(sys.argv, ['custom_function_s3_path'])['custom_function_s3_path']
except:
    custom_function_s3_path = None

try:
    inline_function_s3_path = getResolvedOptions(sys.argv, ['inline_function_s3_path'])['inline_function_s3_path']
except:
    inline_function_s3_path = None
try:
    db_output_path = getResolvedOptions(sys.argv, ['db_output_path'])['db_output_path']
except:
    db_output_path = None


#Set up global variables
s3 = boto3.client('s3')
athena_client = boto3.client('athena')
        
# Initialize dataframes dictionary
dataframes = {} 
# Track which dataframes have been registered as views
registered_views = set() 


def configure_spark_session(spark):
    """Configure Spark session with optimized settings"""
    # Optimize for small data processing
    spark.conf.set("spark.sql.adaptive.enabled", "true")
    spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")
    spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")
    spark.conf.set("spark.sql.shuffle.partitions", "4")
    spark.conf.set("spark.default.parallelism", "4")
    
    # Optimize broadcast joins for small tables
    spark.conf.set("spark.sql.autoBroadcastJoinThreshold", "10485760")  # 10MB
    spark.conf.set("spark.sql.broadcastTimeout", "300")
    
    # Memory management
    spark.conf.set("spark.memory.fraction", "0.8")
    spark.conf.set("spark.memory.storageFraction", "0.3")
    
    return spark

def main():
    logger.info("Starting Glue Job")
    try:
    
        sc = SparkContext()
        glueContext = GlueContext(sc)
        spark = glueContext.spark_session
        job = Job(glueContext)

        # Initialize job
        job.init(args['JOB_NAME'], args)

        # Clear the registered views set at the start of each execution
        registered_views.clear()

         # Register all inline functions
        register_all_functions(spark)
        logger.info("Inline functions registered")
        
        # Validate workflow_json parameter
        if workflow_json is None:
            raise Exception("workflow_json parameter is required but was not provided")
        
        logger.info(f"Parsing workflow JSON (length: {len(workflow_json)} chars)")
        
        # Regular processing continues...
        workflow_data = json.loads(workflow_json)

        # Process workflow
        workflow_status = process_workflow(spark, glueContext, workflow_data)
        
        registered_views.clear()
        
        
        job.commit()
        print("Job completed successfully")
        
        return {
            'statusCode': 200,
            'body': json.dumps({
                'status': 'completed',
                'completionTime': datetime.now().isoformat(),
                'nodes': workflow_status
            })
        }
    
    except Exception as e:
        logger.error(f"Error in glue: {str(e)}")
        # Re-raise to fail the Glue job
        raise

if __name__ == '__main__':
    main()

####### END OF GLUE SPECIFIC CODE ##########