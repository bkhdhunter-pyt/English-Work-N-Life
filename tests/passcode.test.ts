import { describe, expect, it } from "vitest";
import { accessDecision, passcodeToken } from "@/lib/passcode";

describe("passcodeToken", () => {
  it("is stable for the same code and differs between codes", async () => {
    expect(await passcodeToken("abc123")).toBe(await passcodeToken("abc123"));
    expect(await passcodeToken("abc123")).not.toBe(await passcodeToken("abc124"));
    expect(await passcodeToken("abc123")).not.toContain("abc123");
  });
});

describe("accessDecision", () => {
  it("allows everything when no passcode is configured", async () => {
    expect(await accessDecision({ passcode: "", cookie: undefined, path: "/api/chat" })).toBe("allow");
  });
  it("always allows the unlock page and unlock API", async () => {
    expect(await accessDecision({ passcode: "x", cookie: undefined, path: "/unlock" })).toBe("allow");
    expect(await accessDecision({ passcode: "x", cookie: undefined, path: "/api/unlock" })).toBe("allow");
  });
  it("allows a request carrying the right token", async () => {
    expect(await accessDecision({ passcode: "x", cookie: await passcodeToken("x"), path: "/library" })).toBe("allow");
  });
  it("blocks APIs and redirects pages without a valid token", async () => {
    expect(await accessDecision({ passcode: "x", cookie: "wrong", path: "/api/chat" })).toBe("deny");
    expect(await accessDecision({ passcode: "x", cookie: undefined, path: "/library" })).toBe("redirect");
    expect(await accessDecision({ passcode: "x", cookie: await passcodeToken("y"), path: "/" })).toBe("redirect");
  });
});
