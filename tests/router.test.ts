import { describe, it, expect, vi, afterEach } from "vitest";
import {
  createFallbackLLM,
  ProviderError,
  AllProvidersFailedError,
} from "../src/index";


function mockResponse(content: string, status = 200) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
    }),
    { status, headers: { "Content-Type": "application/json" } }
  );
}

const providers = [
  { name: "local-ollama", baseURL: "http://localhost:11434/v1", model: "llama3.1" },
  { name: "groq", baseURL: "https://api.groq.com/openai/v1", model: "llama-3.3", apiKey: "test-key" },
];

describe("createFallbackLLM", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses the first provider when it succeeds", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(mockResponse("Hello from Ollama"));
    vi.stubGlobal("fetch", fetchMock);

    const llm = createFallbackLLM({ providers });
    const res = await llm.chat({ messages: [{ role: "user", content: "Hi" }] });

    expect(res.content).toBe("Hello from Ollama");
    expect(res.providerUsed).toBe("local-ollama");
    expect(res.attempts).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to the second provider when the first fails", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("ECONNREFUSED"))
      .mockResolvedValueOnce(mockResponse("Hello from Groq"));
    vi.stubGlobal("fetch", fetchMock);

    const onFallback = vi.fn();
    const llm = createFallbackLLM({ providers, onFallback });
    const res = await llm.chat({ messages: [{ role: "user", content: "Hi" }] });

    expect(res.content).toBe("Hello from Groq");
    expect(res.providerUsed).toBe("groq");
    expect(res.attempts).toHaveLength(1);
    expect(onFallback).toHaveBeenCalledWith(
      expect.objectContaining({ from: "local-ollama", to: "groq" })
    );
  });

  it("stops immediately on a 400 Bad Request without falling back", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("Bad prompt", { status: 400 }));
    vi.stubGlobal("fetch", fetchMock);

    const llm = createFallbackLLM({ providers });

    await expect(
      llm.chat({ messages: [{ role: "user", content: "Hi" }] })
    ).rejects.toThrow(ProviderError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("extracts JSON wrapped in markdown fences when json: true", async () => {
    const messyReply = 'Sure! Here you go:\n```json\n{"colors": ["red", "blue"]}\n```';
    const fetchMock = vi.fn().mockResolvedValueOnce(mockResponse(messyReply));
    vi.stubGlobal("fetch", fetchMock);

    const llm = createFallbackLLM({ providers });
    const res = await llm.chat<{ colors: string[] }>({
      messages: [{ role: "user", content: "Give me colors" }],
      json: true,
    });

    expect(res.data).toEqual({ colors: ["red", "blue"] });
  });

  it("throws AllProvidersFailedError when every provider fails", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("Ollama down"))
      .mockResolvedValueOnce(new Response("Rate limited", { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);

    const llm = createFallbackLLM({ providers });

    await expect(
      llm.chat({ messages: [{ role: "user", content: "Hi" }] })
    ).rejects.toThrow(AllProvidersFailedError);
  });
});