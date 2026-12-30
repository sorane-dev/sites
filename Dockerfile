FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS build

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

FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202

LABEL org.opencontainers.image.source="https://github.com/sorane-dev/sites"

WORKDIR /opt/sorane
COPY --from=build /opt/sorane/package.json /opt/sorane/package.json
COPY --from=build /opt/sorane/node_modules /opt/sorane/node_modules
COPY --from=build /opt/sorane/packages /opt/sorane/packages
RUN mkdir -p /workspace && chown node:node /workspace

WORKDIR /workspace
USER node
ENTRYPOINT ["node", "/opt/sorane/packages/cli/bin/sorane.mjs"]
