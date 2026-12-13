FROM node:22-alpine
WORKDIR /app

COPY package*.json ./
COPY backend/package*.json ./backend/
RUN npm ci

COPY backend ./backend
WORKDIR /app/backend
ENV NODE_ENV=production
CMD ["npx", "tsx", "src/server.ts"]