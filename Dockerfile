# syntax=docker/dockerfile:1
# Base image: node:26-bookworm-slim pinned by digest (CLI image running @sorane/cli with native addons;
# immutable runtime files under /opt/sorane are owned read-only by root:root, only /workspace is writable by node).
FROM node:26-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214 AS build

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/sorane
COPY package.json package-lock.json tsconfig.json ./
COPY packages ./packages
COPY scripts/build-packages.ts ./scripts/build-packages.ts
RUN npm ci \
    && npm run build:packages \
    && npm prune --omit=dev

FROM node:26-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214

LABEL org.opencontainers.image.source="https://github.com/sorane-dev/sites"

WORKDIR /opt/sorane
COPY --chown=root:root --from=build /opt/sorane/package.json /opt/sorane/package.json
COPY --chown=root:root --from=build /opt/sorane/node_modules /opt/sorane/node_modules
COPY --chown=root:root --from=build /opt/sorane/packages /opt/sorane/packages
RUN chmod -R a+rX,go-w,u-w /opt/sorane && mkdir -p /workspace && chown node:node /workspace

WORKDIR /workspace
USER node
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD ["node", "/opt/sorane/packages/cli/bin/sorane.mjs", "--version"]
ENTRYPOINT ["node", "/opt/sorane/packages/cli/bin/sorane.mjs"]
