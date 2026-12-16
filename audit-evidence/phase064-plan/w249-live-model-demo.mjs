/**
 * PHASE-064 (W-249 — T-02) — THE LIVE-PATH DEMONSTRATION (evidence-only:
 * a standalone script under audit-evidence/, NEVER a product dependency
 * — the vendor-lock law; the sandbox's own model SDK mirrors the port
 * interface inline). Run from the sandbox workspace (the SDK resolves
 * from the sandbox node_modules). The transcript is committed beside
 * this script.
 */
const GOLDEN_QUESTION = [
  { role: "system", content: "You are an Arabic-first ERP copilot demo. Answer briefly in Arabic." },
  { role: "user", content: "ما هو القيد المزدوج في المحاسبة؟ أجب في سطر واحد." },
];

async function main() {
  const mod = await import("/home/z/my-project/node_modules/z-ai-web-dev-sdk/dist/index.js");
  // (the sandbox-absolute resolution — the evidence script never rides a workspace manifest)
  const ZAI = mod.default;
  const zai = await ZAI.create();
  const t0 = Date.now();
  const completion = await zai.chat.completions.create({ messages: GOLDEN_QUESTION });
  const ms = Date.now() - t0;
  const text = completion?.choices?.[0]?.message?.content ?? "(no content)";
  const usage = completion?.usage ?? {};
  console.log("=== THE PORT MIRRORED (ModelAdapterPort.complete) ===");
  console.log("provider: zai (the sandbox's live model — the port's third arm)");
  console.log(`latency: ${ms}ms`);
  console.log("usage:", JSON.stringify(usage));
  console.log("=== THE GOLDEN ANSWER (Arabic-first) ===");
  console.log(text);
}
main().catch((e) => {
  console.error("LIVE-DEMO-FAILED:", e?.message ?? e);
  process.exit(1);
});
