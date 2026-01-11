import { z } from "zod";

// Card status lifecycle
export type CardStatus = "learning" | "reviewing" | "mastered" | "retired";

// Card type - what the user needs to do
export type CardType = "production" | "comprehension";

// Card - phrase with SR state
export interface Card {
  id: string;

  // Content
  english: string;
  spanish: string;
  spanishAlt?: string;
  audioPath: string;

  // Card metadata
  type: CardType;
  context?: string;
  sprintId?: string;
  createdAt: Date;

  // SR State
  interval: number;
  easeFactor: number;
  dueDate: Date;
  repetitions: number;
  lastReview?: Date;

  // Status
  status: CardStatus;
}

// Config - user settings
export interface Config {
  // API keys
  claudeApiKey: string;
  elevenLabsApiKey: string;

  // Contact (for notifications)
  phoneNumber: string;

  // Learning
  newCardsPerDay: number;
  reviewsPerSession: number;

  // Notifications
  quietHoursStart?: string;
  quietHoursEnd?: string;
  minNotificationGap: number;
}

// Zod schemas for validation
export const CardSchema = z.object({
  id: z.string(),
  english: z.string(),
  spanish: z.string(),
  spanishAlt: z.string().optional(),
  audioPath: z.string(),
  type: z.enum(["production", "comprehension"]).default("production"),
  context: z.string().optional(),
  sprintId: z.string().optional(),
  createdAt: z.coerce.date(),
  interval: z.number(),
  easeFactor: z.number(),
  dueDate: z.coerce.date(),
  repetitions: z.number(),
  lastReview: z.coerce.date().optional(),
  status: z.enum(["learning", "reviewing", "mastered", "retired"]),
});

export const ConfigSchema = z.object({
  claudeApiKey: z.string(),
  elevenLabsApiKey: z.string(),
  phoneNumber: z.string(),
  newCardsPerDay: z.number().default(10),
  reviewsPerSession: z.number().default(10),
  quietHoursStart: z.string().optional(),
  quietHoursEnd: z.string().optional(),
  minNotificationGap: z.number().default(60),
});

// Conversation - dialogue sequence with SR state
export interface Conversation {
  id: string;
  name: string;
  context?: string;
  sprintId?: string;

  // SR State (conversation as single reviewable unit)
  interval: number;
  easeFactor: number;
  dueDate: Date;
  repetitions: number;
  lastReview?: Date;
  status: CardStatus;

  createdAt: Date;
}

// ConversationTurn - single turn in a conversation
export type Speaker = "them" | "you";

export interface ConversationTurn {
  id: string;
  conversationId: string;
  turnOrder: number;
  speaker: Speaker;
  prompt: string; // What's shown (their line, or instruction for your response)
  expectedResponse?: string; // Your expected answer (null for 'them' turns)
  expectedResponseAlt?: string; // Alternative accepted answer
  hint?: string;
  audioPath?: string;
}

// Conversation with turns loaded
export interface ConversationWithTurns extends Conversation {
  turns: ConversationTurn[];
}

// SR types
export interface SRState {
  interval: number;
  easeFactor: number;
  repetitions: number;
}

export type Grade = "too_easy" | "got_it" | "hard" | "no_clue";

export const GRADE_TO_QUALITY: Record<Grade, 1 | 2 | 4 | 5> = {
  too_easy: 5,
  got_it: 4,
  hard: 2,
  no_clue: 1,
};
