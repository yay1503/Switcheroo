import {ProviderAttempt} from "./types"

export class ProviderError extends Error {
    public readonly provider : string
    public readonly status? : number
    public readonly isTimeout : boolean

    constructor(
        provider : string,
        message : string,
        options? : {
            status? : number,
            isTimeout? : boolean,
        }
    ) {
        super(message)
        this.provider = provider
        this.status = options?.status
        this.isTimeout = options?.isTimeout ?? false
    }

}

export class AllProvidersFailedError extends Error {
  public readonly attempts: ProviderAttempt[];

  constructor(attempts: ProviderAttempt[]) {
    const summary = attempts
      .map((a) => `${a.provider}: ${a.error}`)
      .join(" | ");
    super(`All LLM providers failed -> ${summary}`);
    this.name = "AllProvidersFailedError";
    this.attempts = attempts;
  }
}