import { describe, expect, it } from "vitest";
import { connectionFrom } from "./probe";

describe("connectionFrom", () => {
  it("flags an extension older than the app", () => {
    expect(connectionFrom("2.0.3", "2.0.0")).toEqual({
      app: "2.0.3",
      extension: "2.0.0",
      outdated: true,
      appOutdated: false,
    });
  });

  it("flags an app older than the extension", () => {
    expect(connectionFrom("2.0.0", "2.0.3")).toEqual({
      app: "2.0.0",
      extension: "2.0.3",
      outdated: false,
      appOutdated: true,
    });
  });

  it("stays quiet when both builds match", () => {
    expect(connectionFrom("2.0.3", "2.0.3")).toMatchObject({
      outdated: false,
      appOutdated: false,
    });
  });
});
