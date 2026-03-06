#© 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
#Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

import json
import boto3
import traceback
from urllib.parse import urlparse
import os

glue_job_name = os.environ['GLUE_JOB_NAME']

def parse_s3_path(s3_path):
    """Parse S3 path into bucket and key"""
    parsed = urlparse(s3_path)
    bucket = parsed.netloc
    key = parsed.path.lstrip('/')
    return bucket, key

def lambda_handler(event, context):
    try:
        print(f"Received event: {json.dumps(event)}")
        
        s3 = boto3.client('s3')
        
        # Get parameters from event
        job_run_id = event.get('jobRunId')
        s3_path = event.get('s3Path', '').rstrip('/')
        output_path = event.get('outputPath', '').strip('/')
        batch_id = event.get('batchID')
        exec_type = event.get('execType', '').lower() if event.get('execType') is not None else None

        # Initialize glue status and error message
        glue_status = None
        error_message = None


        # Get Glue job status if jobRunId is provided
        if exec_type == 'glue':
            glue = boto3.client('glue')
            glue_response = glue.get_job_run(
                JobName=glue_job_name,
                RunId=job_run_id
            )
            glue_status = glue_response['JobRun']['JobRunState']
            
            # If Glue job failed, get the error message but continue to check for nodes
            if glue_status == 'FAILED':
                error_message = glue_response['JobRun'].get('ErrorMessage', 'Unknown error')
                # Don't return immediately - check if S3 status file exists with processed nodes
                
        # Build paths
        base_path = f"{s3_path}/{output_path}/{batch_id}"
        bucket, base_key = parse_s3_path(base_path)

        # Check for final status
        try:
            status_response = s3.get_object(
                Bucket=bucket,
                Key=f"{base_key}/status.json"
            )
            status = json.loads(status_response['Body'].read().decode('utf-8'))
            
            # If Glue job failed, return error status but include any processed nodes
            if error_message:
                return {
                    'status': 'error',
                    'nodes': status.get('nodes', []),
                    'error': error_message
                }
            
            return {
                'status': status.get('status'),
                'completedOn': status.get('completionTime'),
                'nodes': status.get('nodes', [])
            }
            
        except s3.exceptions.NoSuchKey:
            # If no S3 status file and Glue job failed, return error with no nodes
            if error_message:
                return {
                    'status': 'error',
                    'completedOn': None,
                    'nodes': [],
                    'error': error_message
                }
                
            return {
                'status': 'in progress',
                'completedOn': None,
                'nodes': []
            }
            
    except Exception as e:
        print(f"Error: {str(e)}")
        print(traceback.format_exc())
        return {
            'status': 'error',
            'completedOn': None,
            'nodes': [],
            'error': str(e)
        }
