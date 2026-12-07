FROM node:22-alpine AS builder
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG VITE_CLOUDBASE_HTTP_URL=https://cookbook-d6gsehp09c929ba9c.service.tcloudbase.com/kitchen-sync
ENV VITE_CLOUDBASE_HTTP_URL=$VITE_CLOUDBASE_HTTP_URL
RUN pnpm build

FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
