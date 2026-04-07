# dominos-mcp

An MCP server that lets Claude order Dominos pizza for you.

## Install

```bash
npx dominos-mcp
```

Or install globally:

```bash
npm install -g dominos-mcp
```

## Setup (Claude Desktop)

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "dominos": {
      "command": "npx",
      "args": ["dominos-mcp"]
    }
  }
}
```

**Config file locations:**
- Mac: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

Restart Claude Desktop after saving.

## What Claude can do

Once connected, just talk to Claude naturally:

> "Find a Dominos near 123 Main St"

> "Order me a large pepperoni pizza"

> "Track my order"

**Available tools:**
- `find_nearby_stores` — find stores near any address
- `get_menu` — browse the full menu with product codes
- `start_order` — begin a delivery order
- `add_item` — add items by product code
- `view_order` — see current cart and price
- `place_order` — checkout with card info
- `track_order` — live order tracking by phone number

## Notes

- Payment info is passed directly to Dominos — it is never stored by this server
- This uses the unofficial Dominos API
- Works in the US only

## Built by

[@yourhandle](https://tiktok.com/@yourhandle) — faith, tech & AI for solo founders, parentpreneurs & nonprofits
