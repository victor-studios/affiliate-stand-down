import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEFAULT_NETWORKS, type NetworkData } from "../src/index.js";

const json = JSON.parse(
  readFileSync(new URL("../data/networks.json", import.meta.url), "utf8"),
) as NetworkData;

describe("data/networks.json", () => {
  it("matches the generated module", () => {
    expect(DEFAULT_NETWORKS).toEqual(json.networks);
  });
  it("passes the validator and is in sync", () => {
    const script = fileURLToPath(new URL("../scripts/build-data.mjs", import.meta.url));
    const out = execFileSync(process.execPath, [script, "--check"], { encoding: "utf8" });
    expect(out).toMatch(/networks\.json ok/);
  });
  it("has unique ids, params and hosts", () => {
    const ids = json.networks.map((n) => n.id);
    const params = json.networks.flatMap((n) => n.params);
    const hosts = json.networks.flatMap((n) => n.hosts);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(params).size).toBe(params.length);
    expect(new Set(hosts).size).toBe(hosts.length);
  });
});
