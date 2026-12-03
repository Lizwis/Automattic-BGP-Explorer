import WebSocket from "ws";

const RIS_URL = "wss://ris-live.ripe.net/v1/ws/?client=automattic-bgp-explorer";

const ws = new WebSocket(RIS_URL);

ws.on("open", () => {
	console.log("Connected to RIPE RIS Live.");

	ws.send(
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

	console.log("Subscribed to BGP updates originating from AS2635.");
});

ws.on("message", (rawMessage) => {
	try {
		const message = JSON.parse(rawMessage.toString());

		if (message.type === "ris_message") {
			const data = message.data;

			console.log("\nNew BGP update:");
			console.log("Time:", new Date(data.timestamp * 1000).toLocaleString());
			console.log("Peer ASN:", data.peer_asn);
			console.log("AS Path:", data.path);

			if (data.announcements) {
				console.log("Announcements:", JSON.stringify(data.announcements));
			}

			if (data.withdrawals) {
				console.log("Withdrawals:", JSON.stringify(data.withdrawals));
			}
		} else {
			console.log("RIS message:", message.type, message.data ?? "");
		}
	} catch (error) {
		console.error("Could not read RIS message:", error.message);
	}
});

ws.on("error", (error) => {
	console.error("RIS connection error:", error.message);
});

ws.on("close", () => {
	console.log("RIS connection closed.");
});
