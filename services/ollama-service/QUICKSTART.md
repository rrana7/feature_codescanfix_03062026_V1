# Quick Start: Deploy Ollama Service

This is a quick reference guide for deploying the Ollama LLM service to AWS ECS Fargate.

## Prerequisites ✓

- AWS CLI configured
- SAM CLI installed  
- Docker running
- ECR repo exists: `345594590874.dkr.ecr.us-east-1.amazonaws.com/ollama-service`

## Deployment Steps

### 1️⃣ Build Docker Image (10-15 min)

```powershell
cd services/ollama-service
.\build.ps1
```

This builds a Docker image with:
- **mistral-nemo** LLM (~12GB)
- **embeddinggemma** embeddings (~274MB)

### 2️⃣ Deploy to ECS (5-10 min)

```powershell
.\deploy.ps1
```

This creates:
- ECS Fargate service (4 vCPU, 8GB RAM)
- Internal Application Load Balancer
- Auto-scaling (1-4 tasks)
- Security groups & health checks

### 3️⃣ Get Service Endpoint

```powershell
$endpoint = aws cloudformation describe-stacks `
    --stack-name ollama-service-stack `
    --query 'Stacks[0].Outputs[?OutputKey==`OllamaServiceEndpoint`].OutputValue' `
    --output text

Write-Host "Ollama Endpoint: $endpoint"
```

### 4️⃣ Update Application Config

Edit your root `.env` file:

```env
AI_FEATURES_ENABLED="yes"
AI_LLM_TYPE="ollama"
AI_LLM_NAME="mistral-nemo"
AI_LLM_SECRET={"baseUrl":"http://<YOUR-ALB-DNS>"}
AI_EMBED_MODEL_TYPE="ollama"
AI_EMBED_MODEL_NAME="embeddinggemma"
```

Replace `<YOUR-ALB-DNS>` with the endpoint from step 3.

### 5️⃣ Verify Deployment

```powershell
# Test health
curl http://<YOUR-ALB-DNS>/api/tags

# Check logs
aws logs tail /ecs/ollama-service --follow

# Check service status
aws ecs describe-services --cluster kpmg-low-code-cluster --services ollama-service
```

## Quick Commands

### View Logs
```powershell
aws logs tail /ecs/ollama-service --follow
```

### Check Service Status
```powershell
aws ecs describe-services --cluster kpmg-low-code-cluster --services ollama-service
```

### List Models
```bash
curl http://<YOUR-ALB-DNS>/api/tags | jq '.models[].name'
```

### Test LLM
```bash
curl http://<YOUR-ALB-DNS>/api/generate -d '{
  "model": "mistral-nemo",
  "prompt": "What is AWS?",
  "stream": false
}'
```

### Scale Service
```powershell
# Stop (set to 0 tasks)
aws ecs update-service --cluster kpmg-low-code-cluster --service ollama-service --desired-count 0

# Start (set to 1 task)
aws ecs update-service --cluster kpmg-low-code-cluster --service ollama-service --desired-count 1
```

### Delete Stack
```powershell
.\cleanup.ps1
```

## Costs

Approximately **$167/month** for 1 task running 24/7:
- ECS Fargate: ~$140/month
- ALB: ~$22/month
- CloudWatch Logs: ~$5/month

💡 **Tip**: Set desired count to 0 when not in use to save costs.

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Build takes too long | Normal - models are large (~12GB total) |
| Service not starting | Check CloudWatch logs: `aws logs tail /ecs/ollama-service` |
| Connection refused | Verify security groups allow port 11434 |
| Models not found | Check models were pre-pulled: `curl <ALB>/api/tags` |
| High memory usage | Normal - mistral-nemo uses ~12GB |

## File Structure

```
services/ollama-service/
├── Dockerfile              # Docker image with pre-pulled models
├── start.sh                # Container startup script
├── template.yaml           # CloudFormation/SAM template
├── build.ps1               # Build and push Docker image
├── deploy.ps1              # Deploy ECS service
├── cleanup.ps1             # Delete CloudFormation stack
├── README.md               # Comprehensive documentation
├── CONFIGURATION.md        # Environment configuration guide
└── QUICKSTART.md          # This file
```

## Next Steps

After deployment:
1. ✅ Restart your main application to pick up new environment variables
2. ✅ Test AI features through your application
3. ✅ Monitor CloudWatch metrics for CPU/memory usage
4. ✅ Review auto-scaling behavior under load

For detailed documentation, see [README.md](README.md).
