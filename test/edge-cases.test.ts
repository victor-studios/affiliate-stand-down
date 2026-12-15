import { describe, expect, it } from "vitest";
import { detectAffiliateReferral, normalizeHost, parseDomainList, StoreIndex } from "../src/index.js";

describe("the generic entry also switches off the utm_medium check", () => {
  const url = "https://shop.example/?utm_medium=affiliate";
  it("excludeNetworks: ['generic'] stops utm_medium signals, as the README says", () => {
    expect(detectAffiliateReferral(url, null, { excludeNetworks: ["generic"] })).toEqual([]);
  });
  it("types without 'generic' stop utm_medium signals", () => {
    expect(detectAffiliateReferral(url, null, { types: ["network"] })).toEqual([]);
  });
  it("types with 'generic' keep them", () => {
    expect(detectAffiliateReferral(url, null, { types: ["generic"] })).toHaveLength(1);
  });
  it("an explicit utmMediumPattern is still honoured when the generic entry is excluded", () => {
    expect(
      detectAffiliateReferral(url, null, { excludeNetworks: ["generic"], utmMediumPattern: /affiliate/ }),
    ).toHaveLength(1);
  });
});

describe("normalizeHost keeps a host that only looks like it starts with www", () => {
  it("does not reduce www.com to com", () => {
    expect(normalizeHost("https://www.com/")).toBe("www.com");
  });
});

describe("parseDomainList rejects what is not a domain name", () => {
  it("rejects IP addresses and labels that start or end with a hyphen", () => {
    expect(parseDomainList("1.2.3.4 a.-b.com c-.example.com ok.example")).toEqual({
      domains: ["ok.example"],
      invalid: ["1.2.3.4", "a.-b.com", "c-.example.com"],
    });
  });
});

describe("StoreIndex when a domain is registered again", () => {
  it("a domain that moves to another store no longer counts for the first store's brand", () => {
    const index = new StoreIndex([{ key: "old", domains: ["acme.com"] }]);
    index.add("acme.com", "new");
    expect(index.match("https://acme.com/")).toBe("new");
    expect(index.matchAll("https://acme.de/")).toEqual(["new"]);
    expect(index.match("https://acme.de/")).toBe("new");
  });
});
