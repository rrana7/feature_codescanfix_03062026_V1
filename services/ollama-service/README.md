# Ollama Service for ECS Fargate

This service deploys Ollama LLM (Large Language Model) and embedding models to AWS ECS Fargate for use with the KPMG Low-Code application.

## Overview

- **LLM Model**: mistral-nemo (default)
- **Embedding Model**: embeddinggemma (default)
- **Platform**: AWS ECS Fargate (CPU-based inference)
- **Compute**: 4096 CPU units (4 vCPU), 8192 MB Memory
- **Port**: 11434 (Ollama API)
- **VPC**: vpc-051ce14b1a14f9cd3
- **Subnets**: subnet-0217df072597f4177, subnet-0f624530ae5873771

## Architecture

```
┌─────────────────────┐
│  Application (ECS)  │
│  server/.env        │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  Internal ALB       │
│  Port 80            │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  Ollama ECS Service │
│  Port 11434         │
│  - mistral-nemo     │
│  - embeddinggemma   │
└─────────────────────┘
```

## Pre-requisites

1. **AWS CLI** configured with appropriate credentials
2. **SAM CLI** installed (`choco install aws-sam-cli` or `brew install aws-sam-cli`)
3. **Docker** installed and running
4. **ECR Repository** already created: `345594590874.dkr.ecr.us-east-1.amazonaws.com/ollama-service`
5. **ECS Cluster** already exists: `kpmg-low-code-cluster`

## Deployment Steps

### 1. Build Docker Image

The Docker image pre-pulls the models at build time (increases image size to ~4-8GB but ensures fast startup):

```powershell
.\build.ps1
```

This will:
- Authenticate with AWS ECR
- Build the Docker image for linux/amd64 platform
- Configure lazy loading for mistral-nemo and embeddinggemma models
- Tag with both `latest` and timestamp
- Push to ECR repository

**Note**: Build takes 10-15 minutes due to model downloads.

### 2. Deploy to ECS

```powershell
.\deploy.ps1
```

This will:
- Deploy the CloudFormation/SAM stack
- Create ECS Fargate service with auto-scaling
- Create internal Application Load Balancer
- Configure security groups and networking
- Set up health checks and monitoring

### 3. Update Application Configuration

After deployment, update your application's environment configuration:

1. Get the Ollama service endpoint from CloudFormation outputs:
   ```powershell
   aws cloudformation describe-stacks --stack-name ollama-service-stack --query 'Stacks[0].Outputs[?OutputKey==`OllamaServiceEndpoint`].OutputValue' --output text
   ```

2. Update `server/.env`:
   ```env
   AI_LLM_MODEL_PROVIDER=ollama
   AI_LLM_MODEL_NAME=mistral-nemo
   AI_LLM_MODEL_PROVIDER_BASE_URL=http://<ALB-DNS-NAME>:80
   AI_VECT_DB_MODEL_PROVIDER=ollama
   AI_VECT_DB_MODEL_NAME=embeddinggemma
   ```

3. Restart your application ECS service to pick up the new environment variables.

## Health Checks

### Service Health

Check if the Ollama service is running:

```bash
# Get the ALB DNS name
ALB_DNS=$(aws cloudformation describe-stacks --stack-name ollama-service-stack --query 'Stacks[0].Outputs[?OutputKey==`LoadBalancerDNS`].OutputValue' --output text)

# Check health
curl http://$ALB_DNS/api/tags
```

### List Available Models

```bash
curl http://$ALB_DNS/api/tags | jq '.models[].name'
```

Expected output:
```json
"mistral-nemo"
"embeddinggemma"
```

### Test LLM Generation

```bash
curl http://$ALB_DNS/api/generate -d '{
  "model": "mistral-nemo",
  "prompt": "Hello, who are you?",
  "stream": false
}'
```

### Test Embedding Generation

```bash
curl http://$ALB_DNS/api/embeddings -d '{
  "model": "embeddinggemma",
  "prompt": "Hello world"
}'  
```

## Auto-Scaling Configuration

The service automatically scales based on:

- **CPU Utilization**: Target 70% (scale out in 60s, scale in after 300s)
- **Memory Utilization**: Target 80% (scale out in 60s, scale in after 300s)
- **Min Tasks**: 1
- **Max Tasks**: 4

## Monitoring

### CloudWatch Logs

```bash
aws logs tail /ecs/ollama-service --follow
```

### ECS Service Status

```bash
aws ecs describe-services --cluster kpmg-low-code-cluster --services ollama-service
```

### Task Health

```bash
aws ecs list-tasks --cluster kpmg-low-code-cluster --service-name ollama-service
```

## Model Management

### Switch to Different Models

To use different models, update the Dockerfile and rebuild:

```dockerfile
# In Dockerfile, change the model names:
RUN ollama serve & \
    sleep 10 && \
    ollama pull llama3.1 && \
    ollama pull mxbai-embed-large && \
    pkill ollama
```

Then rebuild and redeploy:
```powershell
.\build.ps1
.\deploy.ps1
```

### Supported Models

LLM Models:
- `mistral-nemo` (default, ~12GB)
- `llama3.1` (~4.7GB)
- `llama2` (~3.8GB)
- `codellama` (~3.8GB)
- `phi3` (~2.3GB)

Embedding Models:
- `embeddinggemma` (default, ~274MB)
- `nomic-embed-text` (~274MB)
- `mxbai-embed-large` (~669MB)
- `all-minilm` (~23MB)

See [Ollama Model Library](https://ollama.ai/library) for full list.

## Troubleshooting

### Service Not Starting

1. Check CloudWatch Logs:
   ```bash
   aws logs tail /ecs/ollama-service --follow
   ```

2. Check ECS task status:
   ```bash
   aws ecs describe-tasks --cluster kpmg-low-code-cluster --tasks <task-id>
   ```

3. Verify security groups allow traffic on port 11434

### Models Not Loading

1. SSH into the ECS task (via ECS Exec):
   ```bash
   aws ecs execute-command --cluster kpmg-low-code-cluster --task <task-id> --container ollama-container --interactive --command "/bin/bash"
   ```

2. Inside container, check models:
   ```bash
   ollama list
   ```

### High Memory Usage

- mistral-nemo uses ~12GB model + ~4GB runtime = ~16GB total
- If memory issues occur, consider:
  - Using smaller models (llama2, phi3)
  - Increasing task memory to 16384 MB
  - Switching to EC2 launch type with larger instances

### Slow Inference

CPU-based inference is slower than GPU. For better performance:
- Use smaller models (phi3, llama2)
- Increase CPU allocation (up to 16384 units)
- Consider GPU instances (requires EC2 launch type)

### Connection Timeouts

1. Verify ALB health checks are passing:
   ```bash
   aws elbv2 describe-target-health --target-group-arn <target-group-arn>
   ```

2. Check security groups allow traffic from application security group

3. Verify VPC routing and subnet configuration

## Cost Estimation

Approximate monthly costs (us-east-1):

- **ECS Fargate**: ~$140/month (1 task, 4 vCPU, 8GB RAM, 24/7)
- **Application Load Balancer**: ~$22/month
- **CloudWatch Logs**: ~$5/month (7 days retention)
- **ECR Storage**: ~$0.10/month (~5GB image)
- **Data Transfer**: Variable based on usage

**Total**: ~$167/month for 1 task running 24/7

To reduce costs:
- Set `DesiredCount: 0` when not in use
- Use smaller models
- Reduce auto-scaling max capacity

## Cleanup

To delete the entire stack:

```powershell
aws cloudformation delete-stack --stack-name ollama-service-stack
```

To keep infrastructure but stop tasks:

```powershell
aws ecs update-service --cluster kpmg-low-code-cluster --service ollama-service --desired-count 0
```

## Integration with Bedrock_Interface.js

The application already supports Ollama via [server/interfaces/Bedrock_Interface.js](../../server/interfaces/Bedrock_Interface.js):

```javascript
case 'ollama':
    const ollamaBaseUrl = modelSecret.baseUrl || '127.0.0.1:11434';
    return new ChatOllama({
        model: modelName,
        baseUrl: ollamaBaseUrl,
        temperature,
        numPredict: maxTokens
    });
```

Ensure your environment variables match:
- `AI_LLM_MODEL_PROVIDER`: "ollama"
- `AI_LLM_MODEL_NAME`: "mistral-nemo"
- Secret `GEN_AI_CHAT_MODEL_SECRET` contains: `{"baseUrl": "http://<ALB-DNS>:80"}`

## Additional Resources

- [Ollama Documentation](https://github.com/ollama/ollama)
- [Ollama Model Library](https://ollama.ai/library)
- [AWS ECS Fargate Pricing](https://aws.amazon.com/fargate/pricing/)
- [LangChain Ollama Integration](https://js.langchain.com/docs/integrations/chat/ollama)

## Support

For issues or questions:
1. Check CloudWatch Logs for errors
2. Review ECS task events
3. Verify health check endpoints
4. Check security group configurations
