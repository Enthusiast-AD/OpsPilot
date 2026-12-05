import OpenAI from "openai";

let openaiClient: OpenAI | null = null;

/**
 * Lazily creates the OpenAI client so the API server can boot without an
 * OPENAI_API_KEY configured. AI features throw a descriptive error only when
 * they are actually invoked.
 */
export function getOpenAI(): OpenAI {
    if (!openaiClient) {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) {
            throw new Error(
                "OPENAI_API_KEY is not set. Add it to your environment to use AI features."
            );
        }
        openaiClient = new OpenAI({ apiKey });
    }
    return openaiClient;
}
