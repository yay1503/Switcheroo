# @yay1503/llm-fallback

A zero-dependency, TypeScript-first fallback router for OpenAI-compatible LLM APIs. Automatically route requests across local and cloud providers (Ollama, Groq, OpenAI, OpenRouter, LM Studio, and more) with per-provider timeouts, intelligent error classification, and built-in JSON extraction.

---

## Why `@yay1503/llm-fallback`?

Production AI apps and local-first tools break when a single provider goes down, hits a rate limit, or hangs indefinitely. Heavy SDKs pull in dozens of dependencies just to wrap `fetch`.

`@yay1503/llm-fallback` gives you a lightweight (~5.7 kB), zero-dependency routing layer that:
- Tries your preferred provider first (e.g., free local Ollama) and seamlessly fails over to cloud backups (e.g., Groq, OpenAI) if it's offline, slow, or rate-limited.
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
```

---

## Quick Start

Configure an ordered list of OpenAI-compatible providers. The router tries them in sequence until one succeeds.

```ts
import { createFallbackLLM } from "@yay1503/llm-fallback";

const llm = createFallbackLLM({
  providers: [
    {
      name: "local-ollama",
      baseURL: "http://localhost:11434/v1",
      model: "llama3.1:8b",
      timeoutMs: 5000,
    },
    {
      name: "groq",
      baseURL: "[https://api.groq.com/openai/v1](https://api.groq.com/openai/v1)",
      model: "llama-3.3-70b-versatile",
      apiKey: process.env.GROQ_API_KEY,
      timeoutMs: 10000,
    },
    {
      name: "openai",
      baseURL: "[https://api.openai.com/v1](https://api.openai.com/v1)",
      model: "gpt-4o-mini",
      apiKey: process.env.OPENAI_API_KEY,
      timeoutMs: 15000,
    },
  ],
  onFallback: ({ from, to, error }) => {
    console.warn(`[LLM Fallback] ${from} -> ${to} (${error.message})`);
  },
});

const response = await llm.chat({
  messages: [
    { role: "system", content: "You are a concise technical assistant." },
    { role: "user", content: "Explain the Node.js event loop in two sentences." },
  ],
  temperature: 0.3,
  maxTokens: 200,
});

console.log(response.content);
console.log("Provider used:", response.providerUsed);
console.log("Failed attempts:", response.attempts);
```

---

## How Fallback Routing Works

When `llm.chat()` runs, the router iterates through your `providers` array in order:

| Failure Type | Router Behavior | Reason |
| --- | --- | --- |
| **HTTP `400 Bad Request`** | **Stops immediately** (throws `ProviderError`) | A malformed prompt or invalid parameter won't be fixed by switching providers. |
| **Timeout (`AbortSignal.timeout`)** | **Falls back** to next provider | The provider is hung or overloaded. |
| **Network error (`ECONNREFUSED`, DNS, etc.)** | **Falls back** to next provider | Local server is offline or network is unreachable. |
| **HTTP `429` / `5xx` / `401` / `403`** | **Falls back** to next provider | Rate limit, server outage, or expired key on a single provider. |
| **Empty response** | **Falls back** to next provider | Provider returned missing or empty `choices[0].message.content`. |
| **Invalid JSON (when `json: true`)** | **Falls back** to next provider | Smaller model failed to produce valid JSON; next provider gets a chance. |
| **All providers fail** | **Throws `AllProvidersFailedError`** | Contains every `ProviderAttempt` receipt for debugging. |

---

## JSON Mode & `extractJSON`

Small or local models often wrap JSON in conversational text (*"Sure! Here is your JSON:"*) or markdown code fences, which breaks standard `JSON.parse()`.

Pass `json: true` to `llm.chat<T>()` to automatically sanitize and parse the response into `res.data`:

```ts
interface TaskPlan {
  title: string;
  steps: string[];
}

const res = await llm.chat<TaskPlan>({
  messages: [
    {
      role: "user",
      content: 'Return a JSON object with "title" (string) and "steps" (string[]).',
    },
  ],
  json: true,
});

// Fully typed as TaskPlan | undefined
console.log(res.data?.title);
console.log(res.data?.steps);
```

### How the 3-Layer Cleaner Works

1. **Fast path:** Trims whitespace and runs `JSON.parse()` directly.
2. **Markdown fence stripping:** Extracts content inside ` ```json ... ``` ` or ` ``` ... ``` ` blocks and parses it.
3. **Boundary slicing:** Finds the first `{` or `[` and the last `}` or `]`, slices out the JSON payload, and parses it.

If all three layers fail, `extractJSON` throws an error—which the router catches to **automatically fall back** to the next provider.

### Standalone Usage

You can also import `extractJSON` directly without using the router:

```ts
import { extractJSON } from "@yay1503/llm-fallback";

const raw = 'Here is the result:\n```json\n{"status": "ok", "count": 3}\n```';
const data = extractJSON<{ status: string; count: number }>(raw);
// { status: "ok", count: 3 }
```

---

## Error Handling

The package exports two custom error classes so you can handle failures cleanly in `try / catch` blocks:

- **`ProviderError`**: Thrown immediately when a provider returns `400 Bad Request` (also used internally for timeouts, network errors, and non-OK HTTP responses).
  - `err.provider`: Name of the provider that failed.
  - `err.status`: HTTP status code (if an HTTP response was received).
  - `err.isTimeout`: `true` if the request exceeded `timeoutMs`.
- **`AllProvidersFailedError`**: Thrown when every provider in the list fails.
  - `err.message`: One-line summary of all failures.
  - `err.attempts`: Full array of `ProviderAttempt` objects (`{ provider, error, status? }`).

```ts
import {
  ProviderError,
  AllProvidersFailedError,
} from "@yay1503/llm-fallback";

try {
  const res = await llm.chat({
    messages: [{ role: "user", content: "Hello" }],
  });
  console.log(res.content);
} catch (err) {
  if (err instanceof AllProvidersFailedError) {
    console.error("All providers failed:");
    for (const attempt of err.attempts) {
      console.error(`- ${attempt.provider} (${attempt.status ?? "network"}): ${attempt.error}`);
    }
  } else if (err instanceof ProviderError) {
    console.error(`Bad request rejected by ${err.provider} (${err.status}):${err.message}`);
  } else {
    throw err;
  }
}
```

---

## Compatible Providers

Any service that exposes an OpenAI-compatible `/chat/completions` endpoint works out of the box:

| Provider | Example `baseURL` | `apiKey` Required? |
| --- | --- | --- |
| **Ollama (Local)** | `http://localhost:11434/v1` | No |
| **LM Studio (Local)** | `http://localhost:1234/v1` | No |
| **Groq** | `https://api.groq.com/openai/v1` | Yes |
| **OpenAI** | `https://api.openai.com/v1` | Yes |
| **OpenRouter** | `https://openrouter.ai/api/v1` | Yes |
| **Together AI** | `https://api.together.xyz/v1` | Yes |

*(Trailing slashes on `baseURL` are stripped automatically.)*

---

## API Reference

### `createFallbackLLM(config: RouterConfig)`

Creates a router instance with a `.chat<T>(request: ChatRequest): Promise<ChatResponse<T>>` method. Throws an `Error` if `config.providers` is empty.

### `RouterConfig`

| Property | Type | Required | Description |
| --- | --- | --- | --- |
| `providers` | `ProviderConfig[]` | Yes | Ordered priority list of providers to attempt. |
| `onFallback` | `(event: FallbackEvent) => void` | No | Called right before switching from one provider to the next. |

### `ProviderConfig`

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `name` | `string` | — | Friendly label used in `providerUsed`, `attempts`, and `onFallback`. |
| `baseURL` | `string` | — | OpenAI-compatible API base URL. |
| `model` | `string` | — | Model identifier expected by the provider. |
| `apiKey` | `string` | `undefined` | Optional Bearer token (omit for local servers). |
| `timeoutMs` | `number` | `10000` | Request timeout in milliseconds. |

### `ChatRequest`

| Property | Type | Required | Description |
| --- | --- | --- | --- |
| `messages` | `ChatMessage[]` | Yes | Array of `{ role: "system" \| "user" \| "assistant", content: string }`. |
| `temperature` | `number` | No | Sampling temperature. |
| `maxTokens` | `number` | No | Maximum tokens to generate (mapped to `max_tokens`). |
| `json` | `boolean` | No | When `true`, extracts and parses JSON into `response.data`. |

### `ChatResponse<T unknown>`

| Property | Type | Description |
| --- | --- | --- |
| `content` | `string` | Raw text returned by the winning provider. |
| `data` | `T \| undefined` | Parsed JSON payload (only present when `json: true`). |
| `providerUsed` | `string` | `name` of the provider that succeeded. |
| `attempts` | `ProviderAttempt[]` | Receipts for any providers that failed before success. |

### `FallbackEvent`

| Property | Type | Description |
| --- | --- | --- |
| `from` | `string` | Name of the provider that just failed. |
| `to` | `string` | Name of the next provider being attempted. |
| `error` | `Error` | The error that triggered the fallback. |

### `ProviderAttempt`

| Property | Type | Description |
| --- | --- | --- |
| `provider` | `string` | Name of the failed provider. |
| `error` | `string` | Error message. |
| `status` | `number \| undefined` | HTTP status code, if applicable. |

---

## License

MIT