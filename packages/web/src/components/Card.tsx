import { AudioPlayer } from "./AudioPlayer";

interface CardProps {
  english: string;
  spanish: string;
  spanishAlt?: string;
  audioUrl: string;
  onReveal: () => void;
  revealed: boolean;
}

export function Card({
  english,
  spanish,
  spanishAlt,
  audioUrl,
  onReveal,
  revealed,
}: CardProps) {
  return (
    <div className="bg-white rounded-2xl shadow-lg p-6 min-h-[300px] flex flex-col">
      {/* English phrase */}
      <div className="flex-1 flex flex-col items-center justify-center text-center">
        <p className="text-2xl font-medium text-gray-800 mb-4">"{english}"</p>

        {revealed ? (
          <>
            {/* Spanish translation */}
            <div className="w-16 border-t border-gray-200 my-4" />
            <p className="text-2xl font-medium text-green-600">"{spanish}"</p>
            {spanishAlt && (
              <p className="text-lg text-gray-500 mt-2">or: "{spanishAlt}"</p>
            )}

            {/* Audio player */}
            {audioUrl && (
              <div className="mt-6">
                <AudioPlayer src={audioUrl} />
              </div>
            )}
          </>
        ) : (
          /* Reveal button */
          <button
            onClick={onReveal}
            className="mt-6 px-8 py-3 bg-blue-500 text-white rounded-full font-medium text-lg hover:bg-blue-600 active:scale-95 transition-all"
          >
            Reveal
          </button>
        )}
      </div>
    </div>
  );
}
