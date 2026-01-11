import { useState, useEffect, useCallback } from "react";
import {
  getConversationSession,
  submitConversationGrade,
  completeConversationSession,
  type ConversationSessionData,
  type ConversationTurnData,
  type ConversationCompleteResponse,
  type Grade,
} from "../lib/api";

interface TurnState {
  turn: ConversationTurnData;
  userResponse?: string;
  revealed: boolean;
}

export function useConversation(token: string) {
  const [session, setSession] = useState<ConversationSessionData | null>(null);
  const [turnStates, setTurnStates] = useState<TurnState[]>([]);
  const [currentTurnIndex, setCurrentTurnIndex] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const [isGrading, setIsGrading] = useState(false);
  const [completionData, setCompletionData] = useState<ConversationCompleteResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Load session
  useEffect(() => {
    async function load() {
      try {
        const data = await getConversationSession(token);
        setSession(data);

        // Initialize turn states
        const states: TurnState[] = data.conversation.turns.map((turn) => ({
          turn,
          revealed: turn.speaker === "them", // Their turns are always revealed
        }));
        setTurnStates(states);

        // Find first "you" turn
        const firstYouTurn = data.conversation.turns.findIndex((t) => t.speaker === "you");
        setCurrentTurnIndex(firstYouTurn >= 0 ? firstYouTurn : 0);

        setLoading(false);
      } catch (e) {
        setError("Failed to load conversation");
        setLoading(false);
      }
    }
    load();
  }, [token]);

  // Get current turn that needs user input
  const currentTurn = turnStates[currentTurnIndex]?.turn;
  const currentTurnState = turnStates[currentTurnIndex];

  // Submit user response for current turn
  const submitResponse = useCallback(
    (response: string) => {
      if (!currentTurn || currentTurn.speaker !== "you") return;

      // Update turn state with user response and reveal expected
      setTurnStates((prev) =>
        prev.map((state, idx) =>
          idx === currentTurnIndex
            ? { ...state, userResponse: response, revealed: true }
            : state
        )
      );

      // Find next "you" turn
      const nextYouTurn = turnStates.findIndex(
        (state, idx) => idx > currentTurnIndex && state.turn.speaker === "you" && !state.revealed
      );

      if (nextYouTurn >= 0) {
        setCurrentTurnIndex(nextYouTurn);
      } else {
        // All turns complete, move to grading
        setIsGrading(true);
      }
    },
    [currentTurn, currentTurnIndex, turnStates]
  );

  // Grade the conversation
  const gradeConversation = useCallback(
    async (grade: Grade) => {
      if (!session) return;

      try {
        await submitConversationGrade(token, grade);
        const completion = await completeConversationSession(token);
        setCompletionData(completion);
        setIsComplete(true);
      } catch (e) {
        setError("Failed to submit grade");
      }
    },
    [session, token]
  );

  // Get visible turns (up to and including current)
  const visibleTurns = turnStates.filter((state, idx) => {
    // Show all "them" turns up to current position
    if (state.turn.speaker === "them" && idx <= currentTurnIndex) return true;
    // Show "you" turns that have been answered
    if (state.turn.speaker === "you" && state.revealed) return true;
    // Show current "you" turn (not revealed yet)
    if (idx === currentTurnIndex && state.turn.speaker === "you") return true;
    return false;
  });

  return {
    session,
    loading,
    error,
    visibleTurns,
    currentTurn,
    currentTurnState,
    isGrading,
    isComplete,
    completionData,
    submitResponse,
    gradeConversation,
  };
}
