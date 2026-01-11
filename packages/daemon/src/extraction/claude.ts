import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

interface TranslationResult {
  spanish: string;
  alt?: string;
  notes?: string;
}

/**
 * Extract learnable phrases from message texts
 * Only receives pre-filtered, safe message content
 */
export async function extractPhrases(
  messages: string[],
  exclude: string[] = []
): Promise<string[]> {
  if (messages.length === 0) return [];

  const excludeList = exclude.length > 0
    ? `\n\nAlready learned (exclude these): ${exclude.slice(0, 50).join(", ")}`
    : "";

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: `Extract short, learnable English phrases from these text messages that would be useful to know in Spanish. Focus on:
- Common expressions and idioms (2-5 words ideal)
- Casual/texting language
- Phrases that appear multiple times or are very common

Exclude:
- Single words
- Proper nouns, names, places
- Numbers, dates, times
- Very long sentences
- Phrases that are too context-specific${excludeList}

Messages:
${messages.map((m) => `- "${m}"`).join("\n")}

Return ONLY a JSON array of strings with the extracted phrases. No explanation, just the array.
Example: ["let me know", "on my way", "sounds good"]`,
      },
    ],
  });

  const text = response.content[0];
  if (text.type !== "text") return [];

  try {
    const parsed = JSON.parse(text.text);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (p): p is string =>
          typeof p === "string" && p.length > 0 && !exclude.includes(p)
      );
    }
  } catch {
    // Try to extract array from response if it has extra text
    const match = text.text.match(/\[[\s\S]*\]/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (p): p is string =>
              typeof p === "string" && p.length > 0 && !exclude.includes(p)
          );
        }
      } catch {
        // Fall through
      }
    }
  }

  return [];
}

/**
 * Translate an English phrase to Mexican Spanish casual register
 */
export async function translatePhrase(
  english: string
): Promise<TranslationResult> {
  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 256,
    messages: [
      {
        role: "user",
        content: `Translate this English phrase to Mexican Spanish casual register (how friends text each other):

"${english}"

Return ONLY a JSON object with:
- "spanish": the main translation
- "alt": an alternative casual variant (optional, only if there's a common alternative)
- "notes": brief usage notes (optional, only if helpful for learners)

Example: {"spanish": "ahorita vengo", "alt": "ya vuelvo", "notes": "ahorita is very Mexican"}

JSON only, no explanation:`,
      },
    ],
  });

  const text = response.content[0];
  if (text.type !== "text") {
    return { spanish: english }; // Fallback
  }

  try {
    const parsed = JSON.parse(text.text);
    return {
      spanish: parsed.spanish || english,
      alt: parsed.alt || undefined,
      notes: parsed.notes || undefined,
    };
  } catch {
    // Try to extract JSON from response
    const match = text.text.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        return {
          spanish: parsed.spanish || english,
          alt: parsed.alt || undefined,
          notes: parsed.notes || undefined,
        };
      } catch {
        // Fall through
      }
    }
  }

  return { spanish: english };
}

/**
 * Batch translate multiple phrases
 */
export async function translatePhrases(
  phrases: string[]
): Promise<Map<string, TranslationResult>> {
  const results = new Map<string, TranslationResult>();

  // Process in parallel with concurrency limit
  const concurrency = 3;
  for (let i = 0; i < phrases.length; i += concurrency) {
    const batch = phrases.slice(i, i + concurrency);
    const translations = await Promise.all(
      batch.map(async (phrase) => {
        try {
          const result = await translatePhrase(phrase);
          return { phrase, result };
        } catch (error) {
          console.error(`Failed to translate "${phrase}":`, error);
          return { phrase, result: { spanish: phrase } };
        }
      })
    );

    for (const { phrase, result } of translations) {
      results.set(phrase, result);
    }
  }

  return results;
}
