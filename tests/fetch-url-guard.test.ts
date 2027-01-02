import assert from "node:assert/strict";
import { describe, expect, test } from "./_expect.ts";
import {
  assertFetchUrlAllowed,
  guardedFetch,
  readGuardedResponse,
} from "../packages/core/src/security/fetch-url-guard.ts";

describe("assertFetchUrlAllowed", () => {
  test("rejects invalid URLs, credentials, disallowed schemes, and private/loopback hosts", async () => {
    await assert.rejects(() => assertFetchUrlAllowed("not-a-url"), /invalid fetch URL/);
    await assert.rejects(
      () => assertFetchUrlAllowed("https://user:pass@example.com/"),
      /credentials are not allowed/,
    );
    await assert.rejects(
      () => assertFetchUrlAllowed("http://example.com/"),
      /unsupported fetch scheme/,
    );
    await assert.rejects(
      () => assertFetchUrlAllowed("file:///etc/passwd"),
      /unsupported fetch scheme/,
    );
    await assert.rejects(
      () => assertFetchUrlAllowed("https://localhost/test"),
      /blocked fetch host/,
    );
    await assert.rejects(
      () => assertFetchUrlAllowed("https://127.0.0.1/test"),
      /blocked fetch address/,
    );
    await assert.rejects(
      () => assertFetchUrlAllowed("https://[::1]/test"),
      /blocked fetch address/,
    );
    await assert.rejects(
      () => assertFetchUrlAllowed("https://169.254.169.254/latest"),
      /blocked fetch address/,
    );
  });
});

describe("guardedFetch", () => {
  test("follows redirects, strips sensitive headers cross-origin, converts POST to GET on 302/303, and enforces downgrade/hop/size guards", async () => {
    const calls: Array<{ url: string; method?: string; headers: Headers; body?: BodyInit | null }> =
      [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      calls.push({
        url,
        method: init?.method,
        headers: new Headers(init?.headers),
        body: init?.body,
      });
      if (url === "https://93.184.216.34/start") {
        return new Response(null, {
          status: 302,
          headers: { location: "https://1.1.1.1/next" },
        });
      }
      return new Response("ok-body", {
        status: 200,
        headers: { "content-length": "7" },
      });
    };

    const res = await guardedFetch(
      "https://93.184.216.34/start",
      {
        method: "POST",
        body: "payload",
        headers: {
          authorization: "Bearer secret",
          cookie: "sid=1",
          "content-type": "text/plain",
          "x-keep": "yes",
        },
      },
      { fetchFn: mockFetch },
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("ok-body");
    expect(calls.length).toBe(2);
    expect(calls[1]?.method).toBe("GET");
    expect(calls[1]?.body).toBe(undefined);
    expect(calls[1]?.headers.get("authorization")).toBe(null);
    expect(calls[1]?.headers.get("cookie")).toBe(null);
    expect(calls[1]?.headers.get("content-type")).toBe(null);
    expect(calls[1]?.headers.get("x-keep")).toBe("yes");

    const downgradeFetch: typeof fetch = async () =>
      new Response(null, { status: 301, headers: { location: "http://1.1.1.1/plain" } });
    await assert.rejects(
      () => guardedFetch("https://1.1.1.1/secure", {}, { fetchFn: downgradeFetch }),
      /forbid HTTPS-to-HTTP downgrade/,
    );

    const loopFetch: typeof fetch = async () =>
      new Response(null, { status: 307, headers: { location: "https://1.1.1.1/loop" } });
    await assert.rejects(
      () => guardedFetch("https://1.1.1.1/loop", {}, { fetchFn: loopFetch, maxRedirects: 1 }),
      /too many redirects/,
    );

    const bigFetch: typeof fetch = async () =>
      new Response("tiny", { status: 200, headers: { "content-length": "99999" } });
    await assert.rejects(
      () => guardedFetch("https://1.1.1.1/big", {}, { fetchFn: bigFetch, maxBytes: 100 }),
      /response too large/,
    );
  });
});

describe("readGuardedResponse", () => {
  test("reads streamed responses within limit and rejects responses exceeding maxBytes", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("hello "));
        controller.enqueue(new TextEncoder().encode("world"));
        controller.close();
      },
    });
    const okBuf = await readGuardedResponse(new Response(stream), 32);
    expect(okBuf.toString("utf8")).toBe("hello world");

    const bigStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(10));
        controller.enqueue(new Uint8Array(10));
        controller.close();
      },
    });
    await assert.rejects(
      () => readGuardedResponse(new Response(bigStream), 15),
      /response body exceeds size limit/,
    );

    // Non-stream fallback (body === null)
    const emptyRes = new Response(null);
    expect((await readGuardedResponse(emptyRes, 10)).byteLength).toBe(0);
  });
});
