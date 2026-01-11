import type { Config } from "@amigo/shared";
import { getDatabase } from "@amigo/shared";

export interface NotificationConfig {
  minGap: number; // Minutes between notifications
  quietHoursStart?: string; // "22:00"
  quietHoursEnd?: string; // "08:00"
  maxCardsPerSession: number;
}

// Track last notification time
let lastNotificationTime: Date | null = null;

/**
 * Parse time string "HH:MM" to minutes since midnight
 */
function parseTimeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/**
 * Get current time as minutes since midnight
 */
function getCurrentMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

/**
 * Check if current time is within quiet hours
 */
export function isQuietHours(
  quietStart?: string,
  quietEnd?: string
): boolean {
  if (!quietStart || !quietEnd) return false;

  const now = getCurrentMinutes();
  const start = parseTimeToMinutes(quietStart);
  const end = parseTimeToMinutes(quietEnd);

  // Handle overnight quiet hours (e.g., 22:00 - 08:00)
  if (start > end) {
    // Quiet hours span midnight
    return now >= start || now < end;
  } else {
    // Quiet hours within same day
    return now >= start && now < end;
  }
}

/**
 * Check if enough time has passed since last notification
 */
export function hasMinGapPassed(minGapMinutes: number): boolean {
  if (!lastNotificationTime) return true;

  const elapsed = Date.now() - lastNotificationTime.getTime();
  const elapsedMinutes = elapsed / (1000 * 60);

  return elapsedMinutes >= minGapMinutes;
}

/**
 * Record that a notification was sent
 */
export function recordNotificationSent(): void {
  lastNotificationTime = new Date();

  // Also persist to database for daemon restarts
  const db = getDatabase();
  db.setSyncState("last_notification", lastNotificationTime.toISOString());
}

/**
 * Load last notification time from database
 */
export function loadLastNotificationTime(): void {
  const db = getDatabase();
  const saved = db.getSyncState("last_notification");
  if (saved) {
    lastNotificationTime = new Date(saved);
  }
}

/**
 * Get notification config from app config
 */
export function getNotificationConfig(config: Config): NotificationConfig {
  return {
    minGap: config.minNotificationGap,
    quietHoursStart: config.quietHoursStart,
    quietHoursEnd: config.quietHoursEnd,
    maxCardsPerSession: config.reviewsPerSession,
  };
}

/**
 * Check if we should send a notification now
 */
export function shouldSendNotification(
  config: NotificationConfig,
  dueCardCount: number
): { should: boolean; reason?: string } {
  // No cards due
  if (dueCardCount === 0) {
    return { should: false, reason: "No cards due" };
  }

  // In quiet hours
  if (isQuietHours(config.quietHoursStart, config.quietHoursEnd)) {
    return { should: false, reason: "Quiet hours" };
  }

  // Not enough time since last notification
  if (!hasMinGapPassed(config.minGap)) {
    const elapsed = lastNotificationTime
      ? Math.round((Date.now() - lastNotificationTime.getTime()) / (1000 * 60))
      : 0;
    return {
      should: false,
      reason: `Min gap not passed (${elapsed}/${config.minGap} min)`,
    };
  }

  return { should: true };
}

/**
 * Get time until next allowed notification
 */
export function getTimeUntilNextNotification(
  config: NotificationConfig
): number | null {
  // If in quiet hours, calculate time until quiet hours end
  if (isQuietHours(config.quietHoursStart, config.quietHoursEnd)) {
    if (!config.quietHoursEnd) return null;

    const now = getCurrentMinutes();
    const end = parseTimeToMinutes(config.quietHoursEnd);

    if (now < end) {
      return (end - now) * 60 * 1000; // ms until end
    } else {
      // Quiet hours span midnight, calculate to next day
      return ((24 * 60 - now) + end) * 60 * 1000;
    }
  }

  // If min gap not passed, calculate remaining time
  if (!hasMinGapPassed(config.minGap)) {
    if (!lastNotificationTime) return 0;

    const elapsed = Date.now() - lastNotificationTime.getTime();
    const minGapMs = config.minGap * 60 * 1000;
    return Math.max(0, minGapMs - elapsed);
  }

  return 0; // Can send now
}
