#!/bin/bash
set -e

LABEL="dev.amigo.daemon"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo ""
echo "🇲🇽 Uninstalling Amigo Daemon"
echo ""

# Stop daemon if running
if launchctl list | grep -q "$LABEL"; then
    echo "  Stopping daemon..."
    launchctl unload "$PLIST" 2>/dev/null || true
fi

# Remove plist
if [ -f "$PLIST" ]; then
    rm "$PLIST"
    echo "  Removed: $PLIST"
else
    echo -e "${YELLOW}  Plist not found (already removed?)${NC}"
fi

echo ""
echo -e "${GREEN}✓ Daemon uninstalled${NC}"
echo ""
echo "  Note: Your data is preserved in ~/.amigo/"
echo "  To remove all data: rm -rf ~/.amigo"
echo ""
