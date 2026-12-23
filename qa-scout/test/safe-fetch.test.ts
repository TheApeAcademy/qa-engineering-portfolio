import { describe, expect, it } from "vitest";
import { BlockedAddressError, InvalidTargetError, checkTarget, isBlockedIp } from "../src/safe-fetch.js";

describe("isBlockedIp", () => {
  it.each([
    "127.0.0.1", "127.255.255.254", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254",
    "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "::1", "::", "fe80::1", "fc00::1", "fd12:3456::1",
    "::ffff:127.0.0.1", "::ffff:169.254.169.254", "::ffff:7f00:1", "::ffff:a9fe:a9fe", "[::1]", "64:ff9b::a9fe:a9fe", "not-an-ip",
  ])("blocks %s", (ip) => expect(isBlockedIp(ip)).toBe(true));

  it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "172.15.255.255", "76.76.21.21", "2606:4700:4700::1111", "::ffff:8.8.8.8"])(
    "allows public %s", (ip) => expect(isBlockedIp(ip)).toBe(false));
});

describe("checkTarget", () => {
  it("accepts normal web addresses", () => {
    expect(checkTarget("https://example.com/a?b=1").href).toBe("https://example.com/a?b=1");
  });
  it.each(["ftp://example.com", "file:///etc/passwd", "gopher://x", "not a url", "https://user:pw@example.com"])(
    "rejects %s", (u) => expect(() => checkTarget(u)).toThrow(InvalidTargetError));
  it.each(["http://127.0.0.1", "http://169.254.169.254/latest/meta-data", "http://[::1]/", "http://localhost/", "http://db.internal/", "http://0x7f000001/", "http://2130706433/"])(
    "refuses private target %s", (u) => expect(() => checkTarget(u)).toThrow(BlockedAddressError));
});
