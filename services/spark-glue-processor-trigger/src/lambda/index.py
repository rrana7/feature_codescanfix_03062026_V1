#© 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
#Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

import json
import boto3
import os

glue_job_name = os.environ['GLUE_JOB_NAME']

def lambda_handler(event, context):
    try:
        glue = boto3.client('glue')
        
        # Start the Glue job
        response = glue.start_job_run(
            JobName=glue_job_name,
            Arguments={
                '--workflow_json': json.dumps(event)
            }
        )
        
        # Return just the job run ID
        return {
            'jobRunId': response['JobRunId']
        }
        
    except Exception as e:
        print(f"Error: {str(e)}")
        return {
            'error': str(e)
        }