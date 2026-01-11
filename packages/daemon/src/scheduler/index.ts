import {
  type Card,
  type Grade,
  type DbSession,
  type ConversationWithTurns,
  type Conversation,
  getDatabase,
  calculateNextReview,
  getNextDueDate,
  getStatusFromInterval,
  gradeToQuality,
  prioritizeCardsWithSprints,
} from "@amigo/shared";
import { randomUUID } from "crypto";

export interface ReviewSession {
  id: string;
  cards: Card[];
  gradedCardIds: string[];
  createdAt: Date;
  completedAt?: Date;
  token?: string;
}

// In-memory cache (backed by DB for persistence)
const sessionCache = new Map<string, ReviewSession>();

/**
 * Get cards that are due for review, ordered by priority
 * Sprint cards are prioritized first
 */
export function getDueCards(limit?: number): Card[] {
  const db = getDatabase();

  // Auto-expire old sprints
  db.expireOldSprints();

  const dueCards = db.getDueCards(limit);

  // Get active sprint IDs for prioritization
  const activeSprints = db.getActiveSprints();
  const activeSprintIds = activeSprints.map(s => s.id);

  // Prioritize with sprint cards first
  return prioritizeCardsWithSprints(dueCards, activeSprintIds);
}

/**
 * Record a grade for a card and update its SR state
 */
export function recordGrade(cardId: string, grade: Grade, sessionId?: string): Card | null {
  const db = getDatabase();
  const card = db.getCard(cardId);

  if (!card) {
    console.error(`Card not found: ${cardId}`);
    return null;
  }

  // Calculate new SR state
  const quality = gradeToQuality(grade);
  const newState = calculateNextReview(
    {
      interval: card.interval,
      easeFactor: card.easeFactor,
      repetitions: card.repetitions,
    },
    quality
  );

  // Calculate new due date and status
  const newDueDate = getNextDueDate(newState.interval);
  const newStatus = getStatusFromInterval(newState.interval);

  // Update card
  const updatedCard = db.updateCard(cardId, {
    interval: newState.interval,
    easeFactor: newState.easeFactor,
    repetitions: newState.repetitions,
    dueDate: newDueDate,
    lastReview: new Date(),
    status: newStatus,
  });

  // Record for streak tracking (correct = quality >= 3)
  db.recordReview(quality >= 3);

  // Mark card as graded in session (if provided)
  if (sessionId) {
    db.markCardGraded(sessionId, cardId);
    const session = sessionCache.get(sessionId);
    if (session && !session.gradedCardIds.includes(cardId)) {
      session.gradedCardIds.push(cardId);
    }
  }

  return updatedCard;
}

/**
 * Get the next review time (earliest due date)
 */
export function getNextReviewTime(): Date | null {
  const db = getDatabase();
  const cards = db.getAllCards();

  if (cards.length === 0) return null;

  const activCards = cards.filter((c) => c.status !== "retired");
  if (activCards.length === 0) return null;

  // Find earliest due date
  return activCards.reduce((earliest, card) => {
    if (!earliest || card.dueDate < earliest) {
      return card.dueDate;
    }
    return earliest;
  }, null as Date | null);
}

/**
 * Create a new review session (persisted to DB)
 */
export function createSession(cards: Card[], token?: string): ReviewSession {
  const db = getDatabase();
  const id = randomUUID();
  const cardIds = cards.map((c) => c.id);

  // Persist to database
  db.createSession(id, cardIds, token);

  const session: ReviewSession = {
    id,
    cards,
    gradedCardIds: [],
    createdAt: new Date(),
    token,
  };

  // Cache in memory
  sessionCache.set(id, session);
  return session;
}

/**
 * Get a session by ID (from cache or DB)
 */
export function getSession(sessionId: string): ReviewSession | undefined {
  // Check cache first
  if (sessionCache.has(sessionId)) {
    return sessionCache.get(sessionId);
  }

  // Load from DB
  const db = getDatabase();
  const dbSession = db.getSession(sessionId);
  if (!dbSession) return undefined;

  // Hydrate cards from DB
  const cards = dbSession.cardIds
    .map((id) => db.getCard(id))
    .filter((c): c is Card => c !== null);

  const session: ReviewSession = {
    id: dbSession.id,
    cards,
    gradedCardIds: dbSession.gradedCardIds,
    createdAt: dbSession.createdAt,
    completedAt: dbSession.completedAt,
    token: dbSession.token,
  };

  // Cache it
  sessionCache.set(sessionId, session);
  return session;
}

/**
 * Get the latest incomplete session (if any)
 */
export function getIncompleteSession(): ReviewSession | null {
  const db = getDatabase();
  const dbSession = db.getLatestIncompleteSession();
  if (!dbSession) return null;

  // Check if it's actually incomplete (has ungraded cards)
  const ungradedCount = dbSession.cardIds.length - dbSession.gradedCardIds.length;
  if (ungradedCount <= 0) {
    // All cards graded, mark as complete
    db.completeSession(dbSession.id);
    return null;
  }

  return getSession(dbSession.id) ?? null;
}

/**
 * Check if there's an incomplete session
 */
export function hasIncompleteSession(): boolean {
  const db = getDatabase();
  const dbSession = db.getLatestIncompleteSession();
  if (!dbSession) return false;

  const ungradedCount = dbSession.cardIds.length - dbSession.gradedCardIds.length;
  return ungradedCount > 0;
}

/**
 * Complete a session
 */
export function completeSession(sessionId: string): void {
  const db = getDatabase();
  db.completeSession(sessionId);

  const session = sessionCache.get(sessionId);
  if (session) {
    session.completedAt = new Date();
  }
}

/**
 * Get count of due cards
 */
export function getDueCardCount(): number {
  const db = getDatabase();
  return db.getDueCards().length;
}

/**
 * Get learning statistics
 */
export function getStats(): {
  totalCards: number;
  dueNow: number;
  learning: number;
  reviewing: number;
  mastered: number;
  averageEase: number;
} {
  const db = getDatabase();
  const counts = db.countCardsByStatus();
  const allCards = db.getAllCards();
  const dueCards = db.getDueCards();

  const avgEase =
    allCards.length > 0
      ? allCards.reduce((sum, c) => sum + c.easeFactor, 0) / allCards.length
      : 2.5;

  return {
    totalCards: allCards.length,
    dueNow: dueCards.length,
    learning: counts.learning,
    reviewing: counts.reviewing,
    mastered: counts.mastered,
    averageEase: Math.round(avgEase * 100) / 100,
  };
}

// ============ Conversations ============

export interface ConversationSession {
  id: string;
  conversation: ConversationWithTurns;
  createdAt: Date;
  completedAt?: Date;
  token?: string;
}

// In-memory cache for conversation sessions
const convoSessionCache = new Map<string, ConversationSession>();

/**
 * Get conversations that are due for review
 */
export function getDueConversations(limit?: number): ConversationWithTurns[] {
  const db = getDatabase();

  // Auto-expire old sprints
  db.expireOldSprints();

  return db.getDueConversations(limit);
}

/**
 * Record a grade for a conversation and update its SR state
 */
export function recordConversationGrade(conversationId: string, grade: Grade): Conversation | null {
  const db = getDatabase();
  const convo = db.getConversation(conversationId);

  if (!convo) {
    console.error(`Conversation not found: ${conversationId}`);
    return null;
  }

  // Calculate new SR state
  const quality = gradeToQuality(grade);
  const newState = calculateNextReview(
    {
      interval: convo.interval,
      easeFactor: convo.easeFactor,
      repetitions: convo.repetitions,
    },
    quality
  );

  // Calculate new due date and status
  const newDueDate = getNextDueDate(newState.interval);
  const newStatus = getStatusFromInterval(newState.interval);

  // Update conversation
  const updated = db.updateConversation(conversationId, {
    interval: newState.interval,
    easeFactor: newState.easeFactor,
    repetitions: newState.repetitions,
    dueDate: newDueDate,
    lastReview: new Date(),
    status: newStatus,
  });

  // Record for streak tracking (correct = quality >= 3)
  db.recordReview(quality >= 3);

  return updated;
}

/**
 * Create a conversation review session
 */
export function createConversationSession(conversation: ConversationWithTurns, token?: string): ConversationSession {
  const id = randomUUID();

  const session: ConversationSession = {
    id,
    conversation,
    createdAt: new Date(),
    token,
  };

  // Cache in memory
  convoSessionCache.set(id, session);
  return session;
}

/**
 * Get a conversation session by ID
 */
export function getConversationSession(sessionId: string): ConversationSession | undefined {
  return convoSessionCache.get(sessionId);
}

/**
 * Complete a conversation session
 */
export function completeConversationSession(sessionId: string): void {
  const session = convoSessionCache.get(sessionId);
  if (session) {
    session.completedAt = new Date();
  }
}
