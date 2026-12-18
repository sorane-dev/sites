import { createPagesMiddleware } from "@sorane/core/pages-adapter";

export const onRequest = createPagesMiddleware({
  contentNegotiation: true,
  mcp: true,
});
