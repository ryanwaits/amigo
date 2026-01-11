# Amigo

Spanish learning through personalized training sprints. Claude skill generates situation-specific cards, you review via web app.

## Tech Stack

- Runtime: Bun
- Language: TypeScript
- Database: SQLite (bun:sqlite)
- Web: React + Tailwind + Vite
- Server: Hono
- AI: Claude API (@anthropic-ai/sdk)
- TTS: ElevenLabs API

## Project Structure

```
packages/
  shared/   - Types, SR algorithm, DB
  daemon/   - API server, scheduler, audio
  web/      - React review app (cards + conversations)
  cli/      - CLI commands
```

## CLI Commands

```bash
# Sprint management
amigo sprint create "Los Mangos" --duration 7
amigo sprint list [--active|--completed]
amigo sprint show <id>
amigo sprint complete <id>

# Card management
amigo cards list [--due|--status <s>|--sprint <id>]
echo '[{"english":"...", "spanish":"..."}]' | amigo cards add [--sprint <id>]

# Conversation management
amigo convo list [--due|--sprint <id>]
cat << 'EOF' | amigo convo add [--sprint <id>]
[{"name": "...", "turns": [...]}]
EOF
amigo convo show <id>

# Review & Server
amigo status
amigo review
amigo server [-p <port>]

# Interactive practice
amigo scenario "ordering at Los Mangos"
amigo scenario "context" --sprint <id>

# Config
amigo config show
amigo config set <key> <value>
```

Run CLI: `bun run packages/cli/src/index.ts <command>`

## Skills

### amigo
Create personalized Spanish training sprints. Use when user wants to:
- Learn phrases for a specific situation (restaurant, travel, meeting family)
- Train on a menu or specific vocabulary
- Practice conversational Spanish

Workflow:
1. Understand the context (what situation, what they need to do)
2. Create sprint: `amigo sprint create "Name" --duration 7`
3. Generate 10-20 cards (production + comprehension)
4. Add cards: `echo '[...]' | amigo cards add --sprint <id>`
5. Generate 2-4 conversation challenges
6. Add conversations: `cat << 'EOF' | amigo convo add --sprint <id>`
7. Confirm what was created

See `~/.claude/skills/amigo.md` for full skill instructions.

## Key Concepts

### Training Sprints
Time-boxed (default 7 days) sets of cards focused on a specific situation. Sprint cards get priority in the review queue. After sprint expires, cards move to normal rotation.

### Card Types
- **production**: User produces Spanish (shown English, answer Spanish)
- **comprehension**: User understands Spanish (shown Spanish, answer English)

### Conversation Challenges
Multi-turn dialogue sequences where user types responses in Spanish. Reviewed as a single unit, graded overall. Web UI shows chat-style interface.

### Interactive Scenarios
Real-time conversation practice with Claude via `amigo scenario`. Not stored - just live practice with immediate feedback.

### SR Algorithm
SM-2 spaced repetition with sprint priority boost. Sprint cards always appear before normal cards in review sessions.

## Development

```bash
bun install          # Install deps
bun run build        # Build all packages
bun run dev          # Start daemon in dev mode (API server)
bun run dev:web      # Start web app
```

## Data Storage

All data in `~/.amigo/`:
- `amigo.db` - SQLite database (cards, sprints, sessions, config)
- `audio/` - Generated audio files (ElevenLabs TTS)
