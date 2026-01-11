# Amigo

Learn conversational Mexican Spanish through personalized training sprints.

Amigo creates time-boxed training sessions focused on specific real-world situations you're preparing for - ordering at a restaurant, meeting someone's parents, traveling in Mexico. The system uses spaced repetition to adapt to your learning pace.

## Features

- **Personalized sprints**: Training focused on your specific situations
- **Cards + Conversations**: Drill vocabulary and practice realistic dialogue
- **Spaced repetition**: SM-2 algorithm adapts to your memory patterns
- **Audio pronunciation**: ElevenLabs generates native Mexican Spanish audio
- **Mobile-friendly**: Swipe-based review and chat-style conversation practice
- **Claude-powered**: Interactive scenario practice with real-time conversation

## Requirements

- Bun runtime
- Claude API key (for interactive scenarios)
- ElevenLabs API key (optional, for audio)

## Quick Start

```bash
# Clone and install
git clone <repo>
cd amigo
bun install

# Set up API keys
bun run packages/cli/src/index.ts config set claudeApiKey sk-ant-...
bun run packages/cli/src/index.ts config set elevenLabsApiKey ...  # optional

# Start the server
bun run packages/cli/src/index.ts server &

# Start the web app
bun run dev:web

# Create your first sprint (see Skills section below)
```

## CLI Commands

### Status & Review

```bash
amigo status              # Show learning status, streak, and due items
amigo review              # Get review URL to open on your phone
```

### Sprint Management

```bash
amigo sprint create "Name" --duration 7   # Create a 7-day sprint
amigo sprint list [--active|--completed]  # List sprints
amigo sprint show <id>                    # Show sprint details
amigo sprint complete <id>                # Mark sprint complete
```

### Card Management

```bash
amigo cards list [--due|--status <s>|--sprint <id>]  # List cards
echo '[...]' | amigo cards add [--sprint <id>]       # Add cards from JSON
```

### Conversation Management

```bash
amigo convo list [--due|--sprint <id>]    # List conversations
amigo convo show <id>                      # Show conversation details

# Add conversations from JSON (use heredoc for complex JSON)
cat << 'EOF' | amigo convo add --sprint <id>
[{
  "name": "Ordering drinks",
  "context": "At the counter",
  "turns": [
    { "speaker": "them", "prompt": "Hola! Que le doy?" },
    { "speaker": "you", "prompt": "Order a drink", "expectedResponse": "Un agua fresca, por favor" }
  ]
}]
EOF
```

### Interactive Practice

```bash
amigo scenario "ordering at a taqueria"     # Start interactive practice
amigo scenario "meeting parents" --sprint <id>  # Use sprint vocabulary
```

### Server

```bash
amigo server [-p <port>]  # Start API server (default port 3000)
```

### Configuration

```bash
amigo config show         # View all settings
amigo config set KEY VAL  # Set a value
```

## Configuration Options

| Key | Description | Default |
|-----|-------------|---------|
| `claudeApiKey` | Claude API key (for scenarios) | - |
| `elevenLabsApiKey` | ElevenLabs API key (for audio) | - |
| `serverPort` | API server port | `3000` |
| `newCardsPerDay` | Max new cards per day | `10` |
| `reviewsPerSession` | Cards per review session | `10` |

## Skills (Claude Code Integration)

The primary way to create content is through the **amigo skill** in Claude Code. Ask Claude to help you learn Spanish for any situation:

- "Train me to order at Los Mangos" (with menu link)
- "Help me practice meeting my girlfriend's parents"
- "I'm traveling to Mexico City next week"

Claude will:
1. Understand your specific situation
2. Create a sprint with appropriate duration
3. Generate production cards (what you say) and comprehension cards (what you'll hear)
4. Generate conversation challenges for realistic practice
5. Add everything to your sprint

See `~/.claude/skills/amigo.md` for the full skill implementation.

## Project Structure

```
packages/
  shared/   # Types, database, SR algorithm
  daemon/   # API server, scheduler, audio generation
  web/      # React review app (cards + conversations)
  cli/      # Command-line interface
```

## How It Works

1. **Create Sprint**: Define a situation you're preparing for
2. **Generate Content**: Claude creates cards and conversations
3. **Review Cards**: Swipe-based mobile interface for vocabulary
4. **Practice Conversations**: Chat-style dialogue with expected responses
5. **Spaced Repetition**: Algorithm schedules reviews based on performance
6. **Interactive Scenarios**: Real-time Claude conversation practice

## Card Types

- **Production**: You produce Spanish (shown English, answer in Spanish)
- **Comprehension**: You understand Spanish (shown Spanish, answer in English)

## Conversation Format

Conversations are multi-turn dialogues:
- **"them" turns**: What the other person says (in Spanish)
- **"you" turns**: Prompt in English, you respond in Spanish

Reviewed as a single unit - complete the whole conversation, then grade overall.

## Development

```bash
# Start API server in dev mode
bun run dev

# Start web app
bun run dev:web

# Build all packages
bun run build

# Run both server and web (background the server)
bun run packages/cli/src/index.ts server &
bun run dev:web
```

## Data Storage

All data is stored in `~/.amigo/`:

- `amigo.db` - SQLite database (cards, conversations, sprints, sessions, config)
- `audio/` - Generated audio files

## License

MIT
