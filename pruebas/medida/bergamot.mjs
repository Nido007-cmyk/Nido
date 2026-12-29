import { createServer } from "node:http";
import { BatchTranslator } from "@browsermt/bergamot-translator/translator.js";
const t = new BatchTranslator({ workers: 1, batchSize: 1, pivotLanguage: "en" });
const go = async (text, from, to) => (await t.translate({ from, to, text, html: false })).target.text;
console.log(await go("Mi hijo no respira.", "es", "en"));
createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", async () => {
  try { const j = JSON.parse(b); r.end(JSON.stringify({ out: await go(j.text, j.from, j.to) })); } catch (e) { r.statusCode = 500; r.end(String(e)); }
}); }).listen(8081, "127.0.0.1", () => console.log("listo"));
