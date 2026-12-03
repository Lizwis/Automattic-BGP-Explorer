# Automattic BGP Explorer

Starter Node.js collector for RIPEstat announced-prefix data for AS2635.

## Requirements
- Node.js 20 or newer
- Internet connection

## Run on Windows
1. Extract this ZIP.
2. Open the `automattic-bgp-explorer` folder in VS Code.
3. Open Terminal → New Terminal.
4. Run `node --version`, then `npm start`.

No third-party packages are required.

## Output
- `data/latest-raw.json`: full RIPEstat response.
- `data/latest-summary.json`: normalized prefix summary.
- `data/snapshots/`: timestamped raw and summary snapshots.

RIPEstat announced-prefix documentation:
https://stat.ripe.net/docs/data-api/api-endpoints/announced-prefixes.html

RIPE RIS observations are not a complete view of every Internet router or path.
