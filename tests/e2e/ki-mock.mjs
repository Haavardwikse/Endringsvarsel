// Liten falsk KI-tjeneste for ende-til-ende-testene, så de ikke trenger ekte nøkler eller koster penger.
// Svarer som Anthropic (/v1/messages) og OpenAI (/v1/audio/transcriptions).
import { createServer } from "node:http";

const PORT = Number(process.env.KI_MOCK_PORT || 54399);

createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const body = Buffer.concat(chunks);
    const send = (obj) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
    if (req.method === "GET") return send({ ok: true });
    if (req.url?.startsWith("/v1/audio/transcriptions")) {
      return send({ text: "Fant en gammel kum ved akse C4. Per sa vi skulle fjerne den. En dag med graver." });
    }
    if (req.url?.startsWith("/v1/messages")) {
      const msg = JSON.parse(body.toString("utf8"));
      const content = msg.messages?.[0]?.content ?? [];
      const images = content.filter((b) => b.type === "image").length;
      const text = content.find((b) => b.type === "text")?.text ?? "";
      const said = text.match(/<formannen_sa>\n([\s\S]*?)\n<\/formannen_sa>/)?.[1] ?? "";
      const suggestion = {
        title: "Fjerning av ukjent kum ved akse C4",
        description: `KI-test: ${images} bilde(r). Formannen sa: ${said}`,
        amount: null,
        days: /en dag/i.test(said) ? 1 : null,
      };
      return send({
        id: "msg_test", type: "message", role: "assistant", model: msg.model,
        content: [{ type: "text", text: JSON.stringify(suggestion) }],
        stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 },
      });
    }
    res.writeHead(404); res.end();
  });
}).listen(PORT, "127.0.0.1", () => console.log(`KI-mock på ${PORT}`));
