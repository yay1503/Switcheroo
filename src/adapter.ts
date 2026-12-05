import { ProviderError } from './errors';
import type { providerConfig, chatRequest } from './types';

export async function callProvider(
    provider: providerConfig,
    request: chatRequest
) : Promise<string> {
    const cleanBaseURL = provider.baseURL.replace(/\/+$/, "");
    const url = `${cleanBaseURL}/chat/completions`;

    const headers: Record<string, string> = {
        "Content-Type": "application/json",
    }

    if (provider.apiKey) {
        headers["Authorization"] = `Bearer ${provider.apiKey}`;
    }

    const timeoutMs = provider.timeoutMs ?? 10000; // Default timeout of 10 seconds

    const body = {
        model: provider.model,
        messages: request.messages,
        temperature: request.temperature,
        max_tokens: request.maxTokens,
    }

    let response: Response;

    try{
        response = await fetch(url,{
            method: "POST",
            headers,
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(timeoutMs),
        });         
    } catch (error) {
        if (error instanceof Error && error.name === "TimeoutError") {
            throw new ProviderError(
                provider.name,
                `Request timed out after ${timeoutMs} ms`,
                { isTimeout: true }
            );
        }

        const msg = error instanceof Error ? error.message : String(error);
        throw new ProviderError(
            provider.name,
            `Request failed: ${msg}`,
        );
    }

    if (!response.ok) {
        throw new ProviderError(
            provider.name,
            `Request failed with status ${response.status}`,
            { status: response.status }
        );
    }

    const data = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
      };
    }>;
    };

    const content = data.choices?.[0]?.message?.content;

    if (!content) {
    throw new ProviderError(
      provider.name,
      "Provider returned an empty or invalid response"
        );
    }

    return content;
} 
