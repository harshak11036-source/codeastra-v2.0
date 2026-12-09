# ---------- Build stage ----------
FROM node:18-alpine AS builder

WORKDIR /app

# Install ALL deps (vite + typescript are devDependencies and needed to build)
COPY package*.json ./
RUN npm ci

COPY . .
# Allow the API URL to be baked in at build time (optional; nginx proxies /api by default)
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN npm run build

# ---------- Production stage ----------
FROM nginx:1.27-alpine AS runner

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
