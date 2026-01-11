#!/usr/bin/env bun

import { Command } from "commander";
import { getDatabase, closeDatabase, type Grade, type CardType, type Speaker } from "@amigo/shared";
import {
  getDueCards,
  recordGrade,
  getStats,
  startServer,
} from "@amigo/daemon";

const program = new Command();

program
  .name("amigo")
  .description("Spanish learning through personalized training sprints")
  .version("0.2.0");

// Status command
program
  .command("status")
  .description("Show current learning status")
  .action(() => {
    const db = getDatabase();
    const stats = getStats();
    const streak = db.getStreak();
    const activeSprints = db.getActiveSprints();

    console.log("\n🇲🇽 Amigo Status\n");

    // Streak display
    if (streak.current > 0) {
      console.log(`Streak: ${streak.current} day${streak.current > 1 ? "s" : ""} 🔥`);
      if (streak.longest > streak.current) {
        console.log(`  Best: ${streak.longest} days`);
      }
      console.log("");
    }

    console.log("Cards:");
    console.log(`  Learning:  ${stats.learning}`);
    console.log(`  Reviewing: ${stats.reviewing}`);
    console.log(`  Mastered:  ${stats.mastered}`);
    console.log(`  Total:     ${stats.totalCards}`);

    console.log(`\nDue now: ${stats.dueNow} cards`);

    // Active sprints
    if (activeSprints.length > 0) {
      console.log(`\nActive Sprints: ${activeSprints.length}`);
      for (const sprint of activeSprints) {
        const cards = db.getCardsBySprint(sprint.id);
        const daysLeft = Math.ceil((sprint.expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
        console.log(`  • ${sprint.name} (${cards.length} cards, ${daysLeft}d left)`);
      }
    }

    console.log("");
    closeDatabase();
  });

// Cards command group
const cardsCmd = program.command("cards").description("Manage cards");

cardsCmd
  .command("list")
  .description("List cards")
  .option("--due", "Show only due cards")
  .option("--status <status>", "Filter by status (learning, reviewing, mastered)")
  .option("--sprint <id>", "Filter by sprint ID")
  .action((options) => {
    const db = getDatabase();

    let cards;
    if (options.due) {
      cards = getDueCards();
    } else if (options.sprint) {
      cards = db.getCardsBySprint(options.sprint);
    } else if (options.status) {
      cards = db.getCardsByStatus(options.status);
    } else {
      cards = db.getAllCards();
    }

    if (cards.length === 0) {
      console.log("No cards found.");
    } else {
      console.log(`\nFound ${cards.length} cards:\n`);
      for (const card of cards) {
        const dueIn = Math.round(
          (card.dueDate.getTime() - Date.now()) / 1000 / 60 / 60
        );
        const dueStr = dueIn <= 0 ? "due now" : `due in ${dueIn}h`;
        const sprintStr = card.sprintId ? ` [sprint]` : "";
        console.log(
          `  "${card.english}" → "${card.spanish}" [${card.status}, ${dueStr}]${sprintStr}`
        );
      }
    }

    closeDatabase();
  });

cardsCmd
  .command("add")
  .description("Add cards from JSON (reads from stdin)")
  .option("--sprint <id>", "Associate cards with a sprint")
  .action(async (options) => {
    const db = getDatabase();

    // Read JSON from stdin
    let input = "";
    for await (const chunk of Bun.stdin.stream()) {
      input += new TextDecoder().decode(chunk);
    }

    if (!input.trim()) {
      console.error("Error: No input provided. Pipe JSON to stdin.");
      console.log("\nExample:");
      console.log('  echo \'[{"english": "Hello", "spanish": "Hola"}]\' | amigo cards add');
      closeDatabase();
      process.exit(1);
    }

    let cards;
    try {
      cards = JSON.parse(input);
      if (!Array.isArray(cards)) {
        cards = [cards];
      }
    } catch (e) {
      console.error("Error: Invalid JSON input");
      closeDatabase();
      process.exit(1);
    }

    // Validate sprint exists if specified
    if (options.sprint) {
      const sprint = db.getSprint(options.sprint);
      if (!sprint) {
        console.error(`Error: Sprint not found: ${options.sprint}`);
        closeDatabase();
        process.exit(1);
      }
    }

    let added = 0;
    const now = new Date();

    for (const card of cards) {
      if (!card.english || !card.spanish) {
        console.warn(`Skipping card: missing english or spanish field`);
        continue;
      }

      // Check for duplicates
      if (db.cardExistsByPhrase(card.english)) {
        console.warn(`Skipping duplicate: "${card.english}"`);
        continue;
      }

      db.createCard({
        english: card.english,
        spanish: card.spanish,
        spanishAlt: card.spanishAlt || card.alt,
        audioPath: card.audioPath || "",
        type: (card.type as CardType) || "production",
        context: card.context,
        sprintId: options.sprint,
        createdAt: now,
        interval: 0,
        easeFactor: 2.5,
        dueDate: now,
        repetitions: 0,
        status: "learning",
      });

      db.recordNewCard();
      added++;
    }

    console.log(`Added ${added} card${added !== 1 ? "s" : ""}${options.sprint ? ` to sprint ${options.sprint}` : ""}`);
    closeDatabase();
  });

// Sprint command group
const sprintCmd = program.command("sprint").description("Manage training sprints");

sprintCmd
  .command("create <name>")
  .description("Create a new sprint")
  .option("-d, --duration <days>", "Duration in days", "7")
  .option("-c, --context <text>", "Context/description for the sprint")
  .action((name: string, options) => {
    const db = getDatabase();
    const duration = parseInt(options.duration, 10);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + duration * 24 * 60 * 60 * 1000);

    const sprint = db.createSprint({
      name,
      context: options.context,
      priority: "high",
      status: "active",
      durationDays: duration,
      createdAt: now,
      expiresAt,
    });

    console.log(`\nCreated sprint: ${sprint.id}`);
    console.log(`  Name: ${sprint.name}`);
    console.log(`  Duration: ${duration} days`);
    console.log(`  Expires: ${expiresAt.toLocaleDateString()}`);
    if (options.context) {
      console.log(`  Context: ${options.context}`);
    }
    console.log(`\nAdd cards with:`);
    console.log(`  echo '[...]' | amigo cards add --sprint ${sprint.id}`);
    console.log("");

    closeDatabase();
  });

sprintCmd
  .command("list")
  .description("List sprints")
  .option("--active", "Show only active sprints")
  .option("--completed", "Show only completed sprints")
  .action((options) => {
    const db = getDatabase();

    // Auto-expire old sprints
    db.expireOldSprints();

    let sprints;
    if (options.active) {
      sprints = db.getActiveSprints();
    } else if (options.completed) {
      sprints = db.getCompletedSprints();
    } else {
      sprints = db.getAllSprints();
    }

    if (sprints.length === 0) {
      console.log("No sprints found.");
      closeDatabase();
      return;
    }

    console.log(`\nFound ${sprints.length} sprint${sprints.length !== 1 ? "s" : ""}:\n`);

    for (const sprint of sprints) {
      const cards = db.getCardsBySprint(sprint.id);
      const statusIcon = sprint.status === "active" ? "🟢" : "⚪";
      const daysLeft = Math.ceil((sprint.expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      const timeStr = sprint.status === "active" ? `${daysLeft}d left` : "completed";

      console.log(`${statusIcon} ${sprint.name}`);
      console.log(`   ID: ${sprint.id}`);
      console.log(`   Cards: ${cards.length}`);
      console.log(`   Status: ${timeStr}`);
      console.log("");
    }

    closeDatabase();
  });

sprintCmd
  .command("show <id>")
  .description("Show sprint details")
  .action((id: string) => {
    const db = getDatabase();
    const sprint = db.getSprint(id);

    if (!sprint) {
      console.error(`Sprint not found: ${id}`);
      closeDatabase();
      process.exit(1);
    }

    const cards = db.getCardsBySprint(id);
    const dueCards = cards.filter(c => c.dueDate <= new Date());
    const masteredCards = cards.filter(c => c.status === "mastered");
    const daysLeft = Math.ceil((sprint.expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

    console.log(`\n📚 ${sprint.name}\n`);
    console.log(`ID: ${sprint.id}`);
    console.log(`Status: ${sprint.status}`);
    console.log(`Duration: ${sprint.durationDays} days`);
    console.log(`Created: ${sprint.createdAt.toLocaleDateString()}`);
    console.log(`Expires: ${sprint.expiresAt.toLocaleDateString()} (${daysLeft}d left)`);

    if (sprint.context) {
      console.log(`\nContext: ${sprint.context}`);
    }

    console.log(`\nProgress:`);
    console.log(`  Total cards: ${cards.length}`);
    console.log(`  Due now: ${dueCards.length}`);
    console.log(`  Mastered: ${masteredCards.length}/${cards.length} (${cards.length > 0 ? Math.round(masteredCards.length / cards.length * 100) : 0}%)`);

    if (cards.length > 0 && cards.length <= 10) {
      console.log(`\nCards:`);
      for (const card of cards) {
        const dueIn = Math.round((card.dueDate.getTime() - Date.now()) / 1000 / 60 / 60);
        const dueStr = dueIn <= 0 ? "due" : `${dueIn}h`;
        console.log(`  • "${card.english}" → "${card.spanish}" [${card.status}, ${dueStr}]`);
      }
    }

    console.log("");
    closeDatabase();
  });

sprintCmd
  .command("complete <id>")
  .description("Complete a sprint (cards move to normal rotation)")
  .action((id: string) => {
    const db = getDatabase();
    const sprint = db.getSprint(id);

    if (!sprint) {
      console.error(`Sprint not found: ${id}`);
      closeDatabase();
      process.exit(1);
    }

    if (sprint.status === "completed") {
      console.log(`Sprint already completed: ${sprint.name}`);
      closeDatabase();
      return;
    }

    db.completeSprint(id);
    const cards = db.getCardsBySprint(id);

    console.log(`\n✓ Completed sprint: ${sprint.name}`);
    console.log(`  ${cards.length} cards moved to normal rotation`);
    console.log("");

    closeDatabase();
  });

// Conversation command group
const convoCmd = program.command("convo").description("Manage conversation challenges");

convoCmd
  .command("list")
  .description("List conversations")
  .option("--due", "Show only due conversations")
  .option("--sprint <id>", "Filter by sprint ID")
  .action((options) => {
    const db = getDatabase();

    let convos;
    if (options.due) {
      convos = db.getDueConversations();
    } else if (options.sprint) {
      convos = db.getConversationsBySprint(options.sprint);
    } else {
      convos = db.getAllConversations();
    }

    if (convos.length === 0) {
      console.log("No conversations found.");
      closeDatabase();
      return;
    }

    console.log(`\nFound ${convos.length} conversation${convos.length !== 1 ? "s" : ""}:\n`);

    for (const convo of convos) {
      const turns = db.getConversationTurns(convo.id);
      const yourTurns = turns.filter(t => t.speaker === "you").length;
      const dueIn = Math.round((convo.dueDate.getTime() - Date.now()) / 1000 / 60 / 60);
      const dueStr = dueIn <= 0 ? "due now" : `due in ${dueIn}h`;
      const sprintStr = convo.sprintId ? " [sprint]" : "";

      console.log(`💬 ${convo.name}`);
      console.log(`   ID: ${convo.id}`);
      console.log(`   Turns: ${turns.length} (${yourTurns} responses)`);
      console.log(`   Status: ${convo.status}, ${dueStr}${sprintStr}`);
      console.log("");
    }

    closeDatabase();
  });

convoCmd
  .command("add")
  .description("Add conversations from JSON (reads from stdin)")
  .option("--sprint <id>", "Associate conversations with a sprint")
  .action(async (options) => {
    const db = getDatabase();

    // Read JSON from stdin
    let input = "";
    for await (const chunk of Bun.stdin.stream()) {
      input += new TextDecoder().decode(chunk);
    }

    if (!input.trim()) {
      console.error("Error: No input provided. Pipe JSON to stdin.");
      console.log("\nExample:");
      console.log(`  echo '[{"name": "Ordering", "turns": [{"speaker": "them", "prompt": "Hola"}]}]' | amigo convo add`);
      closeDatabase();
      process.exit(1);
    }

    let conversations;
    try {
      conversations = JSON.parse(input);
      if (!Array.isArray(conversations)) {
        conversations = [conversations];
      }
    } catch (e) {
      console.error("Error: Invalid JSON input");
      closeDatabase();
      process.exit(1);
    }

    // Validate sprint exists if specified
    if (options.sprint) {
      const sprint = db.getSprint(options.sprint);
      if (!sprint) {
        console.error(`Error: Sprint not found: ${options.sprint}`);
        closeDatabase();
        process.exit(1);
      }
    }

    let added = 0;
    const now = new Date();

    for (const convoInput of conversations) {
      if (!convoInput.name || !convoInput.turns || !Array.isArray(convoInput.turns)) {
        console.warn(`Skipping conversation: missing name or turns array`);
        continue;
      }

      // Create the conversation
      const convo = db.createConversation({
        name: convoInput.name,
        context: convoInput.context,
        sprintId: options.sprint,
        interval: 0,
        easeFactor: 2.5,
        dueDate: now,
        repetitions: 0,
        status: "learning",
        createdAt: now,
      });

      // Create the turns
      for (let i = 0; i < convoInput.turns.length; i++) {
        const turn = convoInput.turns[i];
        if (!turn.speaker || !turn.prompt) {
          console.warn(`Skipping turn ${i + 1} in "${convoInput.name}": missing speaker or prompt`);
          continue;
        }

        db.createConversationTurn({
          conversationId: convo.id,
          turnOrder: i,
          speaker: turn.speaker as Speaker,
          prompt: turn.prompt,
          expectedResponse: turn.expectedResponse,
          expectedResponseAlt: turn.expectedResponseAlt,
          hint: turn.hint,
          audioPath: turn.audioPath,
        });
      }

      added++;
    }

    console.log(`Added ${added} conversation${added !== 1 ? "s" : ""}${options.sprint ? ` to sprint ${options.sprint}` : ""}`);
    closeDatabase();
  });

convoCmd
  .command("show <id>")
  .description("Show conversation details")
  .action((id: string) => {
    const db = getDatabase();
    const convo = db.getConversationWithTurns(id);

    if (!convo) {
      console.error(`Conversation not found: ${id}`);
      closeDatabase();
      process.exit(1);
    }

    const yourTurns = convo.turns.filter(t => t.speaker === "you").length;
    const dueIn = Math.round((convo.dueDate.getTime() - Date.now()) / 1000 / 60 / 60);
    const dueStr = dueIn <= 0 ? "due now" : `due in ${dueIn}h`;

    console.log(`\n💬 ${convo.name}\n`);
    console.log(`ID: ${convo.id}`);
    console.log(`Status: ${convo.status}`);
    console.log(`Due: ${dueStr}`);

    if (convo.context) {
      console.log(`Context: ${convo.context}`);
    }

    if (convo.sprintId) {
      const sprint = db.getSprint(convo.sprintId);
      if (sprint) {
        console.log(`Sprint: ${sprint.name}`);
      }
    }

    console.log(`\nDialogue (${convo.turns.length} turns, ${yourTurns} responses):\n`);

    for (const turn of convo.turns) {
      if (turn.speaker === "them") {
        console.log(`  🗣️  "${turn.prompt}"`);
      } else {
        console.log(`  👤  [${turn.prompt}]`);
        if (turn.expectedResponse) {
          console.log(`      → "${turn.expectedResponse}"${turn.expectedResponseAlt ? ` (or: "${turn.expectedResponseAlt}")` : ""}`);
        }
        if (turn.hint) {
          console.log(`      💡 ${turn.hint}`);
        }
      }
    }

    console.log("");
    closeDatabase();
  });

// Review command (CLI-based review)
program
  .command("review")
  .description("Review due cards in terminal")
  .action(async () => {
    const prompts = await import("prompts");

    const dueCards = getDueCards();

    if (dueCards.length === 0) {
      console.log("\n✓ No cards due for review!\n");
      closeDatabase();
      return;
    }

    console.log(`\n🇲🇽 ${dueCards.length} cards to review\n`);

    for (let i = 0; i < dueCards.length; i++) {
      const card = dueCards[i];
      console.log(`\n[${i + 1}/${dueCards.length}]`);
      console.log(`\n  "${card.english}"\n`);

      const reveal = await prompts.default({
        type: "confirm",
        name: "show",
        message: "Reveal answer?",
      });

      if (!reveal.show) {
        console.log("Skipping...");
        continue;
      }

      console.log(`\n  → "${card.spanish}"${card.spanishAlt ? ` (or: ${card.spanishAlt})` : ""}\n`);

      const grade = await prompts.default({
        type: "select",
        name: "grade",
        message: "How did you do?",
        choices: [
          { title: "😎 Too Easy", value: "too_easy" },
          { title: "👍 Got It", value: "got_it" },
          { title: "😬 Hard", value: "hard" },
          { title: "❌ No Clue", value: "no_clue" },
        ],
      });

      if (grade.grade) {
        const updated = recordGrade(card.id, grade.grade as Grade);
        if (updated) {
          console.log(`  Next review in ${updated.interval} day(s)`);
        }
      }
    }

    console.log("\n✓ Review session complete!\n");
    closeDatabase();
  });

// Server command
program
  .command("server")
  .description("Start the API server for web review")
  .option("-p, --port <port>", "Port to listen on", "4000")
  .action((options) => {
    const port = parseInt(options.port, 10);
    console.log(`Starting Amigo API server on port ${port}...`);
    startServer(port);
  });

// Config commands
const configCmd = program.command("config").description("Manage configuration");

configCmd
  .command("show")
  .description("Show current configuration")
  .action(() => {
    const db = getDatabase();
    const config = db.getConfig();

    console.log("\nConfiguration:\n");
    console.log(`  Claude API Key:    ${config.claudeApiKey ? "(set)" : "(not set)"}`);
    console.log(`  ElevenLabs Key:    ${config.elevenLabsApiKey ? "(set)" : "(not set)"}`);
    console.log(`  New Cards/Day:     ${config.newCardsPerDay}`);
    console.log(`  Reviews/Session:   ${config.reviewsPerSession}`);

    closeDatabase();
  });

configCmd
  .command("set <key> <value>")
  .description("Set a configuration value")
  .action((key: string, value: string) => {
    const db = getDatabase();

    // Parse value based on key
    let parsedValue: unknown = value;
    if (["newCardsPerDay", "reviewsPerSession", "minNotificationGap"].includes(key)) {
      parsedValue = parseInt(value, 10);
    }

    db.setConfig(key as keyof typeof db.getConfig, parsedValue as never);
    console.log(`Set ${key} = ${JSON.stringify(parsedValue)}`);

    closeDatabase();
  });

// Scenario command - interactive conversation practice with Claude
program
  .command("scenario <context>")
  .description("Practice a conversation scenario with Claude")
  .option("--sprint <id>", "Use vocabulary from a specific sprint")
  .action(async (context: string, options) => {
    const Anthropic = (await import("@anthropic-ai/sdk")).default;
    const prompts = await import("prompts");

    const db = getDatabase();
    const config = db.getConfig();

    if (!config.claudeApiKey) {
      console.error("Error: Claude API key not configured");
      console.log("\nSet your API key:");
      console.log("  amigo config set claudeApiKey sk-ant-...");
      closeDatabase();
      process.exit(1);
    }

    // Get sprint vocabulary if specified
    let vocabulary: string[] = [];
    if (options.sprint) {
      const sprint = db.getSprint(options.sprint);
      if (!sprint) {
        console.error(`Sprint not found: ${options.sprint}`);
        closeDatabase();
        process.exit(1);
      }
      const cards = db.getCardsBySprint(options.sprint);
      vocabulary = cards.map(c => `${c.english} = ${c.spanish}`);
      console.log(`\nUsing vocabulary from sprint: ${sprint.name} (${cards.length} phrases)\n`);
    }

    const client = new Anthropic({ apiKey: config.claudeApiKey });

    const systemPrompt = `You are helping a Spanish learner practice a conversation scenario.

Scenario: ${context}
${vocabulary.length > 0 ? `\nVocabulary to incorporate:\n${vocabulary.join("\n")}` : ""}

Rules:
- You play the other person (server, vendor, friend, parent, etc.)
- Speak in Mexican Spanish, casual register
- Keep your responses SHORT and natural (1-2 sentences max)
- After the user responds, if there are errors, BRIEFLY note them in brackets [correction: ...] then continue
- Do NOT explain grammar or give long feedback - just quick corrections
- End the conversation naturally after 5-8 exchanges
- When ready to end, say "[Conversation complete]" and give a 1-2 sentence summary

Start the conversation now. Just say your opening line in Spanish.`;

    console.log(`\n🇲🇽 Scenario: ${context}\n`);
    console.log("Type your responses in Spanish. Type 'quit' to exit.\n");
    console.log("---\n");

    const messages: { role: "user" | "assistant"; content: string }[] = [];

    // Get initial message from Claude
    const initialResponse = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 200,
      system: systemPrompt,
      messages: [{ role: "user", content: "Start the conversation." }],
    });

    const firstMessage = (initialResponse.content[0] as { type: "text"; text: string }).text;
    console.log(`🗣️  ${firstMessage}\n`);
    messages.push({ role: "assistant", content: firstMessage });

    // Conversation loop
    while (true) {
      const response = await prompts.default({
        type: "text",
        name: "input",
        message: "You:",
      });

      const userInput = response.input?.trim();

      if (!userInput || userInput.toLowerCase() === "quit") {
        console.log("\n👋 Hasta luego!\n");
        break;
      }

      messages.push({ role: "user", content: userInput });

      // Get Claude's response
      const claudeResponse = await client.messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 200,
        system: systemPrompt,
        messages: messages,
      });

      const reply = (claudeResponse.content[0] as { type: "text"; text: string }).text;
      console.log(`\n🗣️  ${reply}\n`);
      messages.push({ role: "assistant", content: reply });

      // Check if conversation is complete
      if (reply.includes("[Conversation complete]")) {
        break;
      }
    }

    closeDatabase();
  });

program.parse();
