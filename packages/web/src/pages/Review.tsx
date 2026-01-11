import { useState } from "react";
import { useParams, Navigate } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { Card } from "../components/Card";
import { SwipeGrade } from "../components/SwipeGrade";
import { Complete } from "./Complete";
import { getAudioUrl } from "../lib/api";

export function Review() {
  const { token } = useParams<{ token: string }>();
  const [revealed, setRevealed] = useState(false);

  const {
    session,
    loading,
    error,
    currentCardIndex,
    currentCard,
    isComplete,
    gradeCard,
    nextCard,
    completionData,
  } = useSession(token || "");

  if (!token) {
    return <Navigate to="/" replace />;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4" />
          <p className="text-gray-500">Loading session...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="text-center bg-white rounded-2xl shadow-lg p-8 max-w-sm">
          <div className="text-4xl mb-4">😕</div>
          <h2 className="text-xl font-semibold text-gray-800 mb-2">
            Session Error
          </h2>
          <p className="text-gray-500 mb-4">{error}</p>
          <p className="text-sm text-gray-400">
            This link may have expired. Check your messages for a new review link.
          </p>
        </div>
      </div>
    );
  }

  if (isComplete && completionData) {
    return (
      <Complete
        reviewed={completionData.reviewed}
        streak={completionData.streak}
        nextReview={completionData.nextReview}
      />
    );
  }

  if (!session || !currentCard) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-gray-500">No cards to review</p>
      </div>
    );
  }

  const handleGrade = async (grade: Parameters<typeof gradeCard>[0]) => {
    await gradeCard(grade);
    setRevealed(false);
    nextCard();
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      {/* Header */}
      <div className="max-w-md mx-auto mb-6">
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-500">
            {currentCardIndex + 1} of {session.cards.length}
          </span>
          {session.streak > 0 && (
            <span className="text-sm">🔥 {session.streak} day streak</span>
          )}
        </div>
        {/* Progress bar */}
        <div className="h-1 bg-gray-200 rounded-full mt-2">
          <div
            className="h-1 bg-blue-500 rounded-full transition-all duration-300"
            style={{
              width: `${((currentCardIndex) / session.cards.length) * 100}%`,
            }}
          />
        </div>
      </div>

      {/* Card */}
      <div className="max-w-md mx-auto">
        {revealed ? (
          <SwipeGrade onGrade={handleGrade}>
            <Card
              english={currentCard.english}
              spanish={currentCard.spanish}
              spanishAlt={currentCard.spanishAlt}
              audioUrl={getAudioUrl(currentCard.id)}
              onReveal={() => setRevealed(true)}
              revealed={revealed}
            />
          </SwipeGrade>
        ) : (
          <Card
            english={currentCard.english}
            spanish={currentCard.spanish}
            spanishAlt={currentCard.spanishAlt}
            audioUrl={getAudioUrl(currentCard.id)}
            onReveal={() => setRevealed(true)}
            revealed={revealed}
          />
        )}
      </div>
    </div>
  );
}
