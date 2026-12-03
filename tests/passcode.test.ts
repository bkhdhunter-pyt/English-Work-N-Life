import { describe, expect, it } from "vitest";
import { accessDecision, isLocalRequest, passcodeToken } from "@/lib/passcode";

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

describe("isLocalRequest", () => {
  it("is true only when every host header names this computer", () => {
    expect(isLocalRequest("localhost:3210", null)).toBe(true);
    expect(isLocalRequest("127.0.0.1:3210", null)).toBe(true);
    expect(isLocalRequest("[::1]:3210", "localhost:3210")).toBe(true);
    expect(isLocalRequest("127.0.0.1:3210", "laptop.tail1234.ts.net")).toBe(false);
    expect(isLocalRequest("laptop.tail1234.ts.net", null)).toBe(false);
    expect(isLocalRequest("192.168.1.2:3210", null)).toBe(false);
    expect(isLocalRequest(null, null)).toBe(false);
  });
});

describe("accessDecision from another device", () => {
  it("blocks remote use when no passcode is set: APIs denied, pages sent to the setup notice", async () => {
    expect(await accessDecision({ passcode: undefined, cookie: undefined, path: "/api/tutor/reply", local: false })).toBe("deny");
    expect(await accessDecision({ passcode: undefined, cookie: undefined, path: "/tutor", local: false })).toBe("setup");
    expect(await accessDecision({ passcode: undefined, cookie: undefined, path: "/unlock", local: false })).toBe("allow");
  });
  it("this computer needs no passcode when none is set", async () => {
    expect(await accessDecision({ passcode: undefined, cookie: undefined, path: "/tutor", local: true })).toBe("allow");
  });
  it("with a passcode, remote devices follow the normal rules", async () => {
    expect(await accessDecision({ passcode: "x", cookie: undefined, path: "/tutor", local: false })).toBe("redirect");
    expect(await accessDecision({ passcode: "x", cookie: await passcodeToken("x"), path: "/api/tutor/reply", local: false })).toBe("allow");
  });
});
