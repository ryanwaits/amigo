import { Hono } from "hono";
import type { Grade } from "@amigo/shared";
import { getDatabase } from "@amigo/shared";
import { verifySessionToken, createSessionToken } from "../auth";
import {
  getDueConversations,
  recordConversationGrade,
  createConversationSession,
  getConversationSession,
  completeConversationSession,
} from "../../scheduler";

const conversation = new Hono();

// Get conversation session data
conversation.get("/:token", async (c) => {
  const token = c.req.param("token");

  // Verify token
  const sessionId = await verifySessionToken(token);
  if (!sessionId) {
    return c.json({ error: "Invalid or expired session" }, 401);
  }

  // Get session
  const sessionData = getConversationSession(sessionId);
  if (!sessionData) {
    return c.json({ error: "Session not found" }, 404);
  }

  // Get streak
  const db = getDatabase();
  const streak = parseInt(db.getSyncState("streak") || "0");

  const convo = sessionData.conversation;

  return c.json({
    sessionId: sessionData.id,
    conversation: {
      id: convo.id,
      name: convo.name,
      context: convo.context,
      turns: convo.turns.map((turn) => ({
        id: turn.id,
        turnOrder: turn.turnOrder,
        speaker: turn.speaker,
        prompt: turn.prompt,
        expectedResponse: turn.expectedResponse,
        expectedResponseAlt: turn.expectedResponseAlt,
        hint: turn.hint,
        audioUrl: turn.audioPath ? `/api/audio/convo/${turn.id}` : undefined,
      })),
    },
    streak,
    createdAt: sessionData.createdAt.toISOString(),
  });
});

// Submit a grade for the conversation
conversation.post("/:token/grade", async (c) => {
  const token = c.req.param("token");

  // Verify token
  const sessionId = await verifySessionToken(token);
  if (!sessionId) {
    return c.json({ error: "Invalid or expired session" }, 401);
  }

  // Get session
  const sessionData = getConversationSession(sessionId);
  if (!sessionData) {
    return c.json({ error: "Session not found" }, 404);
  }

  // Parse body
  const body = await c.req.json<{ grade: Grade }>();
  const { grade } = body;

  if (!grade) {
    return c.json({ error: "Missing grade" }, 400);
  }

  // Validate grade
  const validGrades: Grade[] = ["too_easy", "got_it", "hard", "no_clue"];
  if (!validGrades.includes(grade)) {
    return c.json({ error: "Invalid grade" }, 400);
  }

  // Record grade
  const updated = recordConversationGrade(sessionData.conversation.id, grade);
  if (!updated) {
    return c.json({ error: "Failed to record grade" }, 500);
  }

  return c.json({
    success: true,
    nextReview: updated.dueDate.toISOString(),
    interval: updated.interval,
  });
});

// Complete conversation session
conversation.post("/:token/complete", async (c) => {
  const token = c.req.param("token");

  const sessionId = await verifySessionToken(token);
  if (!sessionId) {
    return c.json({ error: "Invalid or expired session" }, 401);
  }

  const sessionData = getConversationSession(sessionId);
  if (!sessionData) {
    return c.json({ error: "Session not found" }, 404);
  }

  // Mark session complete
  completeConversationSession(sessionId);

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

  // Get next review time (from either cards or conversations)
  const dueConvos = getDueConversations(1);
  const nextReview = dueConvos.length > 0 ? dueConvos[0].dueDate : null;

  return c.json({
    success: true,
    streak,
    nextReview: nextReview?.toISOString() || null,
  });
});

// Create a new conversation session
conversation.post("/create", async (c) => {
  const body = await c.req.json<{ conversationId?: string }>().catch(() => ({}));

  let convo;

  if (body.conversationId) {
    // Get specific conversation
    const db = getDatabase();
    convo = db.getConversationWithTurns(body.conversationId);
    if (!convo) {
      return c.json({ error: "Conversation not found" }, 404);
    }
  } else {
    // Get next due conversation
    const dueConvos = getDueConversations(1);
    if (dueConvos.length === 0) {
      return c.json({ error: "No conversations due for review" }, 404);
    }
    convo = dueConvos[0];
  }

  // Create token first, then session
  const sessionId = crypto.randomUUID();
  const token = await createSessionToken(sessionId);

  // Create session
  const sessionData = createConversationSession(convo, token);

  return c.json({
    sessionId: sessionData.id,
    token,
    conversationId: convo.id,
    conversationName: convo.name,
    turnCount: convo.turns.length,
    reviewUrl: `/review/conversation/${token}`,
  });
});

export { conversation };
