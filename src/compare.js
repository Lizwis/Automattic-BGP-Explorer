import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const snapshotsDir = path.join(process.cwd(), "data", "snapshots");
const outputPath = path.join(process.cwd(), "data", "latest-diff.json");

function getPrefixSet(snapshot) {
	return new Set(
		(snapshot.prefixes ?? []).map((item) => item.prefix).filter(Boolean),
	);
}

function isIPv6(prefix) {
	return prefix.includes(":");
}

async function main() {
	const files = (await readdir(snapshotsDir))
		.filter((name) => name.endsWith("-summary.json"))
		.sort();

	if (files.length < 2) {
		throw new Error(
			`Need at least 2 summary snapshots; found ${files.length}.`,
		);
	}

	const previousFile = files[files.length - 2];
	const latestFile = files[files.length - 1];

	const [previous, latest] = await Promise.all([
		readFile(path.join(snapshotsDir, previousFile), "utf8").then(JSON.parse),
		readFile(path.join(snapshotsDir, latestFile), "utf8").then(JSON.parse),
	]);

	if (!Array.isArray(previous.prefixes) || !Array.isArray(latest.prefixes)) {
		throw new Error("Invalid snapshot: prefixes must be arrays.");
	}

	const previousSet = getPrefixSet(previous);
	const latestSet = getPrefixSet(latest);

	const added = [...latestSet]
		.filter((prefix) => !previousSet.has(prefix))
		.sort();

	const withdrawn = [...previousSet]
		.filter((prefix) => !latestSet.has(prefix))
		.sort();

	const unchanged = [...latestSet]
		.filter((prefix) => previousSet.has(prefix))
		.sort();

	const classifyChanges = (prefixes) => ({
		ipv4: prefixes.filter((prefix) => !isIPv6(prefix)).length,
		ipv6: prefixes.filter(isIPv6).length,
	});

	const netChange = latestSet.size - previousSet.size;

	const changePercentage = previousSet.size
		? Number(((netChange / previousSet.size) * 100).toFixed(2))
		: 0;

	const result = {
		asn: latest.asn ?? "AS2635",
		comparedAt: new Date().toISOString(),

		previousSnapshot: previousFile,
		latestSnapshot: latestFile,

		previousCollectionAt: previous.collectedAt ?? null,
		latestCollectionAt: latest.collectedAt ?? null,

		previousQueryPeriod: {
			start: previous.queryStartTime ?? null,
			end: previous.queryEndTime ?? null,
		},

		latestQueryPeriod: {
			start: latest.queryStartTime ?? null,
			end: latest.queryEndTime ?? null,
		},

		summary: {
			previousPrefixCount: previousSet.size,
			latestPrefixCount: latestSet.size,
			addedCount: added.length,
			withdrawnCount: withdrawn.length,
			unchangedCount: unchanged.length,
			netChange,
			changePercentage,
		},

		addressFamilies: {
			added: classifyChanges(added),
			withdrawn: classifyChanges(withdrawn),
			unchanged: classifyChanges(unchanged),
		},

		added,
		withdrawn,
		unchanged,
	};

	await writeFile(outputPath, JSON.stringify(result, null, 2));

	console.log("Snapshot comparison complete.");
	console.log(result.summary);
	console.log("Address families:", result.addressFamilies);
	console.log(`Saved ${path.relative(process.cwd(), outputPath)}`);
}

main().catch((error) => {
	console.error("Comparison failed:", error.message);
	process.exitCode = 1;
});
