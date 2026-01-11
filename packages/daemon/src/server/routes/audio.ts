import { Hono } from "hono";
import { readFileSync, existsSync } from "fs";
import { getDatabase } from "@amigo/shared";

const audio = new Hono();

// Stream audio file for a card
audio.get("/:cardId", async (c) => {
  const cardId = c.req.param("cardId");

  // Get card from database
  const db = getDatabase();
  const card = db.getCard(cardId);

  if (!card) {
    return c.json({ error: "Card not found" }, 404);
  }

  if (!card.audioPath) {
    return c.json({ error: "No audio for this card" }, 404);
  }

  // Check if file exists
  if (!existsSync(card.audioPath)) {
    return c.json({ error: "Audio file not found" }, 404);
  }

  try {
    // Read and serve the audio file
    const audioBuffer = readFileSync(card.audioPath);

    return new Response(audioBuffer, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": audioBuffer.length.toString(),
        "Cache-Control": "public, max-age=31536000", // Cache for 1 year
      },
    });
  } catch (error) {
    console.error("Error serving audio:", error);
    return c.json({ error: "Failed to serve audio" }, 500);
  }
});

export { audio };
