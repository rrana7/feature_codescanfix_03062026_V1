# MCP Service (Sidecar)

ECS Fargate sidecar container that hosts MCP (Model Context Protocol) servers alongside the main application. Uses [supergateway](https://github.com/supercorp-ai/supergateway) to bridge stdio-based MCP servers to Streamable HTTP transport.

## Architecture

```
ECS Task (Fargate)
┌──────────────────────────────────────────────────┐
│                                                  │
│  Main App Container                              │
│  ├── Agent → http://localhost:3001/mcp (Fetch)   │
│  └── Agent → http://localhost:3002/mcp (EDGAR)   │
│                                                  │
│  MCP Sidecar Container (Essential: false)        │
│  ├── supergateway → mcp-server-fetch  (port 3001)│
│  ├── supergateway → sec-edgar-mcp     (port 3002)│
│  └── healthcheck server               (port 3000)│
│                                                  │
└──────────────────────────────────────────────────┘
```

Both containers share `localhost` via Fargate's `awsvpc` networking mode — no service discovery or cross-service networking required.

## Deployment

### 1. Deploy the ECR repository

```powershell
.\deploy.ps1
```

Creates a CloudFormation stack with an ECR repository for the sidecar image.

### 2. Build and push the Docker image

```powershell
.\build.ps1
```

Builds the sidecar Docker image and pushes it to ECR.

### 3. Update the main app stack

Redeploy the main CloudFormation stack (`cloudformation-template.yaml` or `cloudformation-template-gs.yaml`). The sidecar container is already defined in the task definition and will pull the image from ECR.

```powershell
# Or force a new deployment of the existing service:
aws ecs update-service --cluster <cluster-name> --service <service-name> --force-new-deployment --region us-east-1
```

## Running Locally

Start the MCP servers (supergateway is in devDependencies):

```bash
# MCP Fetch (port 3001)
npx supergateway --stdio "uvx mcp-server-fetch" --outputTransport streamableHttp --port 3001 --basePath /mcp &

# SEC EDGAR (port 3002)
npx supergateway --stdio "uvx sec-edgar-mcp" --outputTransport streamableHttp --port 3002 --basePath /mcp &
```

No `.env` changes needed — `mcp-servers.json` already points to `localhost`.

## Adding a New MCP Server

### 1. `start.sh` — add a supergateway entry on the next port

For a **Node.js** MCP server:
```bash
supergateway --stdio "npx -y @some-org/mcp-server-name" --outputTransport streamableHttp --port 3003 &
```

For a **Python** MCP server:
```bash
supergateway --stdio "uvx some-mcp-server" --outputTransport streamableHttp --port 3003 &
```

### 2. `server/agent/mcp-servers.json` — register it with the agent

```json
{
  "servers": {
    "fetch": { "url": "http://localhost:3001/mcp" },
    "sec-edgar": { "url": "http://localhost:3002/mcp" },
    "new-server": { "url": "http://localhost:3003/mcp" }
  }
}
```

### 3. `Dockerfile` — pre-install the package (optional, faster cold start)

```dockerfile
# Node.js server:
RUN npm install -g @some-org/mcp-server-name

# Python server:
RUN uv tool install some-mcp-server
```

### 4. `healthcheck.js` — add the port to the health check

```javascript
const MCP_PORTS = { fetch: 3001, 'sec-edgar': 3002, 'new-server': 3003 };
```

### 5. Rebuild and deploy

```powershell
.\build.ps1
# Then force a new deployment of the main app service
aws ecs update-service --cluster <cluster-name> --service <service-name> --force-new-deployment --region us-east-1
```

## Removing an MCP Server

1. Remove the `supergateway` line from `start.sh`
2. Remove the entry from `server/agent/mcp-servers.json`
3. Remove the `RUN npm install` / `RUN uv tool install` line from `Dockerfile`
4. Remove the port from `healthcheck.js` `MCP_PORTS` map
5. Rebuild: `.\build.ps1`

## Port Assignments

| Port | Server | Type |
|------|--------|------|
| 3000 | Health check | Node.js HTTP |
| 3001 | MCP Fetch | Python via supergateway |
| 3002 | SEC EDGAR | Python via supergateway |

## Troubleshooting

**Sidecar container not starting**: Check CloudWatch logs under the `mcp-service` stream prefix in your log group. The sidecar is marked `Essential: false` so the main app will still run.

**Connection refused on localhost:3001**: The sidecar may still be starting up. Check the sidecar health check status in ECS console. The `StartPeriod` is 15 seconds.

**Container exits immediately**: Check CloudWatch logs for supergateway or MCP server startup errors (e.g., missing Python packages).

**Health check failing**: The health server on port 3000 checks TCP connectivity to all MCP server ports. If one server fails to start, the health check returns 503 with details on which server is down.
