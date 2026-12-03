import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const ASN = "AS2635";
const API_URL = new URL("https://stat.ripe.net/data/announced-prefixes/data.json");
API_URL.searchParams.set("resource", ASN);
API_URL.searchParams.set("sourceapp", "automattic-network-explorer");

const dataDir = path.join(process.cwd(), "data");
const snapshotsDir = path.join(dataDir, "snapshots");

function isValidPrefix(prefix) {
  return typeof prefix === "string" && /^[0-9a-fA-F:.]+\/\d{1,3}$/.test(prefix);
}

function makeSummary(payload) {
  const items = payload?.data?.prefixes;
  if (!Array.isArray(items)) {
    throw new Error("Unexpected RIPEstat response: data.prefixes is missing.");
  }

  const prefixes = items.filter(item => isValidPrefix(item?.prefix));
  const ipv4 = prefixes.filter(item => item.prefix.includes("."));
  const ipv6 = prefixes.filter(item => item.prefix.includes(":"));

  return {
    asn: ASN,
    collectedAt: new Date().toISOString(),
    apiVersion: payload.version ?? null,
    queryStartTime: payload.data.query_starttime ?? null,
    queryEndTime: payload.data.query_endtime ?? null,
    prefixCount: prefixes.length,
    ipv4PrefixCount: ipv4.length,
    ipv6PrefixCount: ipv6.length,
    prefixes: prefixes.map(item => ({
      prefix: item.prefix,
      timelines: Array.isArray(item.timelines) ? item.timelines : []
    }))
  };
}

async function main() {
  await mkdir(snapshotsDir, { recursive: true });
  console.log(`Fetching announced prefixes for ${ASN}...`);

  const response = await fetch(API_URL, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) {
    throw new Error(`RIPEstat returned HTTP ${response.status}`);
  }

  const payload = await response.json();
  if (payload.status !== "ok") {
    throw new Error(`RIPEstat status: ${payload.status}`);
  }

  const summary = makeSummary(payload);
  const stamp = new Date().toISOString().replaceAll(":", "-");
  const raw = JSON.stringify(payload, null, 2);
  const clean = JSON.stringify(summary, null, 2);

  await Promise.all([
    writeFile(path.join(dataDir, "latest-raw.json"), raw),
    writeFile(path.join(dataDir, "latest-summary.json"), clean),
    writeFile(path.join(snapshotsDir, `${stamp}-raw.json`), raw),
    writeFile(path.join(snapshotsDir, `${stamp}-summary.json`), clean)
  ]);

  console.log("\nCollection successful");
  console.log(`Total prefixes: ${summary.prefixCount}`);
  console.log(`IPv4: ${summary.ipv4PrefixCount}`);
  console.log(`IPv6: ${summary.ipv6PrefixCount}`);
  console.log(`Query period: ${summary.queryStartTime} to ${summary.queryEndTime}`);
  console.log("Saved data/latest-summary.json and timestamped snapshots.");
}

main().catch(error => {
  console.error("Collection failed:", error.message);
  process.exitCode = 1;
});
