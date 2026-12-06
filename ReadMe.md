# @yay1503/llm-fallback

A zero-dependency, TypeScript-first fallback router for OpenAI-compatible LLM APIs. Automatically route requests across local and cloud providers (Ollama, Groq, OpenAI, OpenRouter, LM Studio, and more) with per-provider timeouts, intelligent error classification, and built-in JSON extraction.

---

## Why `@yay1503/llm-fallback`?

Production AI apps and local-first tools break when a single provider goes down, hits a rate limit, or hangs indefinitely. Heavy SDKs pull in dozens of dependencies just to wrap `fetch`.

`@yay1503/llm-fallback` gives you a lightweight (~5.7 kB), zero-dependency routing layer that:
- Tries your preferred provider first (e.g. free local Ollama) and seamlessly fails over to cloud backups (e.g. Groq, OpenAI) if it's offline, slow, or rate-limited.
- Distinguishes between **client errors** (`400 Bad Request` — stop immediately) and **provider failures** (timeouts, network drops, `429`, `5xx`, malformed JSON — fall back to the next provider).
- Cleans and parses messy LLM JSON output automatically, falling back to a stronger model if a smaller model returns invalid JSON.

---

## Features

- **Zero runtime dependencies** — built entirely on native `fetch` and `AbortSignal.timeout`.
- **Smart failure classification** — fails fast on `400 Bad Request`; falls back on network errors, timeouts, `429` rate limits, `5xx` server errors, empty responses, and invalid JSON.
- **3-layer JSON extraction** — strips markdown fences (` ```json ... ``` `) and conversational chatter when `json: true`.
- **Real-time observability** — inspect fallback switches live with `onFallback` and review every failed attempt in `res.attempts`.
- **Typed error classes** — catch `ProviderError` and `AllProvidersFailedError` with structured metadata.
- **Dual ESM & CJS** — ships with full TypeScript `.d.ts` and `.d.cts` type definitions.

---

## Requirements

- **Node.js `>= 18`** (required for native `fetch` and `AbortSignal.timeout`).

---

## Installation

```bash
npm install @yay1503/llm-fallback