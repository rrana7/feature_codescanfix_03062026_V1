# © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
# Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

import json
import os
import logging
import traceback
import azure.functions as func
from azure.identity import DefaultAzureCredential, ClientSecretCredential
from azure.storage.filedatalake import DataLakeServiceClient
import requests

# Environment variables
FABRIC_WORKSPACE_ID = os.environ.get('FABRIC_WORKSPACE_ID')
AZURE_STORAGE_ACCOUNT_NAME = os.environ.get('AZURE_STORAGE_ACCOUNT_NAME')
AZURE_TENANT_ID = os.environ.get('AZURE_TENANT_ID')
AZURE_CLIENT_ID = os.environ.get('AZURE_CLIENT_ID')
AZURE_CLIENT_SECRET = os.environ.get('AZURE_CLIENT_SECRET')

app = func.FunctionApp()

def parse_storage_path(storage_path):
    """Parse ADLS/OneLake path into container and key"""
    # Support both abfss:// and https:// formats
    if storage_path.startswith('abfss://'):
        # abfss://container@account.dfs.core.windows.net/path
        path = storage_path.replace('abfss://', '')
        parts = path.split('@')
        container = parts[0]
        remaining = parts[1].split('/', 1)
        key = remaining[1] if len(remaining) > 1 else ''
    elif storage_path.startswith('https://'):
        # https://account.dfs.core.windows.net/container/path
        path = storage_path.replace('https://', '')
        parts = path.split('/', 2)
        container = parts[1] if len(parts) > 1 else ''
        key = parts[2] if len(parts) > 2 else ''
    else:
        # Assume container/path format
        parts = storage_path.split('/', 1)
        container = parts[0]
        key = parts[1] if len(parts) > 1 else ''
    
    return container, key

@app.route(route="StatusCheckerFunction", auth_level=func.AuthLevel.FUNCTION)
def main(req: func.HttpRequest) -> func.HttpResponse:
    """
    Checks Microsoft Fabric Spark job status.
    Equivalent to AWS Lambda status checker.
    """
    logging.info('Fabric Status Checker Function processing request')

    try:
        # Parse request body
        req_body = req.get_json()
        logging.info(f"Received event: {json.dumps(req_body)}")
        
        job_run_id = req_body.get('jobRunId')
        storage_path = req_body.get('storagePath', '').rstrip('/')
        output_path = req_body.get('outputPath', '').strip('/')
        batch_id = req_body.get('batchID')
        exec_type = req_body.get('execType', '').lower() if req_body.get('execType') else None
        
        # Get Azure credentials
        if AZURE_CLIENT_ID and AZURE_CLIENT_SECRET and AZURE_TENANT_ID:
            credential = ClientSecretCredential(
                tenant_id=AZURE_TENANT_ID,
                client_id=AZURE_CLIENT_ID,
                client_secret=AZURE_CLIENT_SECRET
            )
        else:
            credential = DefaultAzureCredential()
        
        fabric_status = None
        error_message = None
        
        # Check Fabric job status if jobRunId provided
        if exec_type == 'fabric' and job_run_id:
            try:
                token = credential.get_token("https://api.fabric.microsoft.com/.default")
                
                # Get Fabric job status
                # https://learn.microsoft.com/en-us/rest/api/fabric/spark/items/get-item-job-instance
                api_url = (
                    f"https://api.fabric.microsoft.com/v1/workspaces/{FABRIC_WORKSPACE_ID}"
                    f"/items/jobs/instances/{job_run_id}"
                )
                
                headers = {"Authorization": f"Bearer {token.token}"}
                response = requests.get(api_url, headers=headers)
                response.raise_for_status()
                
                result = response.json()
                fabric_status = result.get('status')  # 'NotStarted', 'InProgress', 'Completed', 'Failed', 'Cancelled'
                
                if fabric_status == 'Failed':
                    error_message = result.get('failureReason', 'Unknown error')
                    
            except Exception as fabric_error:
                logging.warning(f"Could not get Fabric job status: {str(fabric_error)}")
        
        # Build storage paths
        base_path = f"{storage_path}/{output_path}/{batch_id}"
        container, base_key = parse_storage_path(base_path)
        
        # Try to read status.json from storage
        try:
            # Create DataLakeServiceClient
            account_url = f"https://{AZURE_STORAGE_ACCOUNT_NAME}.dfs.core.windows.net"
            datalake_client = DataLakeServiceClient(account_url=account_url, credential=credential)
            
            file_system_client = datalake_client.get_file_system_client(file_system=container)
            file_client = file_system_client.get_file_client(f"{base_key}/status.json")
            
            download = file_client.download_file()
            status_content = download.readall().decode('utf-8')
            status = json.loads(status_content)
            
            # If Fabric job failed, return error status but include any processed nodes
            if error_message:
                return func.HttpResponse(
                    json.dumps({
                        'status': 'error',
                        'nodes': status.get('nodes', []),
                        'error': error_message
                    }),
                    mimetype="application/json",
                    status_code=200
                )
            
            return func.HttpResponse(
                json.dumps({
                    'status': status.get('status'),
                    'completedOn': status.get('completionTime'),
                    'nodes': status.get('nodes', [])
                }),
                mimetype="application/json",
                status_code=200
            )
            
        except Exception as storage_error:
            logging.info(f"Status file not found or error reading: {str(storage_error)}")
            
            # If no storage status file and Fabric job failed, return error with no nodes
            if error_message:
                return func.HttpResponse(
                    json.dumps({
                        'status': 'error',
                        'completedOn': None,
                        'nodes': [],
                        'error': error_message
                    }),
                    mimetype="application/json",
                    status_code=200
                )
            
            return func.HttpResponse(
                json.dumps({
                    'status': 'in progress',
                    'completedOn': None,
                    'nodes': []
                }),
                mimetype="application/json",
                status_code=200
            )
    
    except ValueError as ve:
        logging.error(f"Invalid request body: {str(ve)}")
        return func.HttpResponse(
            json.dumps({
                'status': 'error',
                'completedOn': None,
                'nodes': [],
                'error': str(ve)
            }),
            mimetype="application/json",
            status_code=400
        )
    except Exception as e:
        logging.error(f"Error checking status: {str(e)}")
        logging.error(traceback.format_exc())
        return func.HttpResponse(
            json.dumps({
                'status': 'error',
                'completedOn': None,
                'nodes': [],
                'error': str(e)
            }),
            mimetype="application/json",
            status_code=500
        )
