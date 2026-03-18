import OpenAI from "openai";

export const ModelTier = {
  OPUS: "anthropic/claude-4-opus",
  SONNET: "anthropic/claude-4-sonnet",
} as const;

export type ModelTier = (typeof ModelTier)[keyof typeof ModelTier];

const deepinfra = new OpenAI({
  apiKey: process.env.DEEPINFRA_API_KEY,
  baseURL: "https://api.deepinfra.com/v1/openai",
});

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CompletionOptions {
  model?: ModelTier;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}

export interface CompletionResult {
  content: string;
  tokensUsed: {
    prompt: number;
    completion: number;
    total: number;
  };
  model: string;
}

export async function createCompletion(
  options: CompletionOptions
): Promise<CompletionResult> {
  const {
    model = ModelTier.SONNET,
    messages,
    temperature = 0.7,
    maxTokens = 4096,
    jsonMode = false,
  } = options;

  const response = await deepinfra.chat.completions.create({
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
    ...(jsonMode && { response_format: { type: "json_object" } }),
  });

  const choice = response.choices[0];

  return {
    content: choice.message.content || "",
    tokensUsed: {
      prompt: response.usage?.prompt_tokens || 0,
      completion: response.usage?.completion_tokens || 0,
      total: response.usage?.total_tokens || 0,
    },
    model,
  };
}

export async function createStreamingCompletion(
  options: CompletionOptions
): Promise<ReadableStream<string>> {
  const {
    model = ModelTier.SONNET,
    messages,
    temperature = 0.7,
    maxTokens = 4096,
  } = options;

  const stream = await deepinfra.chat.completions.create({
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
    stream: true,
  });

  return new ReadableStream<string>({
    async start(controller) {
      try {
        for await (const chunk of stream) {
          const content = chunk.choices[0]?.delta?.content;
          if (content) {
            controller.enqueue(content);
          }
        }
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });
}

export { deepinfra };
