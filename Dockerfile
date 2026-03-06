# Use node:20-slim (Debian-based) to support pre-built native binaries (e.g. canvas)
FROM node:20-slim

# Install ODBC drivers and dependencies for Azure Fabric/Synapse
RUN apt-get update && apt-get install -y \
    curl \
    gnupg \
    unixodbc \
    unixodbc-dev \
    ca-certificates \
    && curl https://packages.microsoft.com/keys/microsoft.asc | gpg --dearmor -o /usr/share/keyrings/microsoft-prod.gpg \
    && curl https://packages.microsoft.com/config/debian/12/prod.list > /etc/apt/sources.list.d/mssql-release.list \
    && apt-get update \
    && ACCEPT_EULA=Y apt-get install -y msodbcsql18 mssql-tools18 \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Set the working directory to /app
WORKDIR /app

# Copy the package.json and package-lock.json files to the working directory
COPY package*.json ./

# Install the dependencies
RUN npm install --production
  
# Copy only the build folder to the working directory  
COPY build/ .
  
# Expose port 443  
EXPOSE 443
  
# Start the application  
CMD ["node", "server.js"]
