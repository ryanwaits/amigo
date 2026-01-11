#!/bin/bash
set -e

LABEL="dev.amigo.daemon"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
AMIGO_DIR="$HOME/.amigo"
LOG_DIR="$AMIGO_DIR/logs"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo ""
echo "🇲🇽 Installing Amigo Daemon"
echo ""

# Create directories
mkdir -p "$LOG_DIR"
mkdir -p "$AMIGO_DIR"

# Find bun
BUN_PATH=$(which bun 2>/dev/null || echo "$HOME/.bun/bin/bun")
if [ ! -x "$BUN_PATH" ]; then
    echo -e "${RED}Error: bun not found${NC}"
    echo "Install bun: curl -fsSL https://bun.sh/install | bash"
    exit 1
fi
echo "  Using bun: $BUN_PATH"

# Find daemon script
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DAEMON_PATH="$SCRIPT_DIR/../src/index.ts"

if [ ! -f "$DAEMON_PATH" ]; then
    # Try relative to amigo install
    DAEMON_PATH="$AMIGO_DIR/daemon/index.js"
fi

if [ ! -f "$DAEMON_PATH" ]; then
    echo -e "${RED}Error: Daemon script not found${NC}"
    exit 1
fi
echo "  Daemon path: $DAEMON_PATH"

# Stop existing daemon if running
if launchctl list | grep -q "$LABEL"; then
    echo "  Stopping existing daemon..."
    launchctl unload "$PLIST" 2>/dev/null || true
fi

# Create launchd plist
cat > "$PLIST" << EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>$LABEL</string>
    <key>ProgramArguments</key>
    <array>
        <string>$BUN_PATH</string>
        <string>run</string>
        <string>$DAEMON_PATH</string>
    </array>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <dict>
        <key>SuccessfulExit</key>
        <false/>
    </dict>
    <key>StandardOutPath</key>
    <string>$LOG_DIR/daemon.log</string>
    <key>StandardErrorPath</key>
    <string>$LOG_DIR/error.log</string>
    <key>WorkingDirectory</key>
    <string>$AMIGO_DIR</string>
    <key>EnvironmentVariables</key>
    <dict>
        <key>PATH</key>
        <string>/usr/local/bin:/usr/bin:/bin:$HOME/.bun/bin</string>
    </dict>
</dict>
</plist>
EOF

echo "  Created: $PLIST"

# Load daemon
launchctl load "$PLIST"

echo ""
echo -e "${GREEN}✓ Daemon installed and started${NC}"
echo ""
echo "  Logs:   $LOG_DIR/daemon.log"
echo "  Errors: $LOG_DIR/error.log"
echo "  Config: $AMIGO_DIR/amigo.db"
echo ""
echo "  Commands:"
echo "    amigo daemon status   - Check status"
echo "    amigo daemon logs     - View logs"
echo "    amigo daemon stop     - Stop daemon"
echo "    amigo daemon uninstall - Remove daemon"
echo ""
