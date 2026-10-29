import { createServer, type Server } from "node:net";
import { describe, expect, it } from "vitest";
import { startSafariNativeServer } from "./safari-server";

function fakeServer(): Server {
  return createServer();
}

const noSleep = async () => {};

describe("startSafariNativeServer", () => {
  it("returns the server on the first successful bind", async () => {
    const server = fakeServer();
    let calls = 0;
    await expect(
      startSafariNativeServer({
        start: async () => {
          calls += 1;
          return server;
        },
        sleep: noSleep,
      }),
    ).resolves.toBe(server);
    expect(calls).toBe(1);
  });

  it("retries while the app group container does not exist yet", async () => {
    const server = fakeServer();
    let calls = 0;
    const result = await startSafariNativeServer({
      attempts: 3,
      sleep: noSleep,
      start: async () => {
        calls += 1;
        if (calls < 3) throw new Error("EPERM: operation not permitted");
        return server;
      },
    });
    expect(result).toBe(server);
    expect(calls).toBe(3);
  });

  it("gives up quietly instead of failing startup", async () => {
    let calls = 0;
    const result = await startSafariNativeServer({
      attempts: 2,
      sleep: noSleep,
      start: async () => {
        calls += 1;
        throw new Error("EPERM: operation not permitted");
      },
    });
    expect(result).toBeNull();
    expect(calls).toBe(2);
  });
});
