import { $ } from "bun";

/**
 * Send an iMessage notification via AppleScript
 */
export async function sendNotification(phoneNumber: string, message: string): Promise<boolean> {
  try {
    // Escape special characters for AppleScript
    const escapedMessage = message
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/\n/g, "\\n");

    const script = `
      tell application "Messages"
        set targetService to 1st account whose service type = iMessage
        set targetBuddy to participant "${phoneNumber}" of targetService
        send "${escapedMessage}" to targetBuddy
      end tell
    `;

    await $`osascript -e ${script}`.quiet();
    return true;
  } catch (error) {
    console.error("Failed to send notification:", error);
    return false;
  }
}

/**
 * Build a notification message with review link
 */
export function buildNotificationMessage(dueCount: number, reviewUrl: string): string {
  const cardWord = dueCount === 1 ? "card" : "cards";
  return `🇲🇽 ${dueCount} ${cardWord} ready for review\n\n→ ${reviewUrl}`;
}

/**
 * Send a test notification
 */
export async function sendTestNotification(phoneNumber: string): Promise<boolean> {
  return sendNotification(phoneNumber, "🇲🇽 Test notification from Amigo!");
}
