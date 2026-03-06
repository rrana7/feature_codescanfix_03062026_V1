#!/bin/bash

# Start Ollama service in the background
echo "Starting Ollama service..."
ollama serve &

# Wait for Ollama to be ready
echo "Waiting for Ollama to be ready..."
sleep 5

# Pull models if not already present (lazy loading)
if [ -n "$OLLAMA_MODELS" ]; then
    echo "Checking required models: $OLLAMA_MODELS"
    IFS=',' read -ra MODELS <<< "$OLLAMA_MODELS"
    for model in "${MODELS[@]}"; do
        model=$(echo "$model" | xargs)  # trim whitespace
        if ! ollama list | grep -q "$model"; then
            echo "Pulling model: $model (this may take a few minutes on first startup)..."
            ollama pull "$model"
        else
            echo "Model already present: $model"
        fi
    done
fi

# Verify models are available
echo "Available models:"
ollama list

# Keep container running and monitor Ollama process
echo "Ollama service is ready and running on port 11434"

# Wait for Ollama process
wait
