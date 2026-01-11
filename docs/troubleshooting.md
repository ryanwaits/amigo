# Troubleshooting

Common issues and solutions for Amigo.

## Permission Issues

### "Cannot read iMessage database"

**Cause**: Terminal/IDE doesn't have Full Disk Access.

**Solution**:
1. Open System Preferences > Security & Privacy > Privacy > Full Disk Access
2. Add your terminal app (Terminal, iTerm2, etc.)
3. If using an IDE, add that too (VS Code, etc.)
4. Restart the terminal/IDE

### "Failed to send notification"

**Cause**: AppleScript can't control Messages app.

**Solution**:
1. Open System Preferences > Security & Privacy > Privacy > Automation
2. Allow your terminal to control "Messages"
3. Try sending a test: `amigo test:notify`

## API Issues

### "ANTHROPIC_API_KEY not set"

**Solution**:
```bash
export ANTHROPIC_API_KEY=sk-ant-...
```

Or add to `~/.zshrc`:
```bash
echo 'export ANTHROPIC_API_KEY=sk-ant-...' >> ~/.zshrc
source ~/.zshrc
```

### "Rate limit exceeded" from Claude

**Cause**: Too many API calls in a short period.

**Solution**: Wait a few minutes and try again. The daemon has built-in rate limiting, but manual scans can trigger limits.

## Daemon Issues

### Daemon won't start

1. Check if already running: `amigo daemon status`
2. Check logs: `amigo daemon logs --error`
3. Try reinstalling: `amigo daemon uninstall && amigo daemon install`

### Notifications not sending

1. Verify phone number: `amigo config show`
2. Check quiet hours settings
3. Verify daemon is running: `amigo daemon status`
4. Send test notification: `amigo test:notify`

## Database Issues

### "Database is locked"

**Cause**: Multiple processes accessing the database.

**Solution**:
1. Stop the daemon: `amigo daemon stop`
2. Kill any other amigo processes
3. Delete lock file if exists: `rm ~/.amigo/amigo.db-wal ~/.amigo/amigo.db-shm`
4. Restart: `amigo daemon start`

### Reset database

To start fresh (loses all cards and progress):
```bash
amigo daemon stop
rm ~/.amigo/amigo.db*
amigo scan --days 30
amigo daemon start
```

## Audio Issues

### Audio not generating

1. Check API key: Verify `ELEVENLABS_API_KEY` is set
2. Check quota: ElevenLabs has monthly character limits
3. Skip audio: Use `amigo scan --no-audio` to add cards without audio

### Audio files missing

Audio is stored in `~/.amigo/audio/`. If files are missing:
```bash
# Re-generate audio for existing cards (not yet implemented)
# For now, cards without audio will still work, just without playback
```

## Web App Issues

### Can't connect to API

1. Verify daemon is running: `amigo daemon status`
2. Check the port: Default is 4000, configurable via `-p`
3. Check CORS: The web app expects the API at `http://localhost:4000`

### Session expired

Sessions expire after 1 hour. Click the notification link again to start a new session.

## Getting Help

1. Check logs: `amigo daemon logs`
2. Run with debug: `LOG_LEVEL=debug amigo daemon start`
3. Open an issue: Include logs and steps to reproduce
