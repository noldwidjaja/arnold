import { App, LogLevel } from '@slack/bolt';
import { ClaudeService } from './claudeService';
import { ChatContext, Message } from './types';

/**
 * Slack bot integration for Arnold
 * Handles incoming messages and responds using Claude
 */
export class ArnoldSlackBot {
  private app: App;
  private claudeService: ClaudeService;
  private conversationContexts: Map<string, ChatContext> = new Map();

  constructor(
    botToken: string,
    appToken: string,
    signingSecret: string,
    claudeService: ClaudeService
  ) {
    this.claudeService = claudeService;

    this.app = new App({
      token: botToken,
      appToken: appToken,
      signingSecret: signingSecret,
      socketMode: true,
      logLevel: LogLevel.INFO,
    });

    this.setupEventHandlers();
  }

  /**
   * Setup Slack event handlers
   */
  private setupEventHandlers(): void {
    // Handle app mentions (@arnold)
    this.app.event('app_mention', async ({ event, say }) => {
      try {
        if (!event.user) {
          console.error('Event missing user ID');
          return;
        }

        const userId = event.user;
        const channelId = event.channel;
        const threadTs = event.thread_ts || event.ts;
        const text = event.text.replace(/<@[A-Z0-9]+>/g, '').trim(); // Remove bot mention

        // Get or create conversation context
        const contextKey = `${userId}-${threadTs}`;
        const existingContext = this.conversationContexts.get(contextKey);

        const context: ChatContext = existingContext || {
          userId,
          channelId,
          threadTs,
          conversationHistory: [],
        };

        if (!existingContext) {
          this.conversationContexts.set(contextKey, context);
        }

        // Add user message to history
        context.conversationHistory.push({
          role: 'user',
          content: text,
          timestamp: new Date(),
        });

        // Generate response using Claude
        const response = await this.claudeService.generateResponse(
          text,
          context.conversationHistory
        );

        // Add assistant response to history
        context.conversationHistory.push({
          role: 'assistant',
          content: response,
          timestamp: new Date(),
        });

        // Keep only last 10 messages to manage memory
        if (context.conversationHistory.length > 10) {
          context.conversationHistory = context.conversationHistory.slice(-10);
        }

        await say({
          text: response,
          thread_ts: threadTs,
        });
      } catch (error) {
        console.error('Error handling app mention:', error);
        await say({
          text: "Sorry, I encountered an error processing your message. Please try again.",
          thread_ts: event.thread_ts || event.ts,
        });
      }
    });

    // Handle direct messages
    this.app.event('message', async ({ event, say }) => {
      // Ignore bot messages and threaded replies to avoid loops
      if ('subtype' in event || 'bot_id' in event || 'thread_ts' in event) {
        return;
      }

      // Type guard to ensure we have the required properties
      if (!('user' in event) || !('text' in event)) {
        return;
      }

      // Type assertion after validation
      const messageEvent = event as { user: string; text: string; channel: string };

      if (!messageEvent.user || !messageEvent.text) {
        return;
      }

      try {
        const userId = messageEvent.user;
        const channelId = messageEvent.channel;
        const text = messageEvent.text;

        // Create context for DM
        const contextKey = `${userId}-dm-${channelId}`;
        const existingContext = this.conversationContexts.get(contextKey);

        const context: ChatContext = existingContext || {
          userId,
          channelId,
          conversationHistory: [],
        };

        if (!existingContext) {
          this.conversationContexts.set(contextKey, context);
        }

        // Add user message to history
        context.conversationHistory.push({
          role: 'user',
          content: text,
          timestamp: new Date(),
        });

        // Generate response using Claude
        const response = await this.claudeService.generateResponse(
          text,
          context.conversationHistory
        );

        // Add assistant response to history
        context.conversationHistory.push({
          role: 'assistant',
          content: response,
          timestamp: new Date(),
        });

        // Keep only last 10 messages
        if (context.conversationHistory.length > 10) {
          context.conversationHistory = context.conversationHistory.slice(-10);
        }

        await say(response);
      } catch (error) {
        console.error('Error handling direct message:', error);
        await say("Sorry, I encountered an error processing your message. Please try again.");
      }
    });
  }

  /**
   * Start the Slack bot
   */
  async start(): Promise<void> {
    await this.app.start();
    console.log('⚡️ Arnold Slack bot is running!');
  }

  /**
   * Stop the Slack bot
   */
  async stop(): Promise<void> {
    await this.app.stop();
    console.log('Arnold Slack bot stopped');
  }

  /**
   * Clear conversation context for a user/thread
   */
  clearContext(userId: string, threadTs?: string): void {
    const contextKey = threadTs ? `${userId}-${threadTs}` : `${userId}-dm`;
    this.conversationContexts.delete(contextKey);
  }

  /**
   * Get the Slack app instance
   */
  getApp(): App {
    return this.app;
  }
}
