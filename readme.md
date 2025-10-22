# Arnold - AI Knowledge Assistant

Arnold is an AI-powered chatbot that serves as your digital substitute, answering technical and product knowledge questions using Claude AI. It integrates seamlessly with Slack and provides a RESTful API for knowledge management.

## Features

- **Slack Integration**: Respond to mentions and direct messages in Slack
- **Claude AI Powered**: Uses Anthropic's Claude for intelligent responses
- **Knowledge Management**: RESTful API to add, update, and manage your knowledge base
- **Conversation Context**: Maintains conversation history for contextual responses
- **Express HTTP Server**: Clean API endpoints for programmatic access
- **TypeScript**: Fully typed codebase for better development experience

## Architecture

```mermaid
graph TB
    subgraph "Arnold System"
        A[Slack Bot] -->|Messages| B[Arnold Server]
        C[HTTP API Client] -->|REST Calls| B
        B -->|Query| D[Claude AI Service]
        B -->|Read/Write| E[Knowledge Store]
        D -->|Context| E
    end

    F[User] -->|@mention/DM| A
    G[Developer] -->|API Calls| C

    style B fill:#4A90E2
    style D fill:#FF6B6B
    style E fill:#4ECDC4
```

## System Flow

```mermaid
sequenceDiagram
    participant User
    participant Slack
    participant Arnold
    participant Claude
    participant Knowledge

    User->>Slack: @arnold What is our API rate limit?
    Slack->>Arnold: app_mention event
    Arnold->>Knowledge: Retrieve relevant knowledge
    Knowledge-->>Arnold: Technical/Product knowledge
    Arnold->>Claude: Generate response with context
    Claude-->>Arnold: AI response
    Arnold->>Slack: Send reply in thread
    Slack-->>User: Display answer
```

## Project Structure

```
arnold/
├── src/
│   ├── api/
│   │   └── knowledgeRoutes.ts    # Knowledge management endpoints
│   ├── claudeService.ts           # Claude AI integration
│   ├── knowledgeStore.ts          # In-memory knowledge storage
│   ├── slackBot.ts                # Slack bot integration
│   ├── server.ts                  # Express server and main entry
│   └── types.ts                   # TypeScript type definitions
├── .env.example                   # Environment variable template
├── .gitignore                     # Git ignore rules
├── package.json                   # Project dependencies
├── tsconfig.json                  # TypeScript configuration
└── readme.md                      # This file
```

## Installation

### Prerequisites

- Node.js 18+
- npm or yarn
- Anthropic API key
- Slack workspace (optional, for Slack integration)

### Steps

1. Clone the repository:
```bash
git clone <repository-url>
cd arnold
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
```bash
cp .env.example .env
# Edit .env and add your credentials
```

4. Build the project:
```bash
npm run build
```

## Configuration

Create a `.env` file with the following variables:

```env
# Required
ANTHROPIC_API_KEY=your_anthropic_api_key_here

# Optional
PORT=3000
CLAUDE_MODEL_NAME=claude-3-5-sonnet-20241022

# Slack (only if using Slack integration)
SLACK_BOT_TOKEN=xoxb-your-bot-token
SLACK_APP_TOKEN=xapp-your-app-token
SLACK_SIGNING_SECRET=your-signing-secret
```

## Usage

### Development Mode

Run the server with hot-reload:
```bash
npm run dev
```

### Production Mode

Build and run:
```bash
npm run build
npm start
```

### Testing the API

Once running, visit `http://localhost:3000` to see available endpoints.

## API Endpoints

### Health Check

```bash
GET /health
```

Returns service health status.

### Chat Endpoint

```bash
POST /api/chat
Content-Type: application/json

{
  "message": "What is your API documentation?",
  "conversationHistory": []
}
```

Response:
```json
{
  "success": true,
  "response": "Based on my knowledge...",
  "timestamp": "2025-10-16T..."
}
```

### Knowledge Management

#### List All Knowledge

```bash
GET /api/knowledge
```

#### Get Knowledge by ID

```bash
GET /api/knowledge/:id
```

#### Get Knowledge by Category

```bash
GET /api/knowledge/category/:category
# category: "technical" or "product"
```

#### Create Knowledge Entry

```bash
POST /api/knowledge
Content-Type: application/json

{
  "category": "technical",
  "question": "What is our API rate limit?",
  "answer": "Our API has a rate limit of 1000 requests per hour per API key.",
  "tags": ["api", "rate-limit", "infrastructure"]
}
```

#### Update Knowledge Entry

```bash
PUT /api/knowledge/:id
Content-Type: application/json

{
  "answer": "Updated answer here..."
}
```

#### Delete Knowledge Entry

```bash
DELETE /api/knowledge/:id
```

#### Search by Tags

```bash
POST /api/knowledge/search/tags
Content-Type: application/json

{
  "tags": ["api", "authentication"]
}
```

## Slack Setup

To enable Slack integration:

1. Create a new Slack app at https://api.slack.com/apps
2. Enable Socket Mode and generate an App Token
3. Add the following bot token scopes:
   - `app_mentions:read`
   - `chat:write`
   - `im:history`
   - `im:read`
   - `im:write`
4. Subscribe to bot events:
   - `app_mention`
   - `message.im`
5. Install the app to your workspace
6. Copy the Bot Token, App Token, and Signing Secret to your `.env` file

## Usage Examples

### Adding Knowledge via API

```bash
curl -X POST http://localhost:3000/api/knowledge \
  -H "Content-Type: application/json" \
  -d '{
    "category": "product",
    "question": "What are the key features of our product?",
    "answer": "Our product offers real-time collaboration, advanced analytics, and seamless integrations.",
    "tags": ["product", "features"]
  }'
```

### Chatting via API

```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Tell me about our product features"
  }'
```

### Using in Slack

Simply mention Arnold in any channel or send a direct message:

```
@arnold What is our API rate limit?
```

Arnold will respond with information from the knowledge base.

## Development

### Building

```bash
npm run build
```

This compiles TypeScript to JavaScript in the `dist/` directory.

### Cleaning

```bash
npm run clean
```

Removes the `dist/` directory.

## Technology Stack

- **Runtime**: Node.js with TypeScript
- **Web Framework**: Express.js
- **AI**: Anthropic Claude SDK
- **Messaging**: Slack Bolt SDK
- **Development**: ts-node, nodemon

## Future Enhancements

- [ ] Persistent database integration (PostgreSQL/MongoDB)
- [ ] Vector search for semantic knowledge retrieval
- [ ] Multi-user authentication and authorization
- [ ] Knowledge entry versioning
- [ ] Analytics and usage tracking
- [ ] Discord integration
- [ ] Web UI for knowledge management
- [ ] Export/import knowledge base

## Knowledge Management Flow

```mermaid
graph LR
    A[Developer] -->|POST /api/knowledge| B[Arnold API]
    B -->|Store| C[Knowledge Store]
    D[Slack User] -->|Ask Question| E[Slack Bot]
    E -->|Retrieve Context| C
    C -->|Knowledge Base| F[Claude AI]
    F -->|Generate Answer| E
    E -->|Reply| D

    style C fill:#4ECDC4
    style F fill:#FF6B6B
    style B fill:#4A90E2
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

ISC

## Support

For issues and questions, please open an issue on GitHub.

---

Built with Claude AI by Anthropic