export interface KnowledgeEntry {
  id: string;
  category: 'technical' | 'product';
  question: string;
  answer: string;
  format: 'markdown' | 'text' | 'html' | 'json' | 'code';
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatContext {
  userId: string;
  channelId: string;
  threadTs?: string;
  conversationHistory: Message[];
}

export interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export interface ArnoldConfig {
  port: number;
  anthropicApiKey: string;
  slackBotToken: string;
  slackAppToken: string;
  slackSigningSecret: string;
  modelName?: string;
}
