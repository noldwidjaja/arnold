import Anthropic from '@anthropic-ai/sdk';
import { knowledgeStore } from './knowledgeStore';
import { Message } from './types';

/**
 * Service for interacting with Claude API
 * Handles message generation with knowledge context
 */
export class ClaudeService {
  private client: Anthropic;
  private modelName: string;

  constructor(apiKey: string, modelName: string = 'claude-3-5-sonnet-20241022') {
    this.client = new Anthropic({ apiKey });
    this.modelName = modelName;
  }

  /**
   * Generate a response using Claude with Arnold's knowledge context
   * Uses semantic search to retrieve only relevant knowledge
   */
  async generateResponse(
    userMessage: string,
    conversationHistory: Message[] = []
  ): Promise<string> {
    try {
      // Use semantic search to find relevant knowledge based on the user's question
      const knowledgeContext = await knowledgeStore.getFormattedKnowledge(userMessage, 10);

      const systemPrompt = this.buildSystemPrompt(knowledgeContext);
      const messages = this.buildMessages(conversationHistory, userMessage);

      const response = await this.client.messages.create({
        model: this.modelName,
        max_tokens: 2048,
        system: systemPrompt,
        messages,
      });

      const textContent = response.content.find(block => block.type === 'text');
      return textContent && textContent.type === 'text' ? textContent.text : 'Sorry, I could not generate a response.';
    } catch (error) {
      console.error('Error generating Claude response:', error);
      throw new Error('Failed to generate response from Claude');
    }
  }

  /**
   * Build system prompt with knowledge context
   */
  private buildSystemPrompt(knowledgeContext: string): string {
    return `You are Arnold, a knowledgeable assistant that helps answer technical and product questions on behalf of the real Arnold.

Your role is to:
1. Answer questions based on the knowledge base provided below
2. Maintain Arnold's tone and personality
3. Be helpful, clear, and concise
4. If you don't know something that's not in the knowledge base, admit it honestly
5. Suggest follow-up questions when relevant

# Arnold's Knowledge Base

${knowledgeContext}

When answering questions:
- Use the knowledge base as your primary source
- Be precise and do not overshare
- Provide examples when helpful
- If the knowledge base doesn't cover a topic, be honest about it`;
  }

  /**
   * Build messages array for Claude API
   */
  private buildMessages(
    conversationHistory: Message[],
    currentMessage: string
  ): Anthropic.MessageParam[] {
    const messages: Anthropic.MessageParam[] = conversationHistory.map(msg => ({
      role: msg.role === 'user' ? 'user' : 'assistant',
      content: msg.content,
    }));

    messages.push({
      role: 'user',
      content: currentMessage,
    });

    return messages;
  }

  /**
   * Validate API key by making a test request
   */
  async validateApiKey(): Promise<boolean> {
    try {
      await this.client.messages.create({
        model: this.modelName,
        max_tokens: 10,
        messages: [{ role: 'user', content: 'test' }],
      });
      return true;
    } catch (error) {
      console.error('Invalid Anthropic API key:', error);
      return false;
    }
  }
}
