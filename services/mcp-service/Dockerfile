FROM node:20-slim

# Install system dependencies (Python for sec-edgar, curl for healthcheck)
RUN apt-get update && apt-get install -y \
    curl \
    python3 \
    python3-pip \
    python3-venv \
    && rm -rf /var/lib/apt/lists/*

# Install uv (Python package manager/runner for MCP servers)
RUN pip3 install --break-system-packages uv

# Install supergateway (bridges stdio MCP servers to SSE transport)
RUN npm install -g supergateway

# Pre-install MCP server packages for faster container startup
RUN uv tool install mcp-server-fetch
RUN uv tool install sec-edgar-mcp

WORKDIR /app

COPY healthcheck.js ./
COPY start.sh ./
RUN chmod +x start.sh

EXPOSE 3000 3001 3002

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -f http://localhost:3000/ || exit 1

CMD ["./start.sh"]
