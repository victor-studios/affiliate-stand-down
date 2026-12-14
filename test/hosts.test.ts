import { describe, expect, it } from "vitest";
import { hostMatches, normalizeHost, parseDomainList, registrableBrand, StoreIndex } from "../src/index.js";

describe("normalizeHost", () => {
  it("strips www and lowercases", () => {
    expect(normalizeHost("https://WWW.Acme.example/cart")).toBe("acme.example");
  });
  it("accepts bare domains", () => {
    expect(normalizeHost("acme.co.uk")).toBe("acme.co.uk");
  });
  it("drops ports, paths, credentials and a trailing dot", () => {
    expect(normalizeHost("https://user:pw@shop.acme.example.:8443/a?b=1#c")).toBe("shop.acme.example");
  });
  it("only strips a leading www label", () => {
    expect(normalizeHost("wwwacme.example")).toBe("wwwacme.example");
    expect(normalizeHost("shop.www.acme.example")).toBe("shop.www.acme.example");
  });
  it("converts internationalised names to punycode", () => {
    expect(normalizeHost("https://bücher.example/")).toBe("xn--bcher-kva.example");
  });
  it("returns null for garbage", () => {
    expect(normalizeHost("http://")).toBeNull();
    expect(normalizeHost("")).toBeNull();
    expect(normalizeHost("not a host")).toBeNull();
  });
});

describe("registrableBrand", () => {
  it.each([
    ["acme.com", "acme"],
    ["www.acme.co.uk", "acme"],
    ["shop.acme.com.au", "acme"],
    ["acme.ae", "acme"],
    ["a.b.c.acme.de", "acme"],
  ])("%s → %s", (host, brand) => {
    expect(registrableBrand(host)).toBe(brand);
  });
  it("returns null for a bare suffix or single label", () => {
    expect(registrableBrand("com")).toBeNull();
    expect(registrableBrand("co.uk")).toBeNull();
    expect(registrableBrand("")).toBeNull();
  });
});

describe("hostMatches", () => {
  it("matches the domain and its subdomains only", () => {
    expect(hostMatches("awin1.com", "awin1.com")).toBe(true);
    expect(hostMatches("www.awin1.com", "awin1.com")).toBe(true);
    expect(hostMatches("notawin1.com", "awin1.com")).toBe(false);
    expect(hostMatches("awin1.com.evil.example", "awin1.com")).toBe(false);
  });
});

describe("parseDomainList", () => {
  it("accepts domains and URLs, one per line or comma separated, without duplicates", () => {
    expect(parseDomainList("acme.com, https://www.acme.co.uk/gb/\nacme.com  acme.com.au")).toEqual({
      domains: ["acme.com", "acme.co.uk", "acme.com.au"],
      invalid: [],
    });
  });
  it("reports entries that aren't domains", () => {
    expect(parseDomainList("acme, acme.com").invalid).toEqual(["acme"]);
    expect(parseDomainList("-bad.example, under_score.example").invalid).toEqual([
      "-bad.example",
      "under_score.example",
    ]);
  });
  it("returns nothing for empty input", () => {
    expect(parseDomainList("  \n ")).toEqual({ domains: [], invalid: [] });
  });
});

describe("StoreIndex", () => {
  const index = new StoreIndex([
    { key: "acme", domains: ["acme.com", "acme.co.uk"] },
    { key: "acme-japan", domains: ["acme.jp"] },
    { key: "globex", domains: ["globex.com"] },
  ]);

  it("matches regional domains to the same store", () => {
    expect(index.match("https://www.acme.co.uk/checkout")).toBe("acme");
    expect(index.match("https://acme.com/")).toBe("acme");
  });
  it("matches subdomains", () => {
    expect(index.match("https://secure.checkout.globex.com/pay")).toBe("globex");
  });
  it("does not match lookalike domains", () => {
    expect(index.match("https://notacme.com")).toBeNull();
    expect(index.match("https://acme.com.evil.io")).toBeNull();
  });
  it("never matches a bare TLD", () => {
    const tldIndex = new StoreIndex([{ key: "bad", domains: ["com"] }]);
    expect(tldIndex.match("https://anything.com")).toBeNull();
  });
  it("matches www and subdomains of a registered domain, and other regions of a lone brand", () => {
    const live = new StoreIndex([
      { key: "initech", domains: ["initech.ae"] },
      { key: "hooli", domains: ["us.hooli.com"] },
      { key: "flowers", domains: ["1800example.com"] },
    ]);
    expect(live.match("https://www.initech.ae/")).toBe("initech");
    expect(live.match("https://www.initech.ae/gp/cart")).toBe("initech");
    expect(live.match("https://smile.initech.ae/deals")).toBe("initech");
    expect(live.match("https://initech.com/")).toBe("initech");
    expect(live.match("https://www.initech.co.uk/cart")).toBe("initech");
    expect(live.match("https://smile.initech.de/")).toBe("initech");
    expect(live.match("https://us.hooli.com/")).toBe("hooli");
    expect(live.match("https://www.us.hooli.com/order")).toBe("hooli");
    expect(live.match("https://hooli.com/")).toBe("hooli");
    expect(live.match("https://www.1800example.com/checkout")).toBe("flowers");
  });
  it("keeps two stores apart on their own domains and lists both on an unregistered region", () => {
    expect(index.match("https://acme.jp/")).toBe("acme-japan");
    expect(index.match("https://www.acme.com/")).toBe("acme");
    expect(index.match("https://acme.de/")).toBeNull();
    expect(index.matchAll("https://acme.de/").sort()).toEqual(["acme", "acme-japan"]);
  });
  it("supports add() after construction and ignores unparseable domains", () => {
    const i = new StoreIndex();
    i.add("http://", "nope");
    i.add("Shop.Example", "shop");
    expect(i.match("https://www.shop.example/x")).toBe("shop");
    expect(i.matchAll("garbage url")).toEqual([]);
  });
});
