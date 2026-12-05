export type messageRole = "system" | "user" | "assistant"

export interface chatMessage {
    role : messageRole
    content : string
}

export interface chatRequest {
    messages : chatMessage[],

    // Optional parameters
    temperature? : number,
    maxTokens? : number,
    json? : boolean,
}

export interface providerConfig {

    name : string,
    modelName : string,
    baseUrl? : string,
    apiKey? : string,
    timeoutMs? : number,
}

export interface ProviderAttempt {
    provider : string,
    status : number,
    error? : string,
}

export interface chatResponse<T = unknown> {
    content : string,

    data? : T,

    providerUsed : string,
    attempts : ProviderAttempt[],
}

export interface fallbackEvent {
    from: string,
    to: string,
    error: string,
}

export interface routerConfig {
    providers : providerConfig[],   
    onFallback? : (event : fallbackEvent) => void,
}   