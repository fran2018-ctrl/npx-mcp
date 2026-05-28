import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import express from "express";
import { z } from "zod";

const app = express();
const PORT = process.env.PORT || 3000;

const server = new McpServer({
  name: "my-mcp-server",
  version: "1.0.0",
});

// ─── TOOL 1: Echo tool (sanity check) ───────────────────────────────────────
server.tool(
  "echo",
  "Echoes back whatever text you send — useful for testing the connection.",
  { message: z.string().describe("Text to echo back") },
  async ({ message }) => ({
    content: [{ type: "text", text: `Echo: ${message}` }],
  })
);

// ─── TOOL 2: Get current date/time ──────────────────────────────────────────
server.tool(
  "get_datetime",
  "Returns the current UTC date and time.",
  {},
  async () => ({
    content: [{ type: "text", text: new Date().toISOString() }],
  })
);

// ─── TOOL 3: Simple calculator ──────────────────────────────────────────────
server.tool(
  "calculate",
  "Evaluates a basic math expression (e.g. '2 + 2', '10 * 5 / 2').",
  { expression: z.string().describe("Math expression to evaluate") },
  async ({ expression }) => {
    // Safe eval — only allows numbers and basic operators
    const safe = /^[0-9+\-*/().\s]+$/.test(expression);
    if (!safe) {
      return {
        content: [{ type: "text", text: "Error: Only basic math operators allowed." }],
      };
    }
    try {
      const result = Function(`"use strict"; return (${expression})`)();
      return {
        content: [{ type: "text", text: `${expression} = ${result}` }],
      };
    } catch {
      return { content: [{ type: "text", text: "Error: Invalid expression." }] };
    }
  }
);

// ─── ADD YOUR OWN TOOLS BELOW ────────────────────────────────────────────────
// server.tool("my_tool", "Description", { param: z.string() }, async ({ param }) => ({
//   content: [{ type: "text", text: `Result: ${param}` }],
// }));

// ─── SSE Transport (required for Claude.ai) ──────────────────────────────────
const transports = {};

app.get("/sse", async (req, res) => {
  const transport = new SSEServerTransport("/messages", res);
  transports[transport.sessionId] = transport;
  res.on("close", () => delete transports[transport.sessionId]);
  await server.connect(transport);
});

app.post("/messages", express.json(), async (req, res) => {
  const sessionId = req.query.sessionId;
  const transport = transports[sessionId];
  if (!transport) return res.status(404).send("Session not found");
  await transport.handlePostMessage(req, res);
});

app.get("/health", (_, res) => res.json({ status: "ok", server: "my-mcp-server" }));

app.listen(PORT, () => console.log(`MCP server running on port ${PORT}`));
