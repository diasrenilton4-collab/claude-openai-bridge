
import express from "express";
import OpenAI from "openai";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.OPENAI_API_KEY;
const AUTH_TOKEN = process.env.MCP_AUTH_TOKEN;

const openai = new OpenAI({ apiKey: API_KEY });

app.get("/", (req, res) => {
  res.send("Claude + OpenAI Bridge online!");
});

app.post("/mcp", async (req, res) => {
  if (!AUTH_TOKEN || !API_KEY) {
    return res.status(500).json({ error: "Servidor não configurado." });
  }

  if (req.headers.authorization !== `Bearer ${AUTH_TOKEN}`) {
    return res.status(401).json({ error: "Não autorizado." });
  }

  const server = new McpServer({
    name: "claude-openai-bridge",
    version: "1.0.0"
  });

  server.tool(
    "consultar_gpt",
    "Consulta o GPT para análises, ideias, pesquisas e revisão de trabalhos.",
    {
      pergunta: z.string(),
      contexto: z.string().optional()
    },
    async ({ pergunta, contexto }) => {
      const response = await openai.responses.create({
        model: "gpt-4.1-mini",
        input: contexto
          ? `Contexto: ${contexto}\n\nPergunta: ${pergunta}`
          : pergunta
      });

      return {
        content: [
          { type: "text", text: response.output_text }
        ]
      };
    }
  );

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) {
      res.status(500).json({ error: "Erro interno." });
    }
  } finally {
    res.on("close", () => {
      transport.close();
      server.close();
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Bridge online na porta ${PORT}`);
});
