import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

describe("health endpoints", () => {
  let app: ReturnType<typeof buildApp> | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it("reports process liveness", async () => {
    app = buildApp();
    const response = await app.inject({ method: "GET", url: "/health/live" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "alive" });
  });

  it("does not claim readiness when dependencies are not verified", async () => {
    app = buildApp(async () => false);
    const response = await app.inject({ method: "GET", url: "/health/ready" });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: "not_ready" });
  });

  it("reports readiness when the dependency check succeeds", async () => {
    app = buildApp(async () => true);
    const response = await app.inject({ method: "GET", url: "/health/ready" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ready" });
  });
});
