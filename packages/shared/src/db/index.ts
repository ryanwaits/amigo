import { Database } from "bun:sqlite";
import { join } from "path";
import type { Card, Config, CardStatus, CardType, Conversation, ConversationTurn, ConversationWithTurns, Speaker } from "../types";
import { randomUUID } from "crypto";

// Default config values
const DEFAULT_CONFIG: Config = {
  claudeApiKey: "",
  elevenLabsApiKey: "",
  phoneNumber: "",
  newCardsPerDay: 10,
  reviewsPerSession: 10,
  minNotificationGap: 60,
};

export class AmigoDatabase {
  private db: Database;

  constructor(dbPath: string) {
    this.db = new Database(dbPath, { create: true });
    this.db.exec("PRAGMA journal_mode = WAL");
    this.init();
  }

  private init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS cards (
        id TEXT PRIMARY KEY,
        english TEXT NOT NULL,
        spanish TEXT NOT NULL,
        spanish_alt TEXT,
        audio_path TEXT NOT NULL DEFAULT '',
        type TEXT NOT NULL DEFAULT 'production' CHECK (type IN ('production', 'comprehension')),
        context TEXT,
        sprint_id TEXT,
        created_at INTEGER NOT NULL DEFAULT 0,
        interval INTEGER NOT NULL DEFAULT 0,
        ease_factor REAL NOT NULL DEFAULT 2.5,
        due_date INTEGER NOT NULL,
        repetitions INTEGER NOT NULL DEFAULT 0,
        last_review INTEGER,
        status TEXT NOT NULL DEFAULT 'learning' CHECK (status IN ('learning', 'reviewing', 'mastered', 'retired'))
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sprints (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        context TEXT,
        priority TEXT NOT NULL DEFAULT 'high' CHECK (priority IN ('high', 'normal')),
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
        duration_days INTEGER NOT NULL DEFAULT 7,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sync_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS daily_activity (
        date TEXT PRIMARY KEY,
        cards_reviewed INTEGER NOT NULL DEFAULT 0,
        cards_correct INTEGER NOT NULL DEFAULT 0,
        cards_new INTEGER NOT NULL DEFAULT 0,
        time_spent_seconds INTEGER NOT NULL DEFAULT 0
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        card_ids TEXT NOT NULL,
        graded_card_ids TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL,
        completed_at INTEGER,
        token TEXT
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        context TEXT,
        sprint_id TEXT,
        interval INTEGER NOT NULL DEFAULT 0,
        ease_factor REAL NOT NULL DEFAULT 2.5,
        due_date INTEGER NOT NULL,
        repetitions INTEGER NOT NULL DEFAULT 0,
        last_review INTEGER,
        status TEXT NOT NULL DEFAULT 'learning' CHECK (status IN ('learning', 'reviewing', 'mastered', 'retired')),
        created_at INTEGER NOT NULL,
        FOREIGN KEY (sprint_id) REFERENCES sprints(id)
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS conversation_turns (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        turn_order INTEGER NOT NULL,
        speaker TEXT NOT NULL CHECK (speaker IN ('them', 'you')),
        prompt TEXT NOT NULL,
        expected_response TEXT,
        expected_response_alt TEXT,
        hint TEXT,
        audio_path TEXT,
        FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
      );
    `);

    // Create indexes
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_cards_due ON cards(due_date, status)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_cards_status ON cards(status)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_cards_sprint ON cards(sprint_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_sprints_status ON sprints(status)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_sprints_expires ON sprints(expires_at)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_daily_activity_date ON daily_activity(date)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_created ON sessions(created_at)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_completed ON sessions(completed_at)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_conversations_due ON conversations(due_date, status)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_conversations_sprint ON conversations(sprint_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_conversation_turns_convo ON conversation_turns(conversation_id)`);
  }

  close() {
    this.db.close();
  }

  // ============ Cards ============

  createCard(card: Omit<Card, "id">): Card {
    const id = randomUUID();
    const now = card.createdAt.getTime();

    const stmt = this.db.prepare(`
      INSERT INTO cards (
        id, english, spanish, spanish_alt, audio_path,
        type, context, sprint_id, created_at,
        interval, ease_factor, due_date, repetitions, last_review, status
      ) VALUES (
        $id, $english, $spanish, $spanishAlt, $audioPath,
        $type, $context, $sprintId, $createdAt,
        $interval, $easeFactor, $dueDate, $repetitions, $lastReview, $status
      )
    `);
    stmt.run({
      $id: id,
      $english: card.english,
      $spanish: card.spanish,
      $spanishAlt: card.spanishAlt ?? null,
      $audioPath: card.audioPath,
      $type: card.type,
      $context: card.context ?? null,
      $sprintId: card.sprintId ?? null,
      $createdAt: now,
      $interval: card.interval,
      $easeFactor: card.easeFactor,
      $dueDate: card.dueDate.getTime(),
      $repetitions: card.repetitions,
      $lastReview: card.lastReview?.getTime() ?? null,
      $status: card.status,
    });

    return { ...card, id };
  }

  getCard(id: string): Card | null {
    const stmt = this.db.prepare("SELECT * FROM cards WHERE id = $id");
    const row = stmt.get({ $id: id }) as CardRow | null;
    return row ? this.rowToCard(row) : null;
  }

  getAllCards(): Card[] {
    const stmt = this.db.prepare("SELECT * FROM cards ORDER BY due_date");
    const rows = stmt.all() as CardRow[];
    return rows.map((row) => this.rowToCard(row));
  }

  getDueCards(limit?: number): Card[] {
    const now = Date.now();
    let query = `
      SELECT * FROM cards
      WHERE due_date <= $now AND status != 'retired'
      ORDER BY due_date
    `;
    if (limit) query += ` LIMIT ${limit}`;

    const stmt = this.db.prepare(query);
    const rows = stmt.all({ $now: now }) as CardRow[];
    return rows.map((row) => this.rowToCard(row));
  }

  getCardsByStatus(status: CardStatus): Card[] {
    const stmt = this.db.prepare(
      "SELECT * FROM cards WHERE status = $status ORDER BY due_date"
    );
    const rows = stmt.all({ $status: status }) as CardRow[];
    return rows.map((row) => this.rowToCard(row));
  }

  getCardsBySprint(sprintId: string): Card[] {
    const stmt = this.db.prepare(
      "SELECT * FROM cards WHERE sprint_id = $sprintId ORDER BY due_date"
    );
    const rows = stmt.all({ $sprintId: sprintId }) as CardRow[];
    return rows.map((row) => this.rowToCard(row));
  }

  countCardsByStatus(): Record<CardStatus, number> {
    const stmt = this.db.prepare(
      "SELECT status, COUNT(*) as count FROM cards GROUP BY status"
    );
    const rows = stmt.all() as { status: CardStatus; count: number }[];

    const counts: Record<CardStatus, number> = {
      learning: 0,
      reviewing: 0,
      mastered: 0,
      retired: 0,
    };
    for (const row of rows) {
      counts[row.status] = row.count;
    }
    return counts;
  }

  updateCard(id: string, updates: Partial<Omit<Card, "id">>): Card | null {
    const card = this.getCard(id);
    if (!card) return null;

    const updated = { ...card, ...updates };
    const stmt = this.db.prepare(`
      UPDATE cards SET
        english = $english, spanish = $spanish, spanish_alt = $spanishAlt, audio_path = $audioPath,
        type = $type, context = $context, sprint_id = $sprintId, created_at = $createdAt,
        interval = $interval, ease_factor = $easeFactor, due_date = $dueDate,
        repetitions = $repetitions, last_review = $lastReview, status = $status
      WHERE id = $id
    `);

    stmt.run({
      $id: id,
      $english: updated.english,
      $spanish: updated.spanish,
      $spanishAlt: updated.spanishAlt ?? null,
      $audioPath: updated.audioPath,
      $type: updated.type,
      $context: updated.context ?? null,
      $sprintId: updated.sprintId ?? null,
      $createdAt: updated.createdAt.getTime(),
      $interval: updated.interval,
      $easeFactor: updated.easeFactor,
      $dueDate: updated.dueDate.getTime(),
      $repetitions: updated.repetitions,
      $lastReview: updated.lastReview?.getTime() ?? null,
      $status: updated.status,
    });

    return updated;
  }

  deleteCard(id: string): boolean {
    const stmt = this.db.prepare("DELETE FROM cards WHERE id = $id");
    const result = stmt.run({ $id: id });
    return result.changes > 0;
  }

  cardExistsByPhrase(english: string): boolean {
    const stmt = this.db.prepare(
      "SELECT 1 FROM cards WHERE english = $english LIMIT 1"
    );
    return stmt.get({ $english: english }) !== null;
  }

  private rowToCard(row: CardRow): Card {
    return {
      id: row.id,
      english: row.english,
      spanish: row.spanish,
      spanishAlt: row.spanish_alt ?? undefined,
      audioPath: row.audio_path,
      type: row.type as CardType,
      context: row.context ?? undefined,
      sprintId: row.sprint_id ?? undefined,
      createdAt: new Date(row.created_at),
      interval: row.interval,
      easeFactor: row.ease_factor,
      dueDate: new Date(row.due_date),
      repetitions: row.repetitions,
      lastReview: row.last_review ? new Date(row.last_review) : undefined,
      status: row.status as CardStatus,
    };
  }

  getAllPhrases(): string[] {
    const stmt = this.db.prepare("SELECT english FROM cards");
    const rows = stmt.all() as { english: string }[];
    return rows.map((r) => r.english);
  }

  getLearningCardCount(): number {
    const stmt = this.db.prepare(
      "SELECT COUNT(*) as count FROM cards WHERE status = 'learning'"
    );
    const result = stmt.get() as { count: number };
    return result.count;
  }

  // ============ Sprints ============

  createSprint(sprint: Omit<Sprint, "id">): Sprint {
    const id = randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO sprints (id, name, context, priority, status, duration_days, created_at, expires_at)
      VALUES ($id, $name, $context, $priority, $status, $durationDays, $createdAt, $expiresAt)
    `);

    stmt.run({
      $id: id,
      $name: sprint.name,
      $context: sprint.context ?? null,
      $priority: sprint.priority,
      $status: sprint.status,
      $durationDays: sprint.durationDays,
      $createdAt: sprint.createdAt.getTime(),
      $expiresAt: sprint.expiresAt.getTime(),
    });

    return { ...sprint, id };
  }

  getSprint(id: string): Sprint | null {
    const stmt = this.db.prepare("SELECT * FROM sprints WHERE id = $id");
    const row = stmt.get({ $id: id }) as SprintRow | null;
    return row ? this.rowToSprint(row) : null;
  }

  getAllSprints(): Sprint[] {
    const stmt = this.db.prepare("SELECT * FROM sprints ORDER BY created_at DESC");
    const rows = stmt.all() as SprintRow[];
    return rows.map((row) => this.rowToSprint(row));
  }

  getActiveSprints(): Sprint[] {
    const now = Date.now();
    const stmt = this.db.prepare(`
      SELECT * FROM sprints
      WHERE status = 'active' AND expires_at > $now
      ORDER BY created_at DESC
    `);
    const rows = stmt.all({ $now: now }) as SprintRow[];
    return rows.map((row) => this.rowToSprint(row));
  }

  getCompletedSprints(): Sprint[] {
    const stmt = this.db.prepare(`
      SELECT * FROM sprints WHERE status = 'completed'
      ORDER BY created_at DESC
    `);
    const rows = stmt.all() as SprintRow[];
    return rows.map((row) => this.rowToSprint(row));
  }

  updateSprint(id: string, updates: Partial<Omit<Sprint, "id">>): Sprint | null {
    const sprint = this.getSprint(id);
    if (!sprint) return null;

    const updated = { ...sprint, ...updates };
    const stmt = this.db.prepare(`
      UPDATE sprints SET
        name = $name, context = $context, priority = $priority, status = $status,
        duration_days = $durationDays, created_at = $createdAt, expires_at = $expiresAt
      WHERE id = $id
    `);

    stmt.run({
      $id: id,
      $name: updated.name,
      $context: updated.context ?? null,
      $priority: updated.priority,
      $status: updated.status,
      $durationDays: updated.durationDays,
      $createdAt: updated.createdAt.getTime(),
      $expiresAt: updated.expiresAt.getTime(),
    });

    return updated;
  }

  completeSprint(id: string): Sprint | null {
    return this.updateSprint(id, { status: "completed" });
  }

  // Check and auto-complete expired sprints
  expireOldSprints(): number {
    const now = Date.now();
    const stmt = this.db.prepare(`
      UPDATE sprints SET status = 'completed'
      WHERE status = 'active' AND expires_at <= $now
    `);
    const result = stmt.run({ $now: now });
    return result.changes;
  }

  private rowToSprint(row: SprintRow): Sprint {
    return {
      id: row.id,
      name: row.name,
      context: row.context ?? undefined,
      priority: row.priority as "high" | "normal",
      status: row.status as "active" | "completed",
      durationDays: row.duration_days,
      createdAt: new Date(row.created_at),
      expiresAt: new Date(row.expires_at),
    };
  }

  // ============ Config ============

  getConfig(): Config {
    const stmt = this.db.prepare("SELECT key, value FROM config");
    const rows = stmt.all() as { key: string; value: string }[];

    const config = { ...DEFAULT_CONFIG };
    for (const row of rows) {
      const key = row.key as keyof Config;
      if (key in config) {
        try {
          (config as Record<string, unknown>)[key] = JSON.parse(row.value);
        } catch {
          (config as Record<string, unknown>)[key] = row.value;
        }
      }
    }
    return config;
  }

  setConfig<K extends keyof Config>(key: K, value: Config[K]): void {
    const stmt = this.db.prepare(`
      INSERT INTO config (key, value) VALUES ($key, $value)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);
    const serialized =
      typeof value === "string" ? value : JSON.stringify(value);
    stmt.run({ $key: key, $value: serialized });
  }

  setFullConfig(config: Partial<Config>): void {
    const upsert = this.db.prepare(`
      INSERT INTO config (key, value) VALUES ($key, $value)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);

    this.db.transaction(() => {
      for (const [key, value] of Object.entries(config)) {
        const serialized =
          typeof value === "string" ? value : JSON.stringify(value);
        upsert.run({ $key: key, $value: serialized });
      }
    })();
  }

  // ============ Sync State ============

  getSyncState(key: string): string | null {
    const stmt = this.db.prepare("SELECT value FROM sync_state WHERE key = $key");
    const row = stmt.get({ $key: key }) as { value: string } | null;
    return row?.value ?? null;
  }

  setSyncState(key: string, value: string): void {
    const stmt = this.db.prepare(`
      INSERT INTO sync_state (key, value) VALUES ($key, $value)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);
    stmt.run({ $key: key, $value: value });
  }

  // ============ Daily Activity / Streaks ============

  private getDateString(date: Date = new Date()): string {
    return date.toISOString().split("T")[0]; // YYYY-MM-DD
  }

  recordReview(correct: boolean): void {
    const date = this.getDateString();
    const stmt = this.db.prepare(`
      INSERT INTO daily_activity (date, cards_reviewed, cards_correct)
      VALUES ($date, 1, $correct)
      ON CONFLICT(date) DO UPDATE SET
        cards_reviewed = cards_reviewed + 1,
        cards_correct = cards_correct + $correct
    `);
    stmt.run({ $date: date, $correct: correct ? 1 : 0 });
  }

  recordNewCard(): void {
    const date = this.getDateString();
    const stmt = this.db.prepare(`
      INSERT INTO daily_activity (date, cards_new)
      VALUES ($date, 1)
      ON CONFLICT(date) DO UPDATE SET
        cards_new = cards_new + 1
    `);
    stmt.run({ $date: date });
  }

  getDailyActivity(date: Date = new Date()): DailyActivity | null {
    const dateStr = this.getDateString(date);
    const stmt = this.db.prepare(
      "SELECT * FROM daily_activity WHERE date = $date"
    );
    const row = stmt.get({ $date: dateStr }) as DailyActivityRow | null;
    return row ? this.rowToDailyActivity(row) : null;
  }

  getStreak(): { current: number; longest: number } {
    // Get all activity dates, ordered descending
    const stmt = this.db.prepare(
      "SELECT date FROM daily_activity WHERE cards_reviewed > 0 ORDER BY date DESC"
    );
    const rows = stmt.all() as { date: string }[];

    if (rows.length === 0) {
      return { current: 0, longest: 0 };
    }

    const dates = rows.map((r) => r.date);
    const today = this.getDateString();
    const yesterday = this.getDateString(
      new Date(Date.now() - 24 * 60 * 60 * 1000)
    );

    // Calculate current streak
    let current = 0;
    const startDate = dates[0] === today || dates[0] === yesterday ? dates[0] : null;

    if (startDate) {
      current = 1;
      let prevDate = new Date(startDate);

      for (let i = 1; i < dates.length; i++) {
        const expectedPrev = new Date(prevDate);
        expectedPrev.setDate(expectedPrev.getDate() - 1);
        const expectedStr = this.getDateString(expectedPrev);

        if (dates[i] === expectedStr) {
          current++;
          prevDate = expectedPrev;
        } else {
          break;
        }
      }
    }

    // Calculate longest streak
    let longest = 0;
    let tempStreak = 1;

    for (let i = 1; i < dates.length; i++) {
      const prev = new Date(dates[i - 1]);
      prev.setDate(prev.getDate() - 1);
      const expectedStr = this.getDateString(prev);

      if (dates[i] === expectedStr) {
        tempStreak++;
      } else {
        longest = Math.max(longest, tempStreak);
        tempStreak = 1;
      }
    }
    longest = Math.max(longest, tempStreak, current);

    return { current, longest };
  }

  getWeeklyStats(): {
    reviewed: number;
    correct: number;
    newCards: number;
    retention: number;
    daysActive: number;
  } {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekAgoStr = this.getDateString(weekAgo);

    const stmt = this.db.prepare(`
      SELECT
        SUM(cards_reviewed) as reviewed,
        SUM(cards_correct) as correct,
        SUM(cards_new) as new_cards,
        COUNT(*) as days_active
      FROM daily_activity
      WHERE date >= $weekAgo
    `);
    const row = stmt.get({ $weekAgo: weekAgoStr }) as {
      reviewed: number | null;
      correct: number | null;
      new_cards: number | null;
      days_active: number;
    };

    const reviewed = row.reviewed ?? 0;
    const correct = row.correct ?? 0;

    return {
      reviewed,
      correct,
      newCards: row.new_cards ?? 0,
      retention: reviewed > 0 ? Math.round((correct / reviewed) * 100) : 0,
      daysActive: row.days_active,
    };
  }

  private rowToDailyActivity(row: DailyActivityRow): DailyActivity {
    return {
      date: row.date,
      cardsReviewed: row.cards_reviewed,
      cardsCorrect: row.cards_correct,
      cardsNew: row.cards_new,
      timeSpentSeconds: row.time_spent_seconds,
    };
  }

  // ============ Sessions ============

  createSession(id: string, cardIds: string[], token?: string): DbSession {
    const now = Date.now();
    const stmt = this.db.prepare(`
      INSERT INTO sessions (id, card_ids, graded_card_ids, created_at, token)
      VALUES ($id, $cardIds, '[]', $createdAt, $token)
    `);
    stmt.run({
      $id: id,
      $cardIds: JSON.stringify(cardIds),
      $createdAt: now,
      $token: token ?? null,
    });
    return {
      id,
      cardIds,
      gradedCardIds: [],
      createdAt: new Date(now),
      completedAt: undefined,
      token,
    };
  }

  getSession(id: string): DbSession | null {
    const stmt = this.db.prepare("SELECT * FROM sessions WHERE id = $id");
    const row = stmt.get({ $id: id }) as SessionRow | null;
    return row ? this.rowToSession(row) : null;
  }

  getSessionByToken(token: string): DbSession | null {
    const stmt = this.db.prepare("SELECT * FROM sessions WHERE token = $token");
    const row = stmt.get({ $token: token }) as SessionRow | null;
    return row ? this.rowToSession(row) : null;
  }

  getIncompleteSessions(): DbSession[] {
    const stmt = this.db.prepare(`
      SELECT * FROM sessions
      WHERE completed_at IS NULL
      ORDER BY created_at DESC
    `);
    const rows = stmt.all() as SessionRow[];
    return rows.map((row) => this.rowToSession(row));
  }

  getLatestIncompleteSession(): DbSession | null {
    const stmt = this.db.prepare(`
      SELECT * FROM sessions
      WHERE completed_at IS NULL
      ORDER BY created_at DESC
      LIMIT 1
    `);
    const row = stmt.get() as SessionRow | null;
    return row ? this.rowToSession(row) : null;
  }

  markCardGraded(sessionId: string, cardId: string): void {
    const session = this.getSession(sessionId);
    if (!session) return;

    if (!session.gradedCardIds.includes(cardId)) {
      session.gradedCardIds.push(cardId);
      const stmt = this.db.prepare(`
        UPDATE sessions SET graded_card_ids = $gradedCardIds WHERE id = $id
      `);
      stmt.run({
        $id: sessionId,
        $gradedCardIds: JSON.stringify(session.gradedCardIds),
      });
    }
  }

  completeSession(sessionId: string): void {
    const stmt = this.db.prepare(`
      UPDATE sessions SET completed_at = $completedAt WHERE id = $id
    `);
    stmt.run({ $id: sessionId, $completedAt: Date.now() });
  }

  cleanupOldSessions(maxAgeMs: number = 7 * 24 * 60 * 60 * 1000): number {
    const cutoff = Date.now() - maxAgeMs;
    const stmt = this.db.prepare(`
      DELETE FROM sessions WHERE created_at < $cutoff
    `);
    const result = stmt.run({ $cutoff: cutoff });
    return result.changes;
  }

  private rowToSession(row: SessionRow): DbSession {
    return {
      id: row.id,
      cardIds: JSON.parse(row.card_ids),
      gradedCardIds: JSON.parse(row.graded_card_ids),
      createdAt: new Date(row.created_at),
      completedAt: row.completed_at ? new Date(row.completed_at) : undefined,
      token: row.token ?? undefined,
    };
  }

  // ============ Conversations ============

  createConversation(convo: Omit<Conversation, "id">): Conversation {
    const id = randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO conversations (
        id, name, context, sprint_id,
        interval, ease_factor, due_date, repetitions, last_review, status,
        created_at
      ) VALUES (
        $id, $name, $context, $sprintId,
        $interval, $easeFactor, $dueDate, $repetitions, $lastReview, $status,
        $createdAt
      )
    `);

    stmt.run({
      $id: id,
      $name: convo.name,
      $context: convo.context ?? null,
      $sprintId: convo.sprintId ?? null,
      $interval: convo.interval,
      $easeFactor: convo.easeFactor,
      $dueDate: convo.dueDate.getTime(),
      $repetitions: convo.repetitions,
      $lastReview: convo.lastReview?.getTime() ?? null,
      $status: convo.status,
      $createdAt: convo.createdAt.getTime(),
    });

    return { ...convo, id };
  }

  getConversation(id: string): Conversation | null {
    const stmt = this.db.prepare("SELECT * FROM conversations WHERE id = $id");
    const row = stmt.get({ $id: id }) as ConversationRow | null;
    return row ? this.rowToConversation(row) : null;
  }

  getConversationWithTurns(id: string): ConversationWithTurns | null {
    const convo = this.getConversation(id);
    if (!convo) return null;

    const turns = this.getConversationTurns(id);
    return { ...convo, turns };
  }

  getAllConversations(): Conversation[] {
    const stmt = this.db.prepare("SELECT * FROM conversations ORDER BY due_date");
    const rows = stmt.all() as ConversationRow[];
    return rows.map((row) => this.rowToConversation(row));
  }

  getDueConversations(limit?: number): ConversationWithTurns[] {
    const now = Date.now();
    let query = `
      SELECT * FROM conversations
      WHERE due_date <= $now AND status != 'retired'
      ORDER BY due_date
    `;
    if (limit) query += ` LIMIT ${limit}`;

    const stmt = this.db.prepare(query);
    const rows = stmt.all({ $now: now }) as ConversationRow[];

    return rows.map((row) => {
      const convo = this.rowToConversation(row);
      const turns = this.getConversationTurns(convo.id);
      return { ...convo, turns };
    });
  }

  getConversationsBySprint(sprintId: string): Conversation[] {
    const stmt = this.db.prepare(
      "SELECT * FROM conversations WHERE sprint_id = $sprintId ORDER BY due_date"
    );
    const rows = stmt.all({ $sprintId: sprintId }) as ConversationRow[];
    return rows.map((row) => this.rowToConversation(row));
  }

  updateConversation(id: string, updates: Partial<Omit<Conversation, "id">>): Conversation | null {
    const convo = this.getConversation(id);
    if (!convo) return null;

    const updated = { ...convo, ...updates };
    const stmt = this.db.prepare(`
      UPDATE conversations SET
        name = $name, context = $context, sprint_id = $sprintId,
        interval = $interval, ease_factor = $easeFactor, due_date = $dueDate,
        repetitions = $repetitions, last_review = $lastReview, status = $status,
        created_at = $createdAt
      WHERE id = $id
    `);

    stmt.run({
      $id: id,
      $name: updated.name,
      $context: updated.context ?? null,
      $sprintId: updated.sprintId ?? null,
      $interval: updated.interval,
      $easeFactor: updated.easeFactor,
      $dueDate: updated.dueDate.getTime(),
      $repetitions: updated.repetitions,
      $lastReview: updated.lastReview?.getTime() ?? null,
      $status: updated.status,
      $createdAt: updated.createdAt.getTime(),
    });

    return updated;
  }

  deleteConversation(id: string): boolean {
    // Turns are deleted automatically via ON DELETE CASCADE
    const stmt = this.db.prepare("DELETE FROM conversations WHERE id = $id");
    const result = stmt.run({ $id: id });
    return result.changes > 0;
  }

  countConversationsByStatus(): Record<CardStatus, number> {
    const stmt = this.db.prepare(
      "SELECT status, COUNT(*) as count FROM conversations GROUP BY status"
    );
    const rows = stmt.all() as { status: CardStatus; count: number }[];

    const counts: Record<CardStatus, number> = {
      learning: 0,
      reviewing: 0,
      mastered: 0,
      retired: 0,
    };
    for (const row of rows) {
      counts[row.status] = row.count;
    }
    return counts;
  }

  private rowToConversation(row: ConversationRow): Conversation {
    return {
      id: row.id,
      name: row.name,
      context: row.context ?? undefined,
      sprintId: row.sprint_id ?? undefined,
      interval: row.interval,
      easeFactor: row.ease_factor,
      dueDate: new Date(row.due_date),
      repetitions: row.repetitions,
      lastReview: row.last_review ? new Date(row.last_review) : undefined,
      status: row.status as CardStatus,
      createdAt: new Date(row.created_at),
    };
  }

  // ============ Conversation Turns ============

  createConversationTurn(turn: Omit<ConversationTurn, "id">): ConversationTurn {
    const id = randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO conversation_turns (
        id, conversation_id, turn_order, speaker, prompt,
        expected_response, expected_response_alt, hint, audio_path
      ) VALUES (
        $id, $conversationId, $turnOrder, $speaker, $prompt,
        $expectedResponse, $expectedResponseAlt, $hint, $audioPath
      )
    `);

    stmt.run({
      $id: id,
      $conversationId: turn.conversationId,
      $turnOrder: turn.turnOrder,
      $speaker: turn.speaker,
      $prompt: turn.prompt,
      $expectedResponse: turn.expectedResponse ?? null,
      $expectedResponseAlt: turn.expectedResponseAlt ?? null,
      $hint: turn.hint ?? null,
      $audioPath: turn.audioPath ?? null,
    });

    return { ...turn, id };
  }

  getConversationTurns(conversationId: string): ConversationTurn[] {
    const stmt = this.db.prepare(
      "SELECT * FROM conversation_turns WHERE conversation_id = $conversationId ORDER BY turn_order"
    );
    const rows = stmt.all({ $conversationId: conversationId }) as ConversationTurnRow[];
    return rows.map((row) => this.rowToConversationTurn(row));
  }

  deleteConversationTurns(conversationId: string): number {
    const stmt = this.db.prepare("DELETE FROM conversation_turns WHERE conversation_id = $conversationId");
    const result = stmt.run({ $conversationId: conversationId });
    return result.changes;
  }

  private rowToConversationTurn(row: ConversationTurnRow): ConversationTurn {
    return {
      id: row.id,
      conversationId: row.conversation_id,
      turnOrder: row.turn_order,
      speaker: row.speaker as Speaker,
      prompt: row.prompt,
      expectedResponse: row.expected_response ?? undefined,
      expectedResponseAlt: row.expected_response_alt ?? undefined,
      hint: row.hint ?? undefined,
      audioPath: row.audio_path ?? undefined,
    };
  }
}

// Row types for SQLite
interface CardRow {
  id: string;
  english: string;
  spanish: string;
  spanish_alt: string | null;
  audio_path: string;
  type: string;
  context: string | null;
  sprint_id: string | null;
  created_at: number;
  interval: number;
  ease_factor: number;
  due_date: number;
  repetitions: number;
  last_review: number | null;
  status: string;
}

interface SprintRow {
  id: string;
  name: string;
  context: string | null;
  priority: string;
  status: string;
  duration_days: number;
  created_at: number;
  expires_at: number;
}

interface DailyActivityRow {
  date: string;
  cards_reviewed: number;
  cards_correct: number;
  cards_new: number;
  time_spent_seconds: number;
}

interface SessionRow {
  id: string;
  card_ids: string;
  graded_card_ids: string;
  created_at: number;
  completed_at: number | null;
  token: string | null;
}

interface ConversationRow {
  id: string;
  name: string;
  context: string | null;
  sprint_id: string | null;
  interval: number;
  ease_factor: number;
  due_date: number;
  repetitions: number;
  last_review: number | null;
  status: string;
  created_at: number;
}

interface ConversationTurnRow {
  id: string;
  conversation_id: string;
  turn_order: number;
  speaker: string;
  prompt: string;
  expected_response: string | null;
  expected_response_alt: string | null;
  hint: string | null;
  audio_path: string | null;
}

export interface DailyActivity {
  date: string;
  cardsReviewed: number;
  cardsCorrect: number;
  cardsNew: number;
  timeSpentSeconds: number;
}

export interface DbSession {
  id: string;
  cardIds: string[];
  gradedCardIds: string[];
  createdAt: Date;
  completedAt?: Date;
  token?: string;
}

// Sprint interface (also exported from types.ts, but needed here for DB operations)
export interface Sprint {
  id: string;
  name: string;
  context?: string;
  priority: "high" | "normal";
  status: "active" | "completed";
  durationDays: number;
  createdAt: Date;
  expiresAt: Date;
}

// Singleton for app-wide database access
let dbInstance: AmigoDatabase | null = null;

export function getDatabase(dbPath?: string): AmigoDatabase {
  if (!dbInstance) {
    const path = dbPath ?? join(process.env.HOME ?? "~", ".amigo", "amigo.db");
    dbInstance = new AmigoDatabase(path);
  }
  return dbInstance;
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
