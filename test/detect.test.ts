import { describe, expect, it } from "vitest";
import { createDetector, DEFAULT_NETWORKS, detectAffiliateReferral } from "../src/index.js";

describe("detectAffiliateReferral", () => {
  it("finds network click IDs in the landing URL", () => {
    const s = detectAffiliateReferral("https://shop.example/?irclickid=abc123");
    expect(s).toEqual([{ kind: "param", network: "impact", name: "irclickid", value: "abc123" }]);
  });
  it("is case-insensitive on parameter names", () => {
    const s = detectAffiliateReferral("https://shop.example/?ranMID=1&ranEAID=2");
    expect(s.map((x) => x.network)).toEqual(["rakuten", "rakuten"]);
  });
  it("finds affiliate redirect referrers, including subdomains", () => {
    const s = detectAffiliateReferral("https://shop.example/", "https://click.linksynergy.com/deeplink?id=1");
    expect(s).toEqual([{ kind: "referrer", network: "rakuten", host: "click.linksynergy.com" }]);
  });
  it("does not match lookalike referrer hosts", () => {
    expect(detectAffiliateReferral("https://shop.example/", "https://notawin1.com/")).toEqual([]);
    expect(detectAffiliateReferral("https://shop.example/", "https://awin1.com.evil.example/")).toEqual([]);
  });
  it("flags utm_medium=affiliate", () => {
    const s = detectAffiliateReferral("https://shop.example/?utm_medium=Affiliate");
    expect(s).toEqual([{ kind: "param", network: "generic", name: "utm_medium", value: "Affiliate" }]);
  });
  it("ignores normal traffic", () => {
    expect(
      detectAffiliateReferral("https://shop.example/?utm_source=google&gclid=x", "https://www.google.com/"),
    ).toEqual([]);
    expect(detectAffiliateReferral("https://shop.example/?utm_medium=email")).toEqual([]);
  });
  it("ignores empty click IDs", () => {
    expect(detectAffiliateReferral("https://shop.example/?cjevent=")).toEqual([]);
  });
  it("returns param signals and a referrer signal together", () => {
    const s = detectAffiliateReferral("https://shop.example/?awc=1_2_3", "https://www.awin1.com/cread.php");
    expect(s.map((x) => x.kind)).toEqual(["param", "referrer"]);
  });
  it("survives unparseable input", () => {
    expect(detectAffiliateReferral("not a url")).toEqual([]);
    expect(detectAffiliateReferral("", "")).toEqual([]);
    expect(detectAffiliateReferral("https://shop.example/", "::::")).toEqual([]);
    expect(detectAffiliateReferral("https://shop.example/", null)).toEqual([]);
  });
  it("does not read click IDs from the fragment", () => {
    expect(detectAffiliateReferral("https://shop.example/#irclickid=abc")).toEqual([]);
  });
  it("detects every bundled parameter and host", () => {
    for (const n of DEFAULT_NETWORKS) {
      for (const p of n.params) {
        expect(detectAffiliateReferral(`https://shop.example/?${p}=x1`), p).toEqual([
          { kind: "param", network: n.id, name: p, value: "x1" },
        ]);
      }
      for (const h of n.hosts) {
        expect(detectAffiliateReferral("https://shop.example/", `https://go.${h}/r`), h).toEqual([
          { kind: "referrer", network: n.id, host: `go.${h}` },
        ]);
      }
    }
  });
});

describe("createDetector options", () => {
  it("adds networks with extraNetworks", () => {
    const d = createDetector({
      extraNetworks: [
        {
          id: "examplenet",
          name: "Example Net",
          type: "network",
          params: ["ExClick"],
          hosts: ["track.examplenet.test"],
        },
      ],
    });
    expect(d.detect("https://shop.example/?exclick=1")[0]?.network).toBe("examplenet");
    expect(d.detect("https://shop.example/", "https://a.track.examplenet.test/x")[0]?.network).toBe(
      "examplenet",
    );
    // bundled data still applies
    expect(d.detect("https://shop.example/?awc=1")).toHaveLength(1);
  });
  it("replaces the data with networks", () => {
    const d = createDetector({
      networks: [{ id: "only", name: "Only", type: "network", params: ["only_id"], hosts: [] }],
    });
    expect(d.detect("https://shop.example/?awc=1")).toEqual([]);
    expect(d.detect("https://shop.example/?only_id=1")).toHaveLength(1);
  });
  it("filters by type", () => {
    const d = createDetector({ types: ["network"] });
    expect(d.detect("https://shop.example/", "https://www.topcashback.com/")).toEqual([]);
    expect(d.detect("https://shop.example/?clickid=1")).toEqual([]);
    expect(d.detect("https://shop.example/?cjevent=1")).toHaveLength(1);
  });
  it("excludes networks, params and hosts", () => {
    const d = createDetector({
      excludeNetworks: ["generic"],
      excludeParams: ["SV1"],
      excludeHosts: ["https://www.rakuten.com/"],
    });
    expect(d.detect("https://shop.example/?clickid=1&sv1=2")).toEqual([]);
    expect(d.detect("https://shop.example/", "https://www.rakuten.com/shop")).toEqual([]);
    expect(d.detect("https://shop.example/?sscid=1")).toHaveLength(1);
  });
  it("lets the utm_medium check be changed or turned off", () => {
    expect(
      createDetector({ utmMediumPattern: false }).detect("https://shop.example/?utm_medium=affiliate"),
    ).toEqual([]);
    const strict = createDetector({ utmMediumPattern: /^affiliate$/i });
    expect(strict.detect("https://shop.example/?utm_medium=partner")).toEqual([]);
    expect(strict.detect("https://shop.example/?utm_medium=affiliate")).toHaveLength(1);
    expect(
      createDetector({ excludeParams: ["utm_medium"] }).detect("https://shop.example/?utm_medium=affiliate"),
    ).toEqual([]);
  });
  it("gives the same answer on repeated calls with a global regex", () => {
    const d = createDetector({ utmMediumPattern: /affiliate/g });
    const url = "https://shop.example/?utm_medium=affiliate";
    expect([d.detect(url).length, d.detect(url).length, d.detect(url).length]).toEqual([1, 1, 1]);
  });
  it("drops your own signals with isOwnSignal", () => {
    const mine = new Set(["my-click-1"]);
    const d = createDetector({ isOwnSignal: (s) => s.kind === "param" && mine.has(s.value) });
    expect(d.detect("https://shop.example/?irclickid=my-click-1")).toEqual([]);
    expect(d.detect("https://shop.example/?irclickid=someone-else")).toHaveLength(1);
  });
  it("prefers the most specific listed host", () => {
    const d = createDetector({
      networks: [
        { id: "parent", name: "Parent", type: "network", params: [], hosts: ["example.test"] },
        { id: "child", name: "Child", type: "cashback", params: [], hosts: ["cash.example.test"] },
      ],
    });
    expect(d.detect("https://shop.example/", "https://go.cash.example.test/")[0]?.network).toBe("child");
    expect(d.detect("https://shop.example/", "https://go.example.test/")[0]?.network).toBe("parent");
  });
  it("accepts one-off options on detectAffiliateReferral", () => {
    expect(
      detectAffiliateReferral("https://shop.example/?clickid=1", null, { excludeNetworks: ["generic"] }),
    ).toEqual([]);
  });
});
