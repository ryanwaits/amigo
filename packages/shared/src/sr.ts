import type { SRState, Grade, GRADE_TO_QUALITY } from "./types";

/**
 * SM-2 Algorithm Implementation
 * Calculates the next review interval based on recall quality
 */
export function calculateNextReview(
  state: SRState,
  quality: 1 | 2 | 4 | 5
): SRState {
  let { interval, easeFactor, repetitions } = state;

  // Quality >= 3 means successful recall
  if (quality >= 3) {
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * easeFactor);
    }
    repetitions++;
  } else {
    // Failed - reset
    repetitions = 0;
    interval = 1;
  }

  // Update ease factor (minimum 1.3)
  easeFactor = Math.max(
    1.3,
    easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
  );

  return { interval, easeFactor, repetitions };
}

/**
 * Calculate the next due date based on interval
 */
export function getNextDueDate(interval: number): Date {
  const due = new Date();
  due.setDate(due.getDate() + interval);
  return due;
}

/**
 * Determine card status based on interval
 */
export function getStatusFromInterval(
  interval: number
): "learning" | "reviewing" | "mastered" {
  if (interval < 21) return "learning";
  if (interval < 60) return "reviewing";
  return "mastered";
}

/**
 * Create initial SR state for a new card
 */
export function createInitialSRState(): SRState {
  return {
    interval: 0,
    easeFactor: 2.5,
    repetitions: 0,
  };
}

/**
 * Convert grade string to quality number
 */
export function gradeToQuality(grade: Grade): 1 | 2 | 4 | 5 {
  const mapping: Record<Grade, 1 | 2 | 4 | 5> = {
    too_easy: 5,
    got_it: 4,
    hard: 2,
    no_clue: 1,
  };
  return mapping[grade];
}

/**
 * Check if a card is due for review
 */
export function isCardDue(dueDate: Date): boolean {
  return dueDate.getTime() <= Date.now();
}

/**
 * Calculate priority score for ordering due cards
 * Higher score = should review first
 */
export function calculatePriority(card: {
  dueDate: Date;
  easeFactor: number;
  interval: number;
}): number {
  const now = Date.now();
  const overdueDays = (now - card.dueDate.getTime()) / (1000 * 60 * 60 * 24);

  // Prioritize: more overdue, lower ease factor, shorter interval
  return overdueDays * 10 + (3 - card.easeFactor) + (1 / (card.interval + 1));
}

/**
 * Prioritize cards with active sprints
 * Sprint cards come first, then normal cards, both sorted by priority
 */
export function prioritizeCardsWithSprints<T extends {
  sprintId?: string;
  dueDate: Date;
  easeFactor: number;
  interval: number;
}>(
  cards: T[],
  activeSprintIds: string[]
): T[] {
  const activeSet = new Set(activeSprintIds);

  // Separate sprint and normal cards
  const sprintCards = cards.filter(c => c.sprintId && activeSet.has(c.sprintId));
  const normalCards = cards.filter(c => !c.sprintId || !activeSet.has(c.sprintId));

  // Sort each group by priority
  const sortByPriority = (a: T, b: T) => calculatePriority(b) - calculatePriority(a);
  sprintCards.sort(sortByPriority);
  normalCards.sort(sortByPriority);

  // Sprint cards first, then normal cards
  return [...sprintCards, ...normalCards];
}
