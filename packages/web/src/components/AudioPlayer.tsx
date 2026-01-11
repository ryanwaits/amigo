import { useRef, useState } from "react";

interface AudioPlayerProps {
  src: string;
  autoPlay?: boolean;
}

export function AudioPlayer({ src, autoPlay = false }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const play = () => {
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play();
      setIsPlaying(true);
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
  };

  // Auto-play on mount if enabled
  if (autoPlay && audioRef.current && !isPlaying) {
    audioRef.current.play().catch(() => {
      // Auto-play may be blocked by browser
    });
  }

  return (
    <div className="flex items-center justify-center">
      <audio
        ref={audioRef}
        src={src}
        onEnded={handleEnded}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />
      <button
        onClick={play}
        className={`
          flex items-center gap-2 px-6 py-3 rounded-full
          text-lg font-medium transition-all duration-200
          ${isPlaying
            ? "bg-green-100 text-green-700"
            : "bg-gray-100 text-gray-700 hover:bg-gray-200 active:scale-95"
          }
        `}
      >
        <span className="text-2xl">{isPlaying ? "🔊" : "🔈"}</span>
        <span>{isPlaying ? "Playing..." : "Play"}</span>
      </button>
    </div>
  );
}
