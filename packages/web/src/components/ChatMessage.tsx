interface ChatMessageProps {
  speaker: "them" | "you";
  content: string;
  isExpectedAnswer?: boolean;
  showHint?: boolean;
  hint?: string;
}

export function ChatMessage({
  speaker,
  content,
  isExpectedAnswer = false,
  showHint = false,
  hint,
}: ChatMessageProps) {
  const isTheirs = speaker === "them";

  if (isExpectedAnswer) {
    // Expected answer reveal style
    return (
      <div className="flex justify-end mb-3">
        <div className="max-w-[80%] bg-green-100 text-green-800 rounded-2xl rounded-br-md px-4 py-3">
          <p className="text-sm">{content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex ${isTheirs ? "justify-start" : "justify-end"} mb-3`}>
      <div
        className={`max-w-[80%] rounded-2xl px-4 py-3 ${
          isTheirs
            ? "bg-gray-200 text-gray-900 rounded-bl-md"
            : "bg-blue-500 text-white rounded-br-md"
        }`}
      >
        <p className="text-sm">{content}</p>
        {showHint && hint && (
          <p className="text-xs mt-1 opacity-70">Hint: {hint}</p>
        )}
      </div>
    </div>
  );
}
