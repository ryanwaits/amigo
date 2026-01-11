interface CompleteProps {
  reviewed: number;
  streak: number;
  nextReview: string | null;
}

export function Complete({ reviewed, streak, nextReview }: CompleteProps) {
  const formatNextReview = (dateStr: string | null) => {
    if (!dateStr) return "No cards due";

    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = date.getTime() - now.getTime();
    const diffHours = Math.round(diffMs / (1000 * 60 * 60));

    if (diffHours < 1) return "Less than an hour";
    if (diffHours < 24) return `About ${diffHours} hour${diffHours === 1 ? "" : "s"}`;

    const diffDays = Math.round(diffHours / 24);
    return `About ${diffDays} day${diffDays === 1 ? "" : "s"}`;
  };

  const handleClose = () => {
    // Try to close the tab/window
    window.close();
    // If that doesn't work (e.g., not opened by script), redirect to a blank page
    setTimeout(() => {
      window.location.href = "about:blank";
    }, 100);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-green-50 to-white flex items-center justify-center p-4">
      <div className="text-center max-w-sm">
        {/* Success animation */}
        <div className="text-6xl mb-6 animate-bounce">✓</div>

        <h1 className="text-2xl font-bold text-gray-800 mb-2">
          Session Complete!
        </h1>

        {/* Stats */}
        <div className="bg-white rounded-2xl shadow-lg p-6 my-6 space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-gray-500">Cards reviewed</span>
            <span className="text-xl font-semibold text-gray-800">
              {reviewed}
            </span>
          </div>

          {streak > 0 && (
            <div className="flex justify-between items-center">
              <span className="text-gray-500">Streak</span>
              <span className="text-xl font-semibold text-orange-500">
                🔥 {streak} day{streak === 1 ? "" : "s"}
              </span>
            </div>
          )}

          <div className="border-t pt-4">
            <span className="text-gray-500 text-sm">Next review</span>
            <p className="text-lg font-medium text-gray-800 mt-1">
              {formatNextReview(nextReview)}
            </p>
          </div>
        </div>

        {/* Encouragement */}
        {streak >= 7 && (
          <p className="text-green-600 font-medium mb-4">
            Amazing! A whole week of learning! 💪
          </p>
        )}
        {streak >= 3 && streak < 7 && (
          <p className="text-green-600 font-medium mb-4">
            Great progress! Keep it up! 🌟
          </p>
        )}

        {/* Close button */}
        <button
          onClick={handleClose}
          className="w-full py-3 bg-gray-100 text-gray-700 rounded-full font-medium hover:bg-gray-200 transition-colors"
        >
          Done
        </button>

        <p className="text-xs text-gray-400 mt-4">
          You can close this tab now
        </p>
      </div>
    </div>
  );
}
