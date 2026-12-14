// Validates data/networks.json and writes src/networks.generated.ts from it.
// Run `npm run data` after editing the JSON. `--check` fails if the generated file is stale.
import { readFileSync, writeFileSync } from "node:fs";

const jsonPath = new URL("../data/networks.json", import.meta.url);
const outPath = new URL("../src/networks.generated.ts", import.meta.url);
const TYPES = ["network", "cashback", "coupon", "generic"];

const data = JSON.parse(readFileSync(jsonPath, "utf8"));
const errors = [];
const seenIds = new Set();
const seenParams = new Map();
const seenHosts = new Map();

if (data.version !== 1) errors.push(`version must be 1, got ${JSON.stringify(data.version)}`);
if (!Array.isArray(data.networks)) errors.push("networks must be an array");

for (const [i, n] of (Array.isArray(data.networks) ? data.networks : []).entries()) {
  const where = `networks[${i}]${typeof n?.id === "string" ? ` (${n.id})` : ""}`;
  if (typeof n?.id !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(n.id)) {
    errors.push(`${where}: id must be lowercase letters, digits and single dashes`);
    continue;
  }
  if (seenIds.has(n.id)) errors.push(`${where}: duplicate id`);
  seenIds.add(n.id);
  if (typeof n.name !== "string" || !n.name.trim()) errors.push(`${where}: name is required`);
  if (!TYPES.includes(n.type)) errors.push(`${where}: type must be one of ${TYPES.join(", ")}`);
  const extra = Object.keys(n).filter(
    (k) => !["id", "name", "type", "params", "hosts", "source"].includes(k),
  );
  if (extra.length) errors.push(`${where}: unknown keys ${extra.join(", ")}`);
  if (n.source !== undefined && !/^https:\/\//.test(n.source))
    errors.push(`${where}: source must be an https URL`);
  if (!Array.isArray(n.params) || !Array.isArray(n.hosts)) {
    errors.push(`${where}: params and hosts must be arrays (use [] when there are none)`);
    continue;
  }
  if (n.params.length + n.hosts.length === 0) errors.push(`${where}: needs at least one param or host`);
  for (const p of n.params) {
    if (typeof p !== "string" || !/^[a-z0-9_.-]+$/.test(p)) {
      errors.push(`${where}: param ${JSON.stringify(p)} must be lowercase (matching is case-insensitive)`);
    } else if (seenParams.has(p)) {
      errors.push(`${where}: param "${p}" is already listed under ${seenParams.get(p)}`);
    } else seenParams.set(p, n.id);
  }
  for (const h of n.hosts) {
    if (typeof h !== "string" || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) || h.startsWith("www.")) {
      errors.push(`${where}: host ${JSON.stringify(h)} must be a bare lowercase domain without www`);
    } else if (seenHosts.has(h)) {
      errors.push(`${where}: host "${h}" is already listed under ${seenHosts.get(h)}`);
    } else seenHosts.set(h, n.id);
  }
}

if (errors.length) {
  console.error(`data/networks.json is invalid:\n- ${errors.join("\n- ")}`);
  process.exit(1);
}

const out = `// Generated from data/networks.json by scripts/build-data.mjs. Do not edit by hand.
import type { NetworkData } from "./types.js";

export const NETWORK_DATA: NetworkData = ${JSON.stringify(data, null, 2)};
`;

if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(outPath, "utf8");
  } catch {}
  if (current !== out) {
    console.error("src/networks.generated.ts is out of date. Run `npm run data` and commit the result.");
    process.exit(1);
  }
  console.log(
    `networks.json ok: ${data.networks.length} networks, ${seenParams.size} params, ${seenHosts.size} hosts`,
  );
} else {
  writeFileSync(outPath, out);
  console.log(`wrote src/networks.generated.ts (${data.networks.length} networks)`);
}
