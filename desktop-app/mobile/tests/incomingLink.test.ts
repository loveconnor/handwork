import { expect, it } from "vitest";
import { redirectSystemPath } from "@/app/+native-intent";
import { isPairingLink, pairingURL, takePairingLink } from "@/features/connection/incomingLink";

it("recognises a pairing link however the system spells it", () => {
  for (const path of ["handwork://pair?i=abc", "handwork:///pair?i=abc", "/pair?i=abc", "pair?i=abc"]) {
    expect(isPairingLink(path)).toBe(true);
    expect(pairingURL(path)).toBe("handwork://pair?i=abc");
  }
  expect(isPairingLink("/settings")).toBe(false);
  expect(isPairingLink("handwork://project?id=1")).toBe(false);
});

it("sends a scanned pairing link home and keeps it for the connection, once", () => {
  expect(redirectSystemPath({ path: "handwork://pair?i=abc", initial: true })).toBe("/");
  expect(takePairingLink()).toBe("handwork://pair?i=abc");
  expect(takePairingLink()).toBeNull();
  expect(redirectSystemPath({ path: "/settings", initial: false })).toBe("/settings");
  expect(takePairingLink()).toBeNull();
});
