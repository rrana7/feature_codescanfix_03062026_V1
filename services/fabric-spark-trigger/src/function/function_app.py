# © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
# Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

import json
import os
import logging
import azure.functions as func
from azure.identity import DefaultAzureCredential, ClientSecretCredential
import requests

# Environment variables
FABRIC_WORKSPACE_ID = os.environ.get('FABRIC_WORKSPACE_ID')
FABRIC_NOTEBOOK_ID = os.environ.get('FABRIC_NOTEBOOK_ID')
AZURE_TENANT_ID = os.environ.get('AZURE_TENANT_ID')
AZURE_CLIENT_ID = os.environ.get('AZURE_CLIENT_ID')
AZURE_CLIENT_SECRET = os.environ.get('AZURE_CLIENT_SECRET')

app = func.FunctionApp()

@app.route(route="TriggerFunction", auth_level=func.AuthLevel.FUNCTION)
def main(req: func.HttpRequest) -> func.HttpResponse:
    """
    Triggers Microsoft Fabric Spark notebook execution.
    Equivalent to AWS Glue trigger Lambda.
    """
    logging.info('Fabric Spark Trigger Function processing request')

    try:
        # Parse request body
        req_body = req.get_json()
        
        # Get Azure credentials
        if AZURE_CLIENT_ID and AZURE_CLIENT_SECRET and AZURE_TENANT_ID:
            credential = ClientSecretCredential(
                tenant_id=AZURE_TENANT_ID,
                client_id=AZURE_CLIENT_ID,
                client_secret=AZURE_CLIENT_SECRET
            )
        else:
            credential = DefaultAzureCredential()
        
        # Get access token for Fabric API
        token = credential.get_token("https://api.fabric.microsoft.com/.default")
        
        # Fabric REST API endpoint for running notebook
        # https://learn.microsoft.com/en-us/rest/api/fabric/spark/items/run-on-demand-item-job
        api_url = (
            f"https://api.fabric.microsoft.com/v1/workspaces/{FABRIC_WORKSPACE_ID}"
            f"/items/{FABRIC_NOTEBOOK_ID}/jobs/instances?jobType=RunNotebook"
        )
        
        headers = {
            "Authorization": f"Bearer {token.token}",
            "Content-Type": "application/json"
        }
        
        # Create payload for Fabric notebook
        # Pass the workflow data as notebook parameters
        payload = {
            "executionData": {
                "parameters": {
                    "workflow_json": json.dumps(req_body)
                }
            }
        }
        
        # Start Fabric notebook job
        response = requests.post(api_url, headers=headers, json=payload)
        response.raise_for_status()
        
        result = response.json()
        
        # Extract job run ID
        job_run_id = result.get('id')
        
        logging.info(f'Fabric notebook job started: {job_run_id}')
        
        return func.HttpResponse(
            json.dumps({'jobRunId': job_run_id}),
            mimetype="application/json",
            status_code=200
        )
        
    except ValueError as ve:
        logging.error(f"Invalid request body: {str(ve)}")
        return func.HttpResponse(
            json.dumps({'error': f"Invalid request: {str(ve)}"}),
            mimetype="application/json",
            status_code=400
        )
    except Exception as e:
        logging.error(f"Error triggering Fabric notebook: {str(e)}")
        return func.HttpResponse(
            json.dumps({'error': str(e)}),
            mimetype="application/json",
            status_code=500
        )
