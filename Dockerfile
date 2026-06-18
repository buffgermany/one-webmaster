# ========================================================
# STAGE 1: Build the React client dashboard
# ========================================================
FROM node:20-alpine AS client-builder
WORKDIR /app/client

# Copy package configurations and install dependencies
COPY client/package*.json ./
RUN npm ci

# Copy client source files
COPY client/ ./

# Compile client code (outputs to /app/client/dist)
RUN npm run build

# ========================================================
# STAGE 2: Build & assemble the Express backend runtime
# ========================================================
FROM node:20-alpine AS runner
WORKDIR /app

# Install basic toolchains if any native module compilations are ever triggered
RUN apk add --no-cache git bash

# Set production environment variables
ENV NODE_ENV=production
ENV PORT=3000

# Prepare server directory
WORKDIR /app/server

# Copy server package configuration and install dependencies
COPY server/package*.json ./
RUN npm ci --only=production

# Copy server source code and template files
COPY server/ ./

# Copy built React client files from Stage 1 into the backend's static directory
COPY --from=client-builder /app/client/dist ./public

# Prepare persistent data volume directory structure
WORKDIR /app
RUN mkdir -p /app/data/sites && chmod -R 777 /app/data

# Define a persistent volume for uploaded websites, builds, and site metadata
VOLUME ["/app/data"]

# Expose server entry port
EXPOSE 3000

# Start up command
WORKDIR /app/server
CMD ["npm", "start"]
