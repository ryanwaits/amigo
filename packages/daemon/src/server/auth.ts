import { sign, verify } from "hono/jwt";

// Secret for signing tokens - in production this should come from env
const JWT_SECRET = process.env.AMIGO_JWT_SECRET || "amigo-dev-secret-change-in-prod";

interface SessionPayload {
  sessionId: string;
  exp: number;
}

/**
 * Create a signed token for a session
 */
export async function createSessionToken(sessionId: string): Promise<string> {
  const payload: SessionPayload = {
    sessionId,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24, // 24 hours
  };

  return await sign(payload, JWT_SECRET);
}

/**
 * Verify and decode a session token
 */
export async function verifySessionToken(token: string): Promise<string | null> {
  try {
    const payload = await verify(token, JWT_SECRET) as SessionPayload;
    return payload.sessionId;
  } catch {
    return null;
  }
}

/**
 * Generate a review URL with signed token
 */
export async function generateReviewUrl(
  sessionId: string,
  baseUrl: string = "http://localhost:5173"
): Promise<string> {
  const token = await createSessionToken(sessionId);
  return `${baseUrl}/review/${token}`;
}
