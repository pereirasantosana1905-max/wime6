FROM node:20-alpine
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY backend/ ./
COPY frontend/ /app/frontend/
ENV PORT=3000
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "servidor-principal.js"]
