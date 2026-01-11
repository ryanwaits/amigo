// Use same hostname as the web app, but on port 4000 (daemon API)
const API_BASE = import.meta.env.VITE_API_URL || `http://${window.location.hostname}:4000`;

export interface CardData {
  id: string;
  english: string;
  spanish: string;
  spanishAlt?: string;
  audioUrl: string;
}

export interface SessionData {
  sessionId: string;
  cards: CardData[];
  progress: {
    completed: number;
    total: number;
  };
  streak: number;
  createdAt: string;
}

export interface GradeResponse {
  success: boolean;
  nextReview: string;
  interval: number;
}

export interface CompleteResponse {
  success: boolean;
  reviewed: number;
  streak: number;
  nextReview: string | null;
}

export type Grade = "too_easy" | "got_it" | "hard" | "no_clue";

export async function getSession(token: string): Promise<SessionData> {
  const response = await fetch(`${API_BASE}/api/session/${token}`);
  if (!response.ok) {
    throw new Error("Failed to load session");
  }
  return response.json();
}

export async function submitGrade(
  token: string,
  cardId: string,
  grade: Grade
): Promise<GradeResponse> {
  const response = await fetch(`${API_BASE}/api/session/${token}/grade`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cardId, grade }),
  });
  if (!response.ok) {
    throw new Error("Failed to submit grade");
  }
  return response.json();
}

export async function completeSession(
  token: string
): Promise<CompleteResponse> {
  const response = await fetch(`${API_BASE}/api/session/${token}/complete`, {
    method: "POST",
  });
  if (!response.ok) {
    throw new Error("Failed to complete session");
  }
  return response.json();
}

export function getAudioUrl(cardId: string): string {
  return `${API_BASE}/api/audio/${cardId}`;
}

// ============ Conversation API ============

export interface ConversationTurnData {
  id: string;
  turnOrder: number;
  speaker: "them" | "you";
  prompt: string;
  expectedResponse?: string;
  expectedResponseAlt?: string;
  hint?: string;
  audioUrl?: string;
}

export interface ConversationData {
  id: string;
  name: string;
  context?: string;
  turns: ConversationTurnData[];
}

export interface ConversationSessionData {
  sessionId: string;
  conversation: ConversationData;
  streak: number;
  createdAt: string;
}

export interface ConversationGradeResponse {
  success: boolean;
  nextReview: string;
  interval: number;
}

export interface ConversationCompleteResponse {
  success: boolean;
  streak: number;
  nextReview: string | null;
}

export async function getConversationSession(token: string): Promise<ConversationSessionData> {
  const response = await fetch(`${API_BASE}/api/conversation/${token}`);
  if (!response.ok) {
    throw new Error("Failed to load conversation session");
  }
  return response.json();
}

export async function submitConversationGrade(
  token: string,
  grade: Grade
): Promise<ConversationGradeResponse> {
  const response = await fetch(`${API_BASE}/api/conversation/${token}/grade`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ grade }),
  });
  if (!response.ok) {
    throw new Error("Failed to submit grade");
  }
  return response.json();
}

export async function completeConversationSession(
  token: string
): Promise<ConversationCompleteResponse> {
  const response = await fetch(`${API_BASE}/api/conversation/${token}/complete`, {
    method: "POST",
  });
  if (!response.ok) {
    throw new Error("Failed to complete session");
  }
  return response.json();
}
