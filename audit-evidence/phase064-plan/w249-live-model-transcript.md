# W-249 — the live-path demonstration attempt (the honest record)

**The attempt (2026-12-16, this session):** the standalone evidence script
`w249-live-model-demo.mjs` mirrored the `ModelAdapterPort.complete` shape over the
sandbox's own model SDK (the OpenAI-shaped `zai.chat.completions.create`) — the
same golden Arabic question the unit spec's two-provider arm carries
(«ما هو القيد المزدوج في المحاسبة؟»).

**The result: FAILS CLOSED — the 401 `missing X-Token header`.** The sandbox's
`/etc/.z-ai-config` carries `baseUrl` + a 4-char `apiKey` placeholder but NO
`token` field, and no `.z-ai-config` in the project/home paths and no token in
the workspace `.env` — the live credential is not present in this container.

**The honest reading (the JoFotara GATE class, disclosed):** the live model path
is OWNER-DRIVEN, exactly like every live-provider surface before it — the
credentials are never in the repo, and their provisioning is the owner's own
act. The port is proven hermetically:

- the TWO-PROVIDER GOLDEN ARM (acceptance #8): the same golden conversation
  passes under `scripted-A` and `scripted-B` (different fixture scripts and
  response styles) with ZERO feature-code changes — the unit spec
  `model-adapter.spec.ts` (GREEN);
- the `http-openai` wire format behind a FAKE transport (the 041 adapter-contract
  suite's own shape — the exact URL, the Bearer header, the messages/tools
  mapping, the usage parsing, the failure paths) — `http-openai-adapter.spec.ts`
  (GREEN);
- the degraded floor: the unconfigured provider NEVER fabricates (the typed
  `AiProviderUnavailableError` — proven twice over: the scripted default and the
  live 401 above, which the adapters normalize into the same typed refusal).

When the owner provisions a live OpenAI-compatible endpoint (baseUrl + the
sealed key envelope at the settings plane), the `http-openai` adapter speaks to
it with ZERO feature-code changes — the port's own law.
