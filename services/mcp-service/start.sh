#!/bin/bash
set -e

echo "Starting MCP Service..."

# Start health check server (port 3000)
node /app/healthcheck.js &
HEALTH_PID=$!

# Start MCP Fetch server via supergateway (stdio -> Streamable HTTP on port 3001)
echo "Starting MCP Fetch server on port 3001..."
supergateway --stdio "uvx mcp-server-fetch" --outputTransport streamableHttp --port 3001 &
FETCH_PID=$!

# Start SEC EDGAR MCP server via supergateway (stdio -> Streamable HTTP on port 3002)
echo "Starting SEC EDGAR MCP server on port 3002..."
supergateway --stdio "uvx sec-edgar-mcp" --outputTransport streamableHttp --port 3002 &
EDGAR_PID=$!

echo "All MCP servers started (fetch=$FETCH_PID, edgar=$EDGAR_PID, health=$HEALTH_PID)"

# Wait for any child process to exit
wait -n

# If any process exits unexpectedly, log and exit
echo "ERROR: A child process exited unexpectedly. Shutting down."
kill $HEALTH_PID $FETCH_PID $EDGAR_PID 2>/dev/null || true
exit 1
