import { ElevenLabsClient } from "elevenlabs";
import { createWriteStream, existsSync, mkdirSync } from "fs";
import { join } from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";

const client = new ElevenLabsClient();

// Default voice - can be configured later
// "Rachel" is a good default, but you might want a native Spanish speaker
const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"; // Rachel

/**
 * Get the audio directory path
 */
function getAudioDir(): string {
  const audioDir = join(process.env.HOME ?? "~", ".amigo", "audio");
  if (!existsSync(audioDir)) {
    mkdirSync(audioDir, { recursive: true });
  }
  return audioDir;
}

/**
 * Generate audio for Spanish text using ElevenLabs
 * Returns the file path to the generated audio
 */
export async function generateAudio(
  text: string,
  cardId: string,
  options?: {
    voiceId?: string;
    force?: boolean;
  }
): Promise<string> {
  const audioDir = getAudioDir();
  const filePath = join(audioDir, `${cardId}.mp3`);

  // Check cache unless force regeneration
  if (!options?.force && existsSync(filePath)) {
    return filePath;
  }

  const voiceId = options?.voiceId ?? DEFAULT_VOICE_ID;

  try {
    const audioStream = await client.textToSpeech.convert(voiceId, {
      text,
      model_id: "eleven_multilingual_v2",
      output_format: "mp3_44100_128",
    });

    // Convert the async iterable to a readable stream and pipe to file
    const readable = Readable.from(audioStream);
    const writeStream = createWriteStream(filePath);
    await pipeline(readable, writeStream);

    return filePath;
  } catch (error) {
    console.error(`Failed to generate audio for "${text}":`, error);
    throw error;
  }
}

/**
 * Generate audio for multiple cards
 * Returns a map of cardId to file path
 */
export async function generateAudioBatch(
  items: Array<{ cardId: string; text: string }>,
  options?: {
    voiceId?: string;
    concurrency?: number;
  }
): Promise<Map<string, string>> {
  const results = new Map<string, string>();
  const concurrency = options?.concurrency ?? 2; // ElevenLabs has rate limits

  for (let i = 0; i < items.length; i += concurrency) {
    const batch = items.slice(i, i + concurrency);
    const generated = await Promise.all(
      batch.map(async ({ cardId, text }) => {
        try {
          const path = await generateAudio(text, cardId, {
            voiceId: options?.voiceId,
          });
          return { cardId, path };
        } catch (error) {
          console.error(`Failed to generate audio for card ${cardId}:`, error);
          return { cardId, path: "" };
        }
      })
    );

    for (const { cardId, path } of generated) {
      if (path) {
        results.set(cardId, path);
      }
    }

    // Small delay between batches to respect rate limits
    if (i + concurrency < items.length) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  return results;
}

/**
 * Check if audio exists for a card
 */
export function audioExists(cardId: string): boolean {
  const audioDir = getAudioDir();
  return existsSync(join(audioDir, `${cardId}.mp3`));
}

/**
 * Get the audio path for a card
 */
export function getAudioPath(cardId: string): string {
  const audioDir = getAudioDir();
  return join(audioDir, `${cardId}.mp3`);
}
