import { useState, useRef, useEffect } from "react";

interface ResponseInputProps {
  prompt: string;
  onSubmit: (response: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

export function ResponseInput({
  prompt,
  onSubmit,
  disabled = false,
  placeholder = "Type your response in Spanish...",
}: ResponseInputProps) {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Focus input when component mounts or prompt changes
    inputRef.current?.focus();
  }, [prompt]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value.trim() && !disabled) {
      onSubmit(value.trim());
      setValue("");
    }
  };

  return (
    <div className="bg-white border-t border-gray-200 p-4">
      {/* Instruction/prompt */}
      <p className="text-sm text-gray-500 mb-2 text-center">{prompt}</p>

      {/* Input form */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={disabled}
          placeholder={placeholder}
          className="flex-1 px-4 py-3 rounded-full border border-gray-300 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-500"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck="false"
        />
        <button
          type="submit"
          disabled={disabled || !value.trim()}
          className="px-6 py-3 bg-blue-500 text-white rounded-full font-medium disabled:bg-gray-300 disabled:cursor-not-allowed hover:bg-blue-600 transition-colors"
        >
          Send
        </button>
      </form>
    </div>
  );
}
