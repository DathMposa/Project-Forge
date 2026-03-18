import {
  createCompletion,
  createStreamingCompletion,
  ModelTier,
  type ChatMessage,
  type CompletionResult,
} from "@/lib/deepinfra/client";
import type { AgentRole, ProjectPhase } from "@/types/database";

export interface AgentConfig {
  role: AgentRole;
  phase: ProjectPhase;
  systemPrompt: string;
  model?: ModelTier;
  temperature?: number;
  maxTokens?: number;
}

export interface AgentContext {
  projectId: string;
  projectName: string;
  projectDescription?: string;
  industry?: string;
  projectType?: string;
  previousArtifacts?: Record<string, unknown>;
  conversationHistory?: ChatMessage[];
}

export interface AgentResponse {
  content: string;
  formattedBrief?: string;
  structuredData?: Record<string, unknown>;
  artifacts?: Record<string, unknown>[];
  followUpQuestions?: string[];
  confidenceScore?: number;
  tokensUsed: {
    prompt: number;
    completion: number;
    total: number;
  };
  model: string;
}

export abstract class BaseAgent {
  protected config: AgentConfig;
  protected conversationHistory: ChatMessage[] = [];

  constructor(config: AgentConfig) {
    this.config = config;
  }

  get role(): AgentRole {
    return this.config.role;
  }

  get phase(): ProjectPhase {
    return this.config.phase;
  }

  protected buildSystemPrompt(context: AgentContext): string {
    return `${this.config.systemPrompt}

PROJECT CONTEXT:
- Project Name: ${context.projectName}
- Industry: ${context.industry || "Not specified"}
- Project Type: ${context.projectType || "Not specified"}
- Description: ${context.projectDescription || "Not provided"}

${
  context.previousArtifacts
    ? `PREVIOUS ARTIFACTS:\n${JSON.stringify(context.previousArtifacts, null, 2)}`
    : ""
}

INSTRUCTIONS:
- Provide structured, actionable outputs
- Tag items needing human clarification with [ACTION_REQUIRED]
- Include a confidence score (0-100) for each major output section
- Be specific and avoid vague language
- Reference project context in your analysis`;
  }

  async execute(
    context: AgentContext,
    userMessage: string
  ): Promise<AgentResponse> {
    const systemPrompt = this.buildSystemPrompt(context);

    this.conversationHistory = context.conversationHistory || [];

    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      ...this.conversationHistory,
      { role: "user", content: userMessage },
    ];

    const result: CompletionResult = await createCompletion({
      model: this.config.model || ModelTier.SONNET,
      messages,
      temperature: this.config.temperature ?? 0.7,
      maxTokens: this.config.maxTokens ?? 4096,
    });

    this.conversationHistory.push(
      { role: "user", content: userMessage },
      { role: "assistant", content: result.content }
    );

    return this.parseResponse(result);
  }

  async executeWithJson(
    context: AgentContext,
    userMessage: string
  ): Promise<AgentResponse> {
    const systemPrompt = this.buildSystemPrompt(context);

    this.conversationHistory = context.conversationHistory || [];

    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      ...this.conversationHistory,
      { role: "user", content: userMessage },
    ];

    const result: CompletionResult = await createCompletion({
      model: this.config.model || ModelTier.SONNET,
      messages,
      temperature: this.config.temperature ?? 0.7,
      maxTokens: this.config.maxTokens ?? 4096,
      jsonMode: true,
    });

    this.conversationHistory.push(
      { role: "user", content: userMessage },
      { role: "assistant", content: result.content }
    );

    return this.parseJsonResponse(result);
  }

  async stream(
    context: AgentContext,
    userMessage: string
  ): Promise<ReadableStream<string>> {
    const systemPrompt = this.buildSystemPrompt(context);

    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      ...(context.conversationHistory || []),
      { role: "user", content: userMessage },
    ];

    return createStreamingCompletion({
      model: this.config.model || ModelTier.SONNET,
      messages,
      temperature: this.config.temperature ?? 0.7,
      maxTokens: this.config.maxTokens ?? 4096,
    });
  }

  getConversationHistory(): ChatMessage[] {
    return [...this.conversationHistory];
  }

  resetConversation(): void {
    this.conversationHistory = [];
  }

  protected parseResponse(result: CompletionResult): AgentResponse {
    return {
      content: result.content,
      tokensUsed: result.tokensUsed,
      model: result.model,
    };
  }

  protected parseJsonResponse(result: CompletionResult): AgentResponse {
    try {
      const parsed = JSON.parse(result.content);

      // If the response contains a formattedBrief, use it as the display content
      const displayContent = parsed.formattedBrief || result.content;

      return {
        content: displayContent,
        formattedBrief: parsed.formattedBrief || undefined,
        structuredData: parsed.projectBrief || parsed.srs || undefined,
        artifacts: parsed.artifacts || [],
        followUpQuestions: parsed.followUpQuestions || [],
        confidenceScore: parsed.confidenceScore,
        tokensUsed: result.tokensUsed,
        model: result.model,
      };
    } catch {
      return this.parseResponse(result);
    }
  }
}
