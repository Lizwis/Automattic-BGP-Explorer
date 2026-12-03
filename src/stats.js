import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "data");
const EVENTS_FILE = path.join(DATA_DIR, "live-events.jsonl");
const STATS_FILE = path.join(DATA_DIR, "latest-stats.json");

async function main() {
	let contents = "";

	try {
		contents = await readFile(EVENTS_FILE, "utf8");
	} catch (error) {
		if (error.code === "ENOENT") {
			console.log("No saved BGP events yet.");
			return;
		}
		throw error;
	}

	const events = contents
		.split("\n")
		.filter(Boolean)
		.map((line) => JSON.parse(line));

	const peers = {};
	const prefixes = {};

	let announcements = 0;
	let withdrawals = 0;

	for (const event of events) {
		const peer = String(event.peerAsn ?? "Unknown");
		peers[peer] = (peers[peer] || 0) + 1;

		for (const item of event.announcements || []) {
			for (const prefix of item.prefixes || []) {
				announcements++;
				prefixes[prefix] = (prefixes[prefix] || 0) + 1;
			}
		}

		for (const item of event.withdrawals || []) {
			withdrawals += (item.prefixes || []).length;
		}
	}

	const stats = {
		generatedAt: new Date().toISOString(),
		totalEvents: events.length,
		totalAnnouncements: announcements,
		totalWithdrawals: withdrawals,
		peers: Object.entries(peers)
			.map(([peerAsn, eventCount]) => ({ peerAsn, eventCount }))
			.sort((a, b) => b.eventCount - a.eventCount),
		topPrefixes: Object.entries(prefixes)
			.map(([prefix, count]) => ({ prefix, count }))
			.sort((a, b) => b.count - a.count)
			.slice(0, 10),
	};

	await writeFile(STATS_FILE, JSON.stringify(stats, null, 2));

	console.log("BGP statistics generated.");
	console.log(stats);
}

main().catch((error) => {
	console.error("Statistics error:", error);
	process.exitCode = 1;
});
