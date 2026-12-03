import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const snapshotsDir = path.join(process.cwd(), "data", "snapshots");
const outputPath = path.join(process.cwd(), "data", "latest-diff.json");

async function main() {
  const files = (await readdir(snapshotsDir))
    .filter(name => name.endsWith("-summary.json"))
    .sort();

  if (files.length < 2) {
    throw new Error(`Need at least 2 summary snapshots; found ${files.length}. Run npm start again.`);
  }

  const previousFile = files[files.length - 2];
  const latestFile = files[files.length - 1];

  const [previous, latest] = await Promise.all([
    readFile(path.join(snapshotsDir, previousFile), "utf8").then(JSON.parse),
    readFile(path.join(snapshotsDir, latestFile), "utf8").then(JSON.parse)
  ]);

  const previousSet = new Set((previous.prefixes ?? []).map(item => item.prefix));
  const latestSet = new Set((latest.prefixes ?? []).map(item => item.prefix));

  const added = [...latestSet].filter(prefix => !previousSet.has(prefix)).sort();
  const withdrawn = [...previousSet].filter(prefix => !latestSet.has(prefix)).sort();
  const unchanged = [...latestSet].filter(prefix => previousSet.has(prefix)).sort();

  const result = {
    asn: latest.asn ?? "AS2635",
    comparedAt: new Date().toISOString(),
    previousCollectionAt: previous.collectedAt ?? null,
    latestCollectionAt: latest.collectedAt ?? null,
    previousQueryPeriod: {
      start: previous.queryStartTime ?? null,
      end: previous.queryEndTime ?? null
    },
    latestQueryPeriod: {
      start: latest.queryStartTime ?? null,
      end: latest.queryEndTime ?? null
    },
    previousSnapshot: previousFile,
    latestSnapshot: latestFile,
    previousPrefixCount: previousSet.size,
    latestPrefixCount: latestSet.size,
    addedCount: added.length,
    withdrawnCount: withdrawn.length,
    unchangedCount: unchanged.length,
    added,
    withdrawn,
    unchanged
  };

  await writeFile(outputPath, JSON.stringify(result, null, 2));
  console.log("Snapshot comparison complete.");
  console.log(`Previous:  ${previousSet.size} prefixes (${previous.collectedAt ?? previousFile})`);
  console.log(`Latest:    ${latestSet.size} prefixes (${latest.collectedAt ?? latestFile})`);
  console.log(`New:       ${added.length}`);
  console.log(`Withdrawn: ${withdrawn.length}`);
  console.log(`Unchanged: ${unchanged.length}`);
  console.log(`Saved ${path.relative(process.cwd(), outputPath)}`);
}

main().catch(error => {
  console.error("Comparison failed:", error.message);
  process.exitCode = 1;
});
