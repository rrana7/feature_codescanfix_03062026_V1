# Use official Ollama image as base
FROM ollama/ollama:latest

# Set working directory
WORKDIR /root

# Expose Ollama API port
EXPOSE 11434

# Copy startup script
COPY start.sh /root/start.sh
RUN chmod +x /root/start.sh

# Set environment variables for required models (will be pulled on first startup)
ENV OLLAMA_MODELS="mistral-small3.2:latest,nomic-embed-text:latest"

# Set environment variables
ENV OLLAMA_HOST=0.0.0.0:11434
ENV OLLAMA_ORIGINS=*

# Run startup script
ENTRYPOINT ["/root/start.sh"]
