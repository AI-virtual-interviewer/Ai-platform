FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx tsc

FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY --from=builder /app/dist ./dist
# tsc only emits .js — the migration .sql files have to be copied explicitly,
# next to the compiled migrate.js that resolves them relative to itself.
COPY --from=builder /app/src/db/migrations ./dist/db/migrations
EXPOSE 4000
CMD ["node", "dist/server.js"]
