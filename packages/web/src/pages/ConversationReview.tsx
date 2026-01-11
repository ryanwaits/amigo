import { useParams } from "react-router-dom";
import { useConversation } from "../hooks/useConversation";
import { ChatMessage } from "../components/ChatMessage";
import { ResponseInput } from "../components/ResponseInput";
import type { Grade } from "../lib/api";

function GradeButtons({ onGrade }: { onGrade: (grade: Grade) => void }) {
  return (
    <div className="bg-white border-t border-gray-200 p-4">
      <p className="text-center text-gray-600 mb-4">How did you do overall?</p>
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => onGrade("too_easy")}
          className="py-3 px-4 rounded-xl bg-green-100 text-green-700 font-medium hover:bg-green-200 transition-colors"
        >
          Too Easy
        </button>
        <button
          onClick={() => onGrade("got_it")}
          className="py-3 px-4 rounded-xl bg-blue-100 text-blue-700 font-medium hover:bg-blue-200 transition-colors"
        >
          Got It
        </button>
        <button
          onClick={() => onGrade("hard")}
          className="py-3 px-4 rounded-xl bg-amber-100 text-amber-700 font-medium hover:bg-amber-200 transition-colors"
        >
          Hard
        </button>
        <button
          onClick={() => onGrade("no_clue")}
          className="py-3 px-4 rounded-xl bg-red-100 text-red-700 font-medium hover:bg-red-200 transition-colors"
        >
          No Clue
        </button>
      </div>
    </div>
  );
}

function CompletionScreen({
  streak,
  nextReview,
}: {
  streak: number;
  nextReview: string | null;
}) {
  const nextReviewText = nextReview
    ? new Date(nextReview).toLocaleString()
    : "No more reviews scheduled";

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="text-center max-w-sm">
        <div className="text-6xl mb-4">
          {streak >= 7 ? "🔥" : streak >= 3 ? "⭐" : "✓"}
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          Conversation Complete!
        </h1>
        {streak > 0 && (
          <p className="text-lg text-gray-600 mb-4">
            {streak} day streak!
          </p>
        )}
        <p className="text-sm text-gray-500">
          Next review: {nextReviewText}
        </p>
      </div>
    </div>
  );
}

export function ConversationReview() {
  const { token } = useParams<{ token: string }>();
  const {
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
  } = useConversation(token || "");

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-pulse text-gray-500">Loading...</div>
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="text-center">
          <div className="text-4xl mb-4">😕</div>
          <h1 className="text-xl font-bold text-gray-900 mb-2">
            Session Expired
          </h1>
          <p className="text-gray-500">
            This conversation link is no longer valid.
          </p>
        </div>
      </div>
    );
  }

  if (isComplete && completionData) {
    return (
      <CompletionScreen
        streak={completionData.streak}
        nextReview={completionData.nextReview}
      />
    );
  }

  const conversation = session.conversation;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-4 py-3">
        <h1 className="text-lg font-semibold text-gray-900 text-center">
          {conversation.name}
        </h1>
        {conversation.context && (
          <p className="text-sm text-gray-500 text-center">
            {conversation.context}
          </p>
        )}
      </div>

      {/* Chat area */}
      <div className="flex-1 overflow-y-auto p-4">
        {visibleTurns.map((state) => {
          if (state.turn.speaker === "them") {
            return (
              <ChatMessage
                key={state.turn.id}
                speaker="them"
                content={state.turn.prompt}
              />
            );
          }

          // Your turn
          return (
            <div key={state.turn.id}>
              {/* Your response (if submitted) */}
              {state.userResponse && (
                <ChatMessage speaker="you" content={state.userResponse} />
              )}

              {/* Expected answer (if revealed) */}
              {state.revealed && state.turn.expectedResponse && (
                <ChatMessage
                  speaker="you"
                  content={state.turn.expectedResponse}
                  isExpectedAnswer
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Input area */}
      {isGrading ? (
        <GradeButtons onGrade={gradeConversation} />
      ) : currentTurn && currentTurn.speaker === "you" && !currentTurnState?.revealed ? (
        <ResponseInput
          prompt={currentTurn.prompt}
          onSubmit={submitResponse}
          placeholder="Type your response in Spanish..."
        />
      ) : null}
    </div>
  );
}
