# Iso Studio in one image: the gateway + studio shell, the Diagram engine (Node) and the API engine (Python).
# docker compose up --build  →  http://localhost:8080   (PostgreSQL and Redis come from docker-compose.yml)
#
# Images come from Docker Hub; if it is blocked, set IMAGE_REGISTRY in .env to a mirror of its official
# images (public.ecr.aws/docker/library/ or mirror.gcr.io/library/), as in apps/diagram.
ARG IMAGE_REGISTRY=

# ---- build every web part and the Diagram engine
FROM ${IMAGE_REGISTRY}node:22-bookworm-slim AS build
WORKDIR /src
COPY shell/package*.json shell/
COPY apps/diagram/package*.json apps/diagram/
COPY apps/diagram/server/package*.json apps/diagram/server/
COPY apps/api/frontend/package*.json apps/api/frontend/
# Behind a company proxy that re-signs HTTPS: put its CA certificate (PEM) at docker/extra-ca.pem
# (read only while installing, from the build folder; it is not kept in the image, and git ignores it)
RUN --mount=type=bind,source=docker,target=/tmp/docker \
    if [ -s /tmp/docker/extra-ca.pem ]; then export NODE_EXTRA_CA_CERTS=/tmp/docker/extra-ca.pem npm_config_cafile=/tmp/docker/extra-ca.pem; fi \
 && npm ci --prefix shell --no-audit --no-fund \
 && npm ci --prefix apps/diagram --no-audit --no-fund --ignore-scripts \
 && npm ci --prefix apps/diagram/server --no-audit --no-fund \
 && npm ci --prefix apps/api/frontend --no-audit --no-fund
COPY . .
RUN node scripts/build.mjs && npm prune --prefix apps/diagram/server --omit=dev

# ---- runtime: Node 22 + Python 3 (standard library; psycopg 3 from Debian for PostgreSQL — no pip needed)
FROM ${IMAGE_REGISTRY}node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-psycopg tzdata wget \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PYTHON=python3 STUDIO_DATA_DIR=/data PORT=8080 TZ=Asia/Ho_Chi_Minh
WORKDIR /studio
COPY --from=build /src/package.json ./package.json
COPY --from=build /src/scripts ./scripts
COPY --from=build /src/gateway ./gateway
COPY --from=build /src/design ./design
COPY --from=build /src/shell/dist ./shell/dist
COPY --from=build /src/apps/diagram/dist-studio ./apps/diagram/dist-studio
COPY --from=build /src/apps/diagram/server/dist ./apps/diagram/server/dist
COPY --from=build /src/apps/diagram/server/node_modules ./apps/diagram/server/node_modules
COPY --from=build /src/apps/diagram/server/package.json ./apps/diagram/server/package.json
COPY --from=build /src/apps/diagram/server/migrations ./apps/diagram/server/migrations
COPY --from=build /src/apps/api ./apps/api
RUN rm -rf apps/api/frontend/node_modules && mkdir -p /data && chown -R node:node /data /studio
USER node
EXPOSE 8080
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=4s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "scripts/studio.mjs"]
