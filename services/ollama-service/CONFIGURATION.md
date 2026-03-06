# Ollama Service Environment Configuration

After deploying the Ollama service, update your application's environment configuration to use it.

## Get Service Endpoint

After running `deploy.ps1`, get the Ollama service endpoint:

```powershell
$serviceEndpoint = aws cloudformation describe-stacks `
    --stack-name ollama-service-stack `
    --region us-east-1 `
    --query 'Stacks[0].Outputs[?OutputKey==`OllamaServiceEndpoint`].OutputValue' `
    --output text

Write-Host "Ollama Service Endpoint: $serviceEndpoint"
```

## Update .env File

Based on the naming convention in `createLocalEnvironment.js`, update your root `.env` file:

```env
# Enable AI features
AI_FEATURES_ENABLED="yes"

# LLM Configuration (Chat Model)
AI_LLM_TYPE="ollama"
AI_LLM_NAME="mistral-nemo"
AI_LLM_SECRET={"baseUrl":"http://<ALB-DNS-NAME>"}

# Agent Configuration
AI_AGENT_TEMPERATURE="0.0"
AI_AGENT_MAX_TOKENS="64000"

# Embedding Model Configuration
AI_EMBED_MODEL_TYPE="ollama"
AI_EMBED_MODEL_NAME="embeddinggemma"

# Vector Database Configuration (no changes needed)
AI_VECT_DB_HOST="klc-vector-db.ccvqsm6eaqik.us-east-1.rds.amazonaws.com"
AI_VECT_DB_PORT="5432"
AI_VECT_DB_SECRET={"username":"postgres","password":"YOUR_PASSWORD"}
AI_VECT_DB_NAME="postgres"
AI_VECT_DB_LENGTH="1024"
AI_VECT_DB_STORE_DESCRIPTIONS="yes"

# RAG Configuration
AI_RAG_SEARCH_SIMILARITY_THRESHOLD="0.40"
AI_RAG_SEARCH_DEBUG_TOOLS="yes"
```

## Example with Actual Endpoint

Replace `<ALB-DNS-NAME>` with the actual DNS name from the CloudFormation output:

```env
AI_LLM_TYPE="ollama"
AI_LLM_NAME="mistral-nemo"
AI_LLM_SECRET={"baseUrl":"http://ollama-service-alb-123456789.us-east-1.elb.amazonaws.com"}

AI_EMBED_MODEL_TYPE="ollama"
AI_EMBED_MODEL_NAME="embeddinggemma"
```

## Bedrock_Interface.js Integration

The [server/interfaces/Bedrock_Interface.js](../../server/interfaces/Bedrock_Interface.js) file already handles Ollama:

```javascript
// For LLM (Chat Model)
case 'ollama':
    const ollamaBaseUrl = modelSecret.baseUrl || '127.0.0.1:11434';
    return new ChatOllama({
        model: modelName,
        baseUrl: ollamaBaseUrl,
        temperature,
        numPredict: maxTokens
    });

// For Embeddings
case 'ollama':
    const baseUrl = embeddingModelSecret.baseUrl || '127.0.0.1:11434';
    return new OllamaEmbeddings({
        model: embeddingModelName,
        baseUrl: baseUrl
    });
```

## Updating CloudFormation Template

If you want to inject the Ollama endpoint into the main application's CloudFormation template:

### Option 1: Manual Update

After deploying Ollama service, manually add to [cloudformation-template.yaml](../../cloudformation-template.yaml):

```yaml
# In the TaskDefinition > ContainerDefinitions > Environment section
- Name: AI_LLM_TYPE
  Value: ollama
- Name: AI_LLM_NAME
  Value: mistral-nemo
- Name: AI_EMBED_MODEL_TYPE
  Value: ollama
- Name: AI_EMBED_MODEL_NAME
  Value: embeddinggemma

# In the TaskDefinition > ContainerDefinitions > Secrets section
- Name: AI_LLM_SECRET
  ValueFrom: <ARN-of-secret-with-Ollama-baseUrl>
```

### Option 2: Cross-Stack Reference

Import the Ollama service endpoint in the main stack:

```yaml
# Add parameter to cloudformation-template.yaml
Parameters:
  OllamaServiceEndpoint:
    Type: String
    Description: 'Endpoint for Ollama service'
    Default: ''

# Then use in environment variables
- Name: AI_LLM_TYPE
  Value: ollama
- Name: AI_LLM_NAME
  Value: mistral-nemo
```

## Verify Configuration

After updating the environment and restarting your application:

1. Check that the application can reach Ollama:
   ```bash
   # From your application container or locally
   curl http://<ALB-DNS-NAME>/api/tags
   ```

2. Test LLM generation through your application's API

3. Check CloudWatch logs for any connection errors:
   ```powershell
   aws logs tail /ecs/kpmg-low-code --follow
   ```

## Alternative: Use Secrets Manager

For better security, store the Ollama endpoint in AWS Secrets Manager:

```powershell
# Create secret
$ollamaEndpoint = "http://ollama-service-alb-123456789.us-east-1.elb.amazonaws.com"
aws secretsmanager create-secret `
    --name kpmg-low-code-ollama-config `
    --secret-string "{\"baseUrl\":\"$ollamaEndpoint\"}" `
    --region us-east-1

# Get secret ARN
$secretArn = aws secretsmanager describe-secret `
    --secret-id kpmg-low-code-ollama-config `
    --region us-east-1 `
    --query 'ARN' `
    --output text
```

Then reference in CloudFormation:
```yaml
Secrets:
  - Name: AI_LLM_SECRET
    ValueFrom: !Ref OllamaConfigSecretArn
```

## Troubleshooting

### Application Can't Connect to Ollama

1. **Check security groups**: Ensure the main application's ECS security group can access the Ollama security group on port 11434

2. **Update security group** (if needed):
   ```powershell
   $ollamaSG = aws cloudformation describe-stacks `
       --stack-name ollama-service-stack `
       --query 'Stacks[0].Outputs[?OutputKey==`SecurityGroupId`].OutputValue' `
       --output text
   
   $appSG = "sg-xxxxx"  # Your application security group
   
   aws ec2 authorize-security-group-ingress `
       --group-id $ollamaSG `
       --protocol tcp `
       --port 11434 `
       --source-group $appSG
   ```

3. **Verify endpoint is correct**: Check that the baseUrl doesn't include the protocol twice or has typos

4. **Check ALB health**: Ensure target group shows healthy targets

### Wrong Model Names

The environment uses different model names:
- LLM: `mistral-nemo` (not `mistral`)
- Embedding: `embeddinggemma` (optimized for vector embeddings)

Verify with:
```bash
curl http://<ALB-DNS-NAME>/api/tags | jq '.models[].name'
```
