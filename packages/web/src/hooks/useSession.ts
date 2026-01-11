import { useState, useEffect, useCallback } from "react";
import {
  getSession,
  submitGrade,
  completeSession as apiCompleteSession,
  type SessionData,
  type Grade,
} from "../lib/api";

export interface UseSessionResult {
  session: SessionData | null;
  loading: boolean;
  error: string | null;
  currentCardIndex: number;
  currentCard: SessionData["cards"][0] | null;
  isComplete: boolean;
  gradeCard: (grade: Grade) => Promise<void>;
  nextCard: () => void;
  completionData: {
    reviewed: number;
    streak: number;
    nextReview: string | null;
  } | null;
}

export function useSession(token: string): UseSessionResult {
  const [session, setSession] = useState<SessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [completionData, setCompletionData] = useState<{
    reviewed: number;
    streak: number;
    nextReview: string | null;
  } | null>(null);

  // Load session on mount
  useEffect(() => {
    async function loadSession() {
      try {
        const data = await getSession(token);
        setSession(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load session");
      } finally {
        setLoading(false);
      }
    }

    loadSession();
  }, [token]);

  const currentCard = session?.cards[currentCardIndex] ?? null;
  const isComplete = session !== null && currentCardIndex >= session.cards.length;

  const gradeCard = useCallback(
    async (grade: Grade) => {
      if (!currentCard || !session) return;

      try {
        await submitGrade(token, currentCard.id, grade);
      } catch (err) {
        console.error("Failed to submit grade:", err);
      }
    },
    [token, currentCard, session]
  );

  const nextCard = useCallback(() => {
    if (!session) return;

    const nextIndex = currentCardIndex + 1;
    setCurrentCardIndex(nextIndex);

    // If this was the last card, complete the session
    if (nextIndex >= session.cards.length) {
      apiCompleteSession(token)
        .then((data) => {
          setCompletionData({
            reviewed: data.reviewed,
            streak: data.streak,
            nextReview: data.nextReview,
          });
        })
        .catch(console.error);
    }
  }, [token, session, currentCardIndex]);

  return {
    session,
    loading,
    error,
    currentCardIndex,
    currentCard,
    isComplete,
    gradeCard,
    nextCard,
    completionData,
  };
}
