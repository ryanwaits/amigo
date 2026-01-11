import { Hono } from "hono";
import type { Grade } from "@amigo/shared";
import { getDatabase } from "@amigo/shared";
import { verifySessionToken } from "../auth";
import {
  getSession,
  recordGrade,
  completeSession,
  getDueCards,
  createSession,
} from "../../scheduler";
import { createSessionToken } from "../auth";

const session = new Hono();

// Get session data
session.get("/:token", async (c) => {
  const token = c.req.param("token");

  // Verify token
  const sessionId = await verifySessionToken(token);
  if (!sessionId) {
    return c.json({ error: "Invalid or expired session" }, 401);
  }

  // Get session
  const sessionData = getSession(sessionId);
  if (!sessionData) {
    return c.json({ error: "Session not found" }, 404);
  }

  // Filter out already graded cards
  const ungradedCards = sessionData.cards.filter(
    (card) => !sessionData.gradedCardIds.includes(card.id)
  );

  // Get streak
  const db = getDatabase();
  const streak = parseInt(db.getSyncState("streak") || "0");

  return c.json({
    sessionId: sessionData.id,
    cards: ungradedCards.map((card) => ({
      id: card.id,
      english: card.english,
      spanish: card.spanish,
      spanishAlt: card.spanishAlt,
      audioUrl: `/api/audio/${card.id}`,
    })),
    progress: {
      completed: sessionData.gradedCardIds.length,
      total: sessionData.cards.length,
    },
    streak,
    createdAt: sessionData.createdAt.toISOString(),
  });
});

// Submit a grade for a card
session.post("/:token/grade", async (c) => {
  const token = c.req.param("token");

  // Verify token
  const sessionId = await verifySessionToken(token);
  if (!sessionId) {
    return c.json({ error: "Invalid or expired session" }, 401);
  }

  // Get session
  const sessionData = getSession(sessionId);
  if (!sessionData) {
    return c.json({ error: "Session not found" }, 404);
  }

  // Parse body
  const body = await c.req.json<{ cardId: string; grade: Grade }>();
  const { cardId, grade } = body;

  if (!cardId || !grade) {
    return c.json({ error: "Missing cardId or grade" }, 400);
  }

  // Validate grade
  const validGrades: Grade[] = ["too_easy", "got_it", "hard", "no_clue"];
  if (!validGrades.includes(grade)) {
    return c.json({ error: "Invalid grade" }, 400);
  }

  // Validate card is in session
  const card = sessionData.cards.find((c) => c.id === cardId);
  if (!card) {
    return c.json({ error: "Card not in session" }, 400);
  }

  // Record grade (with sessionId for tracking)
  const updated = recordGrade(cardId, grade, sessionId);
  if (!updated) {
    return c.json({ error: "Failed to record grade" }, 500);
  }

  // Check if session is now complete (all cards graded)
  const updatedSession = getSession(sessionId);
  const isSessionComplete = updatedSession &&
    updatedSession.gradedCardIds.length >= updatedSession.cards.length;

  return c.json({
    success: true,
    nextReview: updated.dueDate.toISOString(),
    interval: updated.interval,
    sessionComplete: isSessionComplete,
    progress: updatedSession ? {
      completed: updatedSession.gradedCardIds.length,
      total: updatedSession.cards.length,
    } : undefined,
  });
});

// Complete session
session.post("/:token/complete", async (c) => {
  const token = c.req.param("token");

  const sessionId = await verifySessionToken(token);
  if (!sessionId) {
    return c.json({ error: "Invalid or expired session" }, 401);
  }

  const sessionData = getSession(sessionId);
  if (!sessionData) {
    return c.json({ error: "Session not found" }, 404);
  }

  // Mark session complete
  completeSession(sessionId);

  // Update streak
  const db = getDatabase();
  const today = new Date().toDateString();
  const lastReviewDate = db.getSyncState("lastReviewDate");

  let streak = parseInt(db.getSyncState("streak") || "0");
  if (lastReviewDate !== today) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    if (lastReviewDate === yesterday.toDateString()) {
      streak += 1;
    } else if (lastReviewDate !== today) {
      streak = 1; // Reset streak
    }

    db.setSyncState("streak", streak.toString());
    db.setSyncState("lastReviewDate", today);
  }

  // Get next review time
  const dueCards = getDueCards(1);
  const nextReview = dueCards.length > 0 ? dueCards[0].dueDate : null;

  return c.json({
    success: true,
    reviewed: sessionData.cards.length,
    streak,
    nextReview: nextReview?.toISOString() || null,
  });
});

// Create a new session (for testing/direct access)
session.post("/create", async (c) => {
  const body = await c.req.json<{ limit?: number }>().catch(() => ({}));
  const limit = body.limit || 10;

  const dueCards = getDueCards(limit);
  if (dueCards.length === 0) {
    return c.json({ error: "No cards due for review" }, 404);
  }

  // Create token first, then session with token
  const sessionId = crypto.randomUUID();
  const token = await createSessionToken(sessionId);

  // Create session in DB with token
  const db = getDatabase();
  db.createSession(sessionId, dueCards.map(c => c.id), token);

  // Also cache in memory
  const sessionData = {
    id: sessionId,
    cards: dueCards,
    gradedCardIds: [] as string[],
    createdAt: new Date(),
    token,
  };

  return c.json({
    sessionId: sessionData.id,
    token,
    cardCount: sessionData.cards.length,
    reviewUrl: `/review/${token}`,
  });
});

export { session };
