import { createServer } from "node:http";
import { readFile, appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import WebSocket from "ws";

const PORT = Number(process.env.PORT || 3000);
const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const EVENTS_FILE = path.join(DATA_DIR, "live-events.jsonl");

const contentTypes = {
	".html": "text/html; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".json": "application/json; charset=utf-8",
};

// Browsers connected to the live activity stream
const browserClients = new Set();

let risStatus = "connecting";

function sendToBrowsers(eventName, data) {
	const message = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;

	for (const client of browserClients) {
		if (client.writable) {
			client.write(message);
		}
	}
}
async function saveBGPEvent(update) {
	await mkdir(DATA_DIR, { recursive: true });

	await appendFile(EVENTS_FILE, JSON.stringify(update) + "\n", "utf8");
}

function connectToRIPE() {
	const ris = new WebSocket(
		"wss://ris-live.ripe.net/v1/ws/?client=automattic-bgp-explorer",
	);

	ris.on("open", () => {
		risStatus = "connected";
		console.log("Connected to RIPE RIS Live.");

		ris.send(
			JSON.stringify({
				type: "ris_subscribe",
				data: {
					type: "UPDATE",
					path: "2635$",
					socketOptions: {
						acknowledge: true,
					},
				},
			}),
		);

		sendToBrowsers("status", { status: risStatus });
	});

	ris.on("message", async (rawMessage) => {
		try {
			const message = JSON.parse(rawMessage.toString());

			if (message.type === "ris_message") {
				const data = message.data;

				const update = {
					timestamp: data.timestamp,
					peerAsn: data.peer_asn,
					asPath: data.path,
					announcements: data.announcements || [],
					withdrawals: data.withdrawals || [],
				};

				await saveBGPEvent(update);
				sendToBrowsers("bgp-update", update);
			} else if (message.type === "ris_subscribe_ok") {
				console.log("RIPE RIS subscription confirmed.");
			} else {
				console.log("RIPE message:", message.type);
			}
		} catch (error) {
			console.error("Could not process RIPE message:", error.message);
		}
	});

	ris.on("error", (error) => {
		console.error("RIPE connection error:", error.message);
	});

	ris.on("close", () => {
		risStatus = "disconnected";
		console.log("RIPE RIS connection closed.");
		sendToBrowsers("status", { status: risStatus });
	});
}

const server = createServer(async (req, res) => {
	try {
		const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

		// Existing summary and comparison endpoints
		if (
			url.pathname === "/api/summary" ||
			url.pathname === "/api/diff" ||
			url.pathname === "/api/stats"
		) {
			const filenames = {
				"/api/summary": "latest-summary.json",
				"/api/diff": "latest-diff.json",
				"/api/stats": "latest-stats.json",
			};

			const filename = filenames[url.pathname];

			const body = await readFile(path.join(DATA_DIR, filename), "utf8");

			res.writeHead(200, {
				"content-type": "application/json; charset=utf-8",
				"cache-control": "no-store",
			});

			res.end(body);
			return;
		}

		// Previously saved BGP events
		if (url.pathname === "/api/events") {
			let events = [];

			try {
				const contents = await readFile(EVENTS_FILE, "utf8");

				events = contents
					.split("\n")
					.filter(Boolean)
					.slice(-100)
					.map((line) => JSON.parse(line))
					.reverse();
			} catch (error) {
				if (error.code !== "ENOENT") throw error;
			}

			res.writeHead(200, {
				"content-type": "application/json; charset=utf-8",
				"cache-control": "no-store",
			});

			res.end(JSON.stringify(events));
			return;
		}

		// Live browser connection
		if (url.pathname === "/api/live") {
			res.writeHead(200, {
				"content-type": "text/event-stream",
				"cache-control": "no-cache",
				connection: "keep-alive",
			});

			res.write(
				`event: status\ndata: ${JSON.stringify({
					status: risStatus,
				})}\n\n`,
			);

			browserClients.add(res);

			req.on("close", () => {
				browserClients.delete(res);
			});

			return;
		}

		// Static dashboard files
		const requestedPath =
			url.pathname === "/" ? "index.html" : url.pathname.slice(1);

		const filePath = path.resolve(PUBLIC_DIR, requestedPath);

		if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
			res.writeHead(403);
			res.end("Forbidden");
			return;
		}

		const body = await readFile(filePath);
		const contentType =
			contentTypes[path.extname(filePath)] || "application/octet-stream";

		res.writeHead(200, { "content-type": contentType });
		res.end(body);
	} catch (error) {
		const status = error.code === "ENOENT" ? 404 : 500;

		res.writeHead(status, {
			"content-type": "text/plain; charset=utf-8",
		});

		res.end(
			status === 404
				? "Data not found. Run npm start, then npm run compare."
				: "Server error.",
		);

		console.error(error);
	}
});

server.listen(PORT, () => {
	console.log(`Automattic BGP Explorer running at http://localhost:${PORT}`);
	console.log("Press Ctrl+C to stop.");

	connectToRIPE();
});
