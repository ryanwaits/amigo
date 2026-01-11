// Amigo - Spanish learning with spaced repetition
// This package provides the core services: scheduler, server, audio, translation

// Scheduler - session and card management
export {
  getDueCards,
  recordGrade,
  createSession,
  getSession,
  completeSession,
  getIncompleteSession,
  hasIncompleteSession,
  getStats,
  getDueCardCount,
  getNextReviewTime,
  type ReviewSession,
} from "./scheduler";

// Notifications
export {
  shouldSendNotification,
  isQuietHours,
  getNotificationConfig,
  recordNotificationSent,
  loadLastNotificationTime,
} from "./scheduler/notifications";

// Server
export { app, startServer } from "./server";
export { createSessionToken, verifySessionToken, generateReviewUrl } from "./server/auth";

// Audio
export { generateAudio, generateAudioBatch, audioExists, getAudioPath } from "./audio/elevenlabs";

// Claude integration (for translation)
export { extractPhrases, translatePhrase, translatePhrases } from "./extraction/claude";

// Notifications
export { sendNotification, buildNotificationMessage, sendTestNotification } from "./notify";
