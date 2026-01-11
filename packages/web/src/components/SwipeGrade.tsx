import { useState } from "react";
import { useDrag } from "@use-gesture/react";
import { animated, useSpring } from "@react-spring/web";
import type { Grade } from "../lib/api";

interface SwipeGradeProps {
  onGrade: (grade: Grade) => void;
  children: React.ReactNode;
}

const SWIPE_THRESHOLD = 100;

export function SwipeGrade({ onGrade, children }: SwipeGradeProps) {
  const [swiping, setSwiping] = useState<"left" | "right" | null>(null);
  const [showButtons, setShowButtons] = useState<"left" | "right" | null>(null);

  const [{ x, rotate, opacity }, api] = useSpring(() => ({
    x: 0,
    rotate: 0,
    opacity: 1,
  }));

  const bind = useDrag(
    ({ active, movement: [mx], velocity: [vx] }) => {
      const trigger = Math.abs(mx) > SWIPE_THRESHOLD || (vx > 0.5 && Math.abs(mx) > 50);

      if (!active && trigger) {
        // Card was released past threshold - use movement direction, not velocity
        const direction = mx > 0 ? "right" : "left";
        setShowButtons(direction);

        // Animate off screen
        api.start({
          x: direction === "right" ? 500 : -500,
          rotate: direction === "right" ? 15 : -15,
          opacity: 0,
        });
      } else if (active) {
        // While dragging
        setSwiping(mx > 0 ? "right" : mx < 0 ? "left" : null);
        api.start({
          x: mx,
          rotate: mx / 20,
          opacity: 1,
          immediate: true,
        });
      } else {
        // Released without trigger - snap back
        setSwiping(null);
        api.start({ x: 0, rotate: 0, opacity: 1 });
      }
    },
    { axis: "x" }
  );

  const handleGrade = (grade: Grade) => {
    onGrade(grade);
    // Reset for next card
    setShowButtons(null);
    setSwiping(null);
    api.start({ x: 0, rotate: 0, opacity: 1, immediate: true });
  };

  if (showButtons) {
    return (
      <div className="flex flex-col items-center gap-4 p-4">
        <p className="text-gray-500 mb-2">How did you do?</p>
        <div className="grid grid-cols-2 gap-4 w-full max-w-xs">
          {showButtons === "right" ? (
            <>
              <button
                onClick={() => handleGrade("too_easy")}
                className="flex flex-col items-center gap-2 p-4 rounded-xl bg-green-50 hover:bg-green-100 border-2 border-green-200 transition-colors"
              >
                <span className="text-3xl">😎</span>
                <span className="font-medium text-green-700">Too Easy</span>
              </button>
              <button
                onClick={() => handleGrade("got_it")}
                className="flex flex-col items-center gap-2 p-4 rounded-xl bg-blue-50 hover:bg-blue-100 border-2 border-blue-200 transition-colors"
              >
                <span className="text-3xl">👍</span>
                <span className="font-medium text-blue-700">Got It</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => handleGrade("hard")}
                className="flex flex-col items-center gap-2 p-4 rounded-xl bg-amber-50 hover:bg-amber-100 border-2 border-amber-200 transition-colors"
              >
                <span className="text-3xl">😬</span>
                <span className="font-medium text-amber-700">Hard</span>
              </button>
              <button
                onClick={() => handleGrade("no_clue")}
                className="flex flex-col items-center gap-2 p-4 rounded-xl bg-red-50 hover:bg-red-100 border-2 border-red-200 transition-colors"
              >
                <span className="text-3xl">❌</span>
                <span className="font-medium text-red-700">No Clue</span>
              </button>
            </>
          )}
        </div>
        <button
          onClick={() => {
            setShowButtons(null);
            api.start({ x: 0, rotate: 0, opacity: 1 });
          }}
          className="text-gray-400 text-sm mt-2"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="relative touch-none">
      {/* Swipe indicators */}
      <div
        className={`absolute inset-0 flex items-center justify-start pl-4 transition-opacity ${
          swiping === "left" ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="bg-amber-100 text-amber-600 px-4 py-2 rounded-full font-medium">
          ← Hard
        </div>
      </div>
      <div
        className={`absolute inset-0 flex items-center justify-end pr-4 transition-opacity ${
          swiping === "right" ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="bg-green-100 text-green-600 px-4 py-2 rounded-full font-medium">
          Easy →
        </div>
      </div>

      {/* Card */}
      <animated.div
        {...bind()}
        style={{
          x,
          rotate: rotate.to((r) => `${r}deg`),
          opacity,
          touchAction: "none",
        }}
        className={`
          relative z-10 cursor-grab active:cursor-grabbing
          ${swiping === "right" ? "bg-green-50" : ""}
          ${swiping === "left" ? "bg-amber-50" : ""}
          rounded-2xl transition-colors
        `}
      >
        {children}
      </animated.div>

      {/* Hint */}
      <p className="text-center text-gray-400 text-sm mt-4">
        ← swipe to grade →
      </p>
    </div>
  );
}
