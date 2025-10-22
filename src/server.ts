import express, { Request, Response, Application } from 'express';
import dotenv from 'dotenv';
import { ClaudeService } from './claudeService';
import { ArnoldSlackBot } from './slackBot';
import knowledgeRoutes from './api/knowledgeRoutes';
import { ArnoldConfig } from './types';
import { knowledgeStore } from './knowledgeStore';

dotenv.config();

/**
 * Main Arnold server
 * Integrates Express HTTP server with Slack bot and Claude AI
 */
export class ArnoldServer {
  private app: Application;
  private claudeService: ClaudeService;
  private slackBot?: ArnoldSlackBot;
  private config: ArnoldConfig;

  constructor(config: ArnoldConfig) {
    this.config = config;
    this.app = express();
    this.claudeService = new ClaudeService(config.anthropicApiKey, config.modelName);

    this.setupMiddleware();
    this.setupRoutes();
  }

  /**
   * Setup Express middleware
   */
  private setupMiddleware(): void {
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));

    // CORS middleware
    this.app.use((_req: Request, res: Response, next) => {
      res.header('Access-Control-Allow-Origin', '*');
      res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
      res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      next();
    });
  }

  /**
   * Setup API routes
   */
  private setupRoutes(): void {
    // Health check endpoint
    this.app.get('/health', (_req: Request, res: Response) => {
      res.json({
        status: 'healthy',
        service: 'arnold',
        timestamp: new Date().toISOString(),
      });
    });

    // Knowledge API routes
    this.app.use('/api/knowledge', knowledgeRoutes);

    // Chat endpoint for direct API access
    this.app.post('/api/chat', async (req: Request, res: Response) => {
      try {
        const { message, conversationHistory } = req.body;

        if (!message) {
          return res.status(400).json({
            success: false,
            error: 'Message is required',
          });
        }

        const response = await this.claudeService.generateResponse(
          message,
          conversationHistory || []
        );

        res.json({
          success: true,
          response,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        console.error('Error in chat endpoint:', error);
        res.status(500).json({
          success: false,
          error: 'Failed to generate response',
        });
      }
    });

    // Root endpoint
    this.app.get('/', (_req: Request, res: Response) => {
      res.json({
        service: 'Arnold - AI Knowledge Assistant',
        version: '1.0.0',
        features: {
          vectorSearch: 'Powered by ChromaDB',
          ai: 'Claude AI with semantic knowledge retrieval',
        },
        endpoints: {
          health: 'GET /health',
          chat: 'POST /api/chat',
          knowledge: {
            list: 'GET /api/knowledge',
            get: 'GET /api/knowledge/:id',
            create: 'POST /api/knowledge',
            update: 'PUT /api/knowledge/:id',
            delete: 'DELETE /api/knowledge/:id',
            byCategory: 'GET /api/knowledge/category/:category',
            searchByTags: 'POST /api/knowledge/search/tags',
            semanticSearch: 'POST /api/knowledge/search/semantic',
          },
        },
      });
    });

    // 404 handler
    this.app.use((_req: Request, res: Response) => {
      res.status(404).json({
        success: false,
        error: 'Endpoint not found',
      });
    });
  }

  /**
   * Initialize and start the Slack bot
   */
  async startSlackBot(): Promise<void> {
    if (!this.config.slackBotToken || !this.config.slackAppToken || !this.config.slackSigningSecret) {
      console.warn('⚠️  Slack credentials not provided. Slack bot will not start.');
      return;
    }

    try {
      this.slackBot = new ArnoldSlackBot(
        this.config.slackBotToken,
        this.config.slackAppToken,
        this.config.slackSigningSecret,
        this.claudeService
      );

      await this.slackBot.start();
      console.log('✅ Slack bot started successfully');
    } catch (error) {
      console.error('❌ Failed to start Slack bot:', error);
      throw error;
    }
  }

  /**
   * Start the Express server
   */
  async start(): Promise<void> {
    try {
      // Initialize ChromaDB
      console.log('🗄️  Initializing ChromaDB knowledge store...');
      await knowledgeStore.initialize();

      // Validate Anthropic API key
      console.log('🔑 Validating Anthropic API key...');
      const isValidKey = await this.claudeService.validateApiKey();
      if (!isValidKey) {
        throw new Error('Invalid Anthropic API key');
      }
      console.log('✅ Anthropic API key validated');

      // Start HTTP server
      this.app.listen(this.config.port, () => {
        console.log(`\n🚀 Arnold HTTP server is running on port ${this.config.port}`);
        console.log(`📋 API Documentation: http://localhost:${this.config.port}/`);
        console.log(`❤️  Health Check: http://localhost:${this.config.port}/health\n`);
      });

      // Start Slack bot if credentials are provided
      // await this.startSlackBot();

      console.log('✨ Arnold is ready to help!\n');
    } catch (error) {
      console.error('❌ Failed to start Arnold server:', error);
      throw error;
    }
  }

  /**
   * Get the Express app instance
   */
  getApp(): Application {
    return this.app;
  }

  /**
   * Get the Claude service instance
   */
  getClaudeService(): ClaudeService {
    return this.claudeService;
  }

  /**
   * Get the Slack bot instance
   */
  getSlackBot(): ArnoldSlackBot | undefined {
    return this.slackBot;
  }
}

/**
 * Load configuration from environment variables
 */
function loadConfig(): ArnoldConfig {
  const requiredEnvVars = ['ANTHROPIC_API_KEY'];
  const missing = requiredEnvVars.filter(varName => !process.env[varName]);

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  const config: ArnoldConfig = {
    port: parseInt(process.env.PORT || '3000', 10),
    anthropicApiKey: process.env.ANTHROPIC_API_KEY!,
    slackBotToken: process.env.SLACK_BOT_TOKEN || '',
    slackAppToken: process.env.SLACK_APP_TOKEN || '',
    slackSigningSecret: process.env.SLACK_SIGNING_SECRET || '',
  };

  if (process.env.CLAUDE_MODEL_NAME) {
    config.modelName = process.env.CLAUDE_MODEL_NAME;
  }

  return config;
}

// Start the server if this file is run directly
if (require.main === module) {
  try {
    const config = loadConfig();
    const server = new ArnoldServer(config);
    server.start();
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

export { loadConfig };
