import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { runPostDeploySmoke, validateStrictCspHeader } from "../scripts/post-deploy-smoke.mjs";

const STRICT_CSP =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'self'";

test("validateStrictCspHeader enforces Strict-CSP invariants", () => {
  assert.equal(validateStrictCspHeader(STRICT_CSP).ok, true);
  assert.equal(validateStrictCspHeader(null).ok, false);
  assert.equal(
    validateStrictCspHeader("default-src 'self'; script-src 'self' 'unsafe-inline'").ok,
    false,
  );
  assert.equal(
    validateStrictCspHeader("default-src 'self'; script-src 'self' 'unsafe-eval'").ok,
    false,
  );
});

test("runPostDeploySmoke passes against a synthetic local HTTP server with retries", async () => {
  let firstRequest = true;
  const server = http.createServer((req, res) => {
    if (req.url === "/security.html" && firstRequest) {
      firstRequest = false;
      res.writeHead(503, { "Content-Type": "text/plain" });
      res.end("propagating");
      return;
    }
    if (req.url === "/schemas/index.json") {
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      });
      res.end(JSON.stringify({ schemas: Array.from({ length: 12 }, (_, i) => ({ id: i })) }));
      return;
    }
    if (req.url === "/.well-known/sorane-portal.json") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ seq: 3 }));
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": STRICT_CSP,
    });
    res.end("<!doctype html><html><body>ok</body></html>");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    const report = await runPostDeploySmoke({
      hosts: [`127.0.0.1:${port}`],
      protocol: "http",
      htmlRoutes: ["/", "/security.html"],
      jsonChecks: [
        {
          path: "/schemas/index.json",
          requireCors: true,
          validate: (d) => Array.isArray(d?.schemas) && d.schemas.length >= 10,
        },
        {
          path: "/.well-known/sorane-portal.json",
          validate: (d) => typeof d?.seq === "number" && d.seq >= 1,
        },
      ],
      maxAttempts: 3,
      retryDelayMs: 10,
    });
    assert.equal(report.ok, true);
    assert.equal(report.passed, 4);
    assert.equal(report.failed, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("runPostDeploySmoke fails on unsafe CSP or missing CORS header", async () => {
  const report = await runPostDeploySmoke({
    hosts: ["sorane.dev"],
    htmlRoutes: ["/security.html"],
    jsonChecks: [{ path: "/schemas/index.json", requireCors: true }],
    maxAttempts: 1,
    retryDelayMs: 0,
    fetchImpl: async (url) => {
      if (url.endsWith("/security.html")) {
        return new Response("<!doctype html><html></html>", {
          status: 200,
          headers: {
            "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline'",
          },
        });
      }
      return new Response(JSON.stringify({ schemas: [] }), { status: 200 });
    },
  });
  assert.equal(report.ok, false);
  assert.equal(report.failed, 2);
  assert.match(report.failures[0].reason, /unsafe-inline/);
  assert.match(report.failures[1].reason, /Access-Control-Allow-Origin/);
});
