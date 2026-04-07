#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

// @ts-ignore - dominos has no types
import { NearbyStores, Store, Menu, Order, Customer, Item, Payment, Tracking } from "dominos";

const server = new Server(
  { name: "dominos-mcp", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

// In-memory cart per session
let currentOrder: any = null;
let currentStoreId: string | null = null;

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "find_nearby_stores",
      description: "Find Dominos stores near an address",
      inputSchema: {
        type: "object",
        properties: {
          address: { type: "string", description: "Street address to search near" }
        },
        required: ["address"]
      }
    },
    {
      name: "get_menu",
      description: "Get the menu for a Dominos store",
      inputSchema: {
        type: "object",
        properties: {
          store_id: { type: "string", description: "Store ID from find_nearby_stores" }
        },
        required: ["store_id"]
      }
    },
    {
      name: "start_order",
      description: "Start a new order at a specific store",
      inputSchema: {
        type: "object",
        properties: {
          store_id: { type: "string", description: "Store ID" },
          first_name: { type: "string" },
          last_name: { type: "string" },
          email: { type: "string" },
          phone: { type: "string" },
          address: { type: "string", description: "Delivery address" }
        },
        required: ["store_id", "first_name", "last_name", "email", "phone", "address"]
      }
    },
    {
      name: "add_item",
      description: "Add an item to the current order using its product code from the menu",
      inputSchema: {
        type: "object",
        properties: {
          code: { type: "string", description: "Product code from the menu" },
          quantity: { type: "number", description: "Quantity (default 1)" }
        },
        required: ["code"]
      }
    },
    {
      name: "view_order",
      description: "View the current order and price breakdown",
      inputSchema: { type: "object", properties: {} }
    },
    {
      name: "place_order",
      description: "Place the current order with payment info",
      inputSchema: {
        type: "object",
        properties: {
          card_number: { type: "string" },
          expiration: { type: "string", description: "MMYY format" },
          security_code: { type: "string" },
          postal_code: { type: "string" },
          tip: { type: "number", description: "Tip amount in dollars (default 5)" }
        },
        required: ["card_number", "expiration", "security_code", "postal_code"]
      }
    },
    {
      name: "track_order",
      description: "Track an existing Dominos order",
      inputSchema: {
        type: "object",
        properties: {
          phone: { type: "string", description: "Phone number used to place the order" }
        },
        required: ["phone"]
      }
    }
  ]
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "find_nearby_stores": {
        const nearby = await new NearbyStores(args!.address);
        const stores = nearby.stores?.slice(0, 5).map((s: any) => ({
          id: s.StoreID,
          address: `${s.AddressDescription}`,
          phone: s.Phone,
          open: s.IsOpen,
          delivery_minutes: s.ServiceMethodEstimatedWaitMinutes?.Delivery?.Max
        }));
        return { content: [{ type: "text", text: JSON.stringify(stores, null, 2) }] };
      }

      case "get_menu": {
        const menu = await new Menu(args!.store_id);
        // Return a condensed, useful subset
        const items: any[] = [];
        if (menu.products) {
          for (const [code, product] of Object.entries(menu.products as any)) {
            const p = product as any;
            items.push({
              code,
              name: p.Name,
              description: p.Description,
              price: p.DefaultToppings ? undefined : p.Variants?.[0]
            });
          }
        }
        return { content: [{ type: "text", text: JSON.stringify(items.slice(0, 50), null, 2) }] };
      }

      case "start_order": {
        const customer = new Customer({
          address: args!.address,
          firstName: args!.first_name,
          lastName: args!.last_name,
          phone: args!.phone,
          email: args!.email
        });
        currentOrder = new Order(customer);
        currentOrder.storeID = args!.store_id;
        currentStoreId = args!.store_id as string;
        await currentOrder.validate();
        return { content: [{ type: "text", text: `Order started at store ${args!.store_id}. Add items with add_item.` }] };
      }

      case "add_item": {
        if (!currentOrder) return { content: [{ type: "text", text: "No active order. Use start_order first." }] };
        const item = new Item({ code: args!.code, qty: args!.quantity ?? 1 });
        currentOrder.addItem(item);
        await currentOrder.validate();
        const total = currentOrder.amountsBreakdown?.customer ?? "calculating...";
        return { content: [{ type: "text", text: `Added ${args!.code} to order. Current total: $${total}` }] };
      }

      case "view_order": {
        if (!currentOrder) return { content: [{ type: "text", text: "No active order." }] };
        const summary = {
          store: currentStoreId,
          items: currentOrder.products?.map((p: any) => ({ code: p.code, qty: p.qty })),
          breakdown: currentOrder.amountsBreakdown
        };
        return { content: [{ type: "text", text: JSON.stringify(summary, null, 2) }] };
      }

      case "place_order": {
        if (!currentOrder) return { content: [{ type: "text", text: "No active order. Use start_order first." }] };
        const payment = new Payment({
          amount: currentOrder.amountsBreakdown.customer,
          tipAmount: args!.tip ?? 5,
          number: args!.card_number,
          expiration: args!.expiration,
          securityCode: args!.security_code,
          postalCode: args!.postal_code
        });
        currentOrder.payments.push(payment);
        await currentOrder.place();
        const orderId = currentOrder.orderID;
        currentOrder = null;
        currentStoreId = null;
        return { content: [{ type: "text", text: `Order placed! Order ID: ${orderId}. Use track_order with your phone number to follow it.` }] };
      }

      case "track_order": {
        const tracking = new Tracking();
        const result = await tracking.byPhone(args!.phone);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      }

      default:
        return { content: [{ type: "text", text: `Unknown tool: ${name}` }] };
    }
  } catch (error: any) {
    return { content: [{ type: "text", text: `Error: ${error.message}` }], isError: true };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Dominos MCP server running");
}

main().catch(console.error);
