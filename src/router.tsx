import type {
  routerConfig,
  chatRequest,
  chatResponse,
  ProviderAttempt,
} from "./types";
import { ProviderError, AllProvidersFailedError } from "./errors";
import { callProvider } from "./adapter";
import { extractJSON } from "./json";

export function createFallbackLLM(config: routerConfig) {
  // 1. Validate the setup upfront
  if (!config.providers || config.providers.length === 0) {
    throw new Error("createFallbackLLM requires at least one provider.");
  }

  return {
    async chat<T = unknown>(request: chatRequest): Promise<chatResponse<T>> {
      // 2. Track failed attempts for this request
      const attempts: ProviderAttempt[] = [];

      for (let i = 0; i < config.providers.length; i++) {
        const provider = config.providers[i];

        try {
          // 3. Try the current provider
          const content = await callProvider(provider, request);
          const data = request.json ? extractJSON<T>(content) : undefined;

          return {
            content,
            providerUsed: provider.name,
            data,
            attempts,
          };
        } catch (error) {
          // 4. Stop immediately on 400 Bad Request
          if (error instanceof ProviderError && error.status === 400) {
            throw error;
          }

          const err = error instanceof Error ? error : new Error(String(error));
          const status =
            error instanceof ProviderError ? error.status : undefined;

          attempts.push({
            provider: provider.name,
            error: err.message,
            status,
          });

          const nextProvider = config.providers[i + 1];
          if (nextProvider && config.onFallback) {
            config.onFallback({
              from: provider.name,
              to: nextProvider.name,
              error: err,
            });
          }
        }
      }

      // 5. Every provider failed
      throw new AllProvidersFailedError(attempts);
    },
  };
}