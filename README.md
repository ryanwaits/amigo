# Amigo

Learn Spanish from your own iMessage conversations using spaced repetition.

Amigo scans your messages, extracts common phrases you actually use, and teaches them back to you in Spanish. The system adapts to your learning pace using a proven spaced repetition algorithm.

## Features

- **Privacy-first**: All message filtering happens locally before any API calls
- **Smart extraction**: Identifies learnable phrases from your real conversations
- **Spaced repetition**: SM-2 algorithm adapts to your memory patterns
- **Audio pronunciation**: ElevenLabs generates native Mexican Spanish audio
- **iMessage notifications**: Get reminded when cards are due
- **Mobile-friendly**: Swipe-based review on your phone
- **Continuous learning**: Automatically finds new phrases as you master existing ones

## Requirements

- macOS (for iMessage access)
- Bun runtime
- Claude API key
- ElevenLabs API key (optional, for audio)
- Full Disk Access (for reading iMessage database)

## Quick Start

```bash
# Clone and install
git clone <repo>
cd amigo
bun install

# Set up API keys
export ANTHROPIC_API_KEY=sk-ant-...
export ELEVENLABS_API_KEY=...  # optional

# Configure your phone number
bun run packages/cli/src/index.ts config set phoneNumber +15551234567

# Run initial scan
bun run packages/cli/src/index.ts scan --days 30

# Start reviewing
bun run packages/cli/src/index.ts review
```

## CLI Commands

### Status & Cards

```bash
amigo status              # Show learning status, streak, and due cards
amigo cards               # List all cards
amigo cards --due         # List only due cards
amigo cards --status learning  # Filter by status
amigo review              # Review due cards in terminal
```

### Scanning

```bash
amigo scan                # Scan messages for new phrases
amigo scan --days 14      # Scan last 14 days
amigo scan --expand       # Run expansion scan (prioritizes frequent phrases)
amigo scans               # View scan history
```

### Daemon (Background Service)

```bash
amigo daemon status       # Check if daemon is running
amigo daemon install      # Install to run at login
amigo daemon start        # Start daemon
amigo daemon stop         # Stop daemon
amigo daemon restart      # Restart daemon
amigo daemon logs         # View logs
amigo daemon logs -f      # Follow logs
amigo daemon uninstall    # Remove daemon
```

### Configuration

```bash
amigo config show         # View all settings
amigo config set KEY VAL  # Set a value
```

### Testing

```bash
amigo test:notify         # Send test notification
amigo test:message        # Preview notification message
```

## Configuration Options

| Key | Description | Default |
|-----|-------------|---------|
| `phoneNumber` | Your phone for notifications | - |
| `contactMode` | `all`, `whitelist`, or `blacklist` | `all` |
| `contactList` | Contacts to include/exclude | `[]` |
| `blockedKeywords` | Keywords to filter out | `[]` |
| `newCardsPerDay` | Max new cards per day | `10` |
| `reviewsPerSession` | Cards per review session | `10` |
| `expansionThreshold` | Trigger expansion below this | `20` |
| `minNotificationGap` | Minutes between notifications | `60` |
| `quietHoursStart` | Don't notify after (e.g., "22:00") | - |
| `quietHoursEnd` | Don't notify before (e.g., "08:00") | - |

## Project Structure

```
packages/
  shared/   # Types, database, SR algorithm
  daemon/   # Background service (iMessage reader, scheduler, API server)
  web/      # React review app (mobile-friendly)
  cli/      # Command-line interface
```

## How It Works

1. **Scan**: Daemon reads your iMessage history (locally, read-only)
2. **Filter**: Sensitive content blocked before any API calls
3. **Extract**: Claude identifies learnable phrases
4. **Translate**: Phrases converted to Mexican Spanish casual register
5. **Audio**: ElevenLabs generates native pronunciation
6. **Schedule**: Spaced repetition algorithm schedules reviews
7. **Notify**: iMessage sends review links to your phone
8. **Review**: Swipe-based mobile web app for quick reviews
9. **Expand**: System continuously finds new phrases as you progress

## Privacy

Your privacy is paramount:

- All filtering happens locally before any API calls
- Only extracted phrases are sent to Claude (no names, context, or metadata)
- Your raw messages never leave your Mac
- iMessage database is read-only (never modified)
- All data stored locally in `~/.amigo/`

## Development

```bash
# Start daemon in dev mode
bun run dev

# Start web app
bun run dev:web

# Build all packages
bun run build

# Run tests
bun run test
```

## Data Storage

All data is stored in `~/.amigo/`:

- `amigo.db` - SQLite database (cards, config, activity)
- `audio/` - Generated audio files
- `logs/` - Daemon logs

## License

MIT
