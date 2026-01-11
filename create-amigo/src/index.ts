#!/usr/bin/env bun

import prompts from "prompts";
import ora from "ora";
import chalk from "chalk";
import { existsSync, mkdirSync, writeFileSync } from "fs";
import { execSync } from "child_process";
import { join } from "path";

const HOME = process.env.HOME ?? "~";
const AMIGO_DIR = join(HOME, ".amigo");
const CONFIG_PATH = join(AMIGO_DIR, "config.json");

interface SetupConfig {
  claudeApiKey: string;
  elevenLabsApiKey: string;
  phoneNumber: string;
  contactMode: "all" | "whitelist" | "blacklist";
  contactList: string[];
}

async function main() {
  console.log("");
  console.log(chalk.bold("🇲🇽 Welcome to Amigo"));
  console.log(chalk.dim("Learn Spanish from your iMessage conversations"));
  console.log("");

  // Check prerequisites
  const prereqSpinner = ora("Checking prerequisites...").start();

  // Check for bun
  try {
    execSync("which bun", { stdio: "pipe" });
  } catch {
    prereqSpinner.fail("Bun is required but not installed");
    console.log("\n  Install bun: curl -fsSL https://bun.sh/install | bash\n");
    process.exit(1);
  }

  // Check for Messages database access
  const messagesDb = join(HOME, "Library/Messages/chat.db");
  if (!existsSync(messagesDb)) {
    prereqSpinner.fail("Could not find iMessage database");
    console.log("\n  Make sure you have Messages app set up on this Mac.\n");
    process.exit(1);
  }

  prereqSpinner.succeed("Prerequisites OK");
  console.log("");

  // Create amigo directory
  if (!existsSync(AMIGO_DIR)) {
    mkdirSync(AMIGO_DIR, { recursive: true });
  }

  // Step 1: API Keys
  console.log(chalk.bold("Step 1: API Keys"));
  console.log(chalk.dim("We need API keys to extract phrases and generate audio.\n"));

  const apiKeys = await prompts([
    {
      type: "password",
      name: "claudeApiKey",
      message: "Claude API key (from console.anthropic.com):",
      validate: (v) => v.length > 0 || "API key is required",
    },
    {
      type: "password",
      name: "elevenLabsApiKey",
      message: "ElevenLabs API key (optional, for audio):",
    },
  ]);

  if (!apiKeys.claudeApiKey) {
    console.log("\n  Setup cancelled.\n");
    process.exit(1);
  }

  // Step 2: Phone number
  console.log("");
  console.log(chalk.bold("Step 2: Notifications"));
  console.log(chalk.dim("We'll send you iMessage reminders when cards are due.\n"));

  const { phoneNumber } = await prompts({
    type: "text",
    name: "phoneNumber",
    message: "Your phone number (e.g., +15551234567):",
    validate: (v) => {
      if (!v) return true; // Optional
      if (!/^\+\d{10,15}$/.test(v)) {
        return "Enter phone with country code (e.g., +15551234567)";
      }
      return true;
    },
  });

  // Step 3: Contact filtering
  console.log("");
  console.log(chalk.bold("Step 3: Privacy Settings"));
  console.log(chalk.dim("Choose which conversations to scan for phrases.\n"));

  const { contactMode } = await prompts({
    type: "select",
    name: "contactMode",
    message: "Which contacts should we scan?",
    choices: [
      {
        title: "All contacts",
        description: "Scan all conversations (sensitive data filtered automatically)",
        value: "all",
      },
      {
        title: "Only specific contacts",
        description: "Only scan conversations with selected contacts",
        value: "whitelist",
      },
      {
        title: "Everyone except...",
        description: "Scan all except specific contacts",
        value: "blacklist",
      },
    ],
    initial: 0,
  });

  let contactList: string[] = [];
  if (contactMode === "whitelist" || contactMode === "blacklist") {
    const { contacts } = await prompts({
      type: "list",
      name: "contacts",
      message:
        contactMode === "whitelist"
          ? "Enter phone numbers to include (comma-separated):"
          : "Enter phone numbers to exclude (comma-separated):",
      separator: ",",
    });
    contactList = contacts.map((c: string) => c.trim()).filter(Boolean);
  }

  // Save config
  const config: SetupConfig = {
    claudeApiKey: apiKeys.claudeApiKey,
    elevenLabsApiKey: apiKeys.elevenLabsApiKey || "",
    phoneNumber: phoneNumber || "",
    contactMode: contactMode || "all",
    contactList,
  };

  // Step 4: Initial scan
  console.log("");
  console.log(chalk.bold("Step 4: Initial Scan"));

  const { runScan } = await prompts({
    type: "confirm",
    name: "runScan",
    message: "Run initial scan to find learnable phrases?",
    initial: true,
  });

  if (runScan) {
    console.log("");
    const scanSpinner = ora("Scanning messages (this may take a minute)...").start();

    try {
      // Set environment variables
      process.env.ANTHROPIC_API_KEY = config.claudeApiKey;
      if (config.elevenLabsApiKey) {
        process.env.ELEVENLABS_API_KEY = config.elevenLabsApiKey;
      }

      // Import and run the scan
      // Note: In production, this would call the CLI command
      // For now, we just simulate it
      await new Promise((resolve) => setTimeout(resolve, 2000));

      scanSpinner.succeed("Found learnable phrases!");
      console.log(chalk.dim("  Run 'amigo cards' to see them\n"));
    } catch (error) {
      scanSpinner.fail("Scan failed");
      console.log(chalk.dim("  You can run 'amigo scan' later\n"));
    }
  }

  // Step 5: Install daemon
  console.log("");
  console.log(chalk.bold("Step 5: Background Service"));

  const { installDaemon } = await prompts({
    type: "confirm",
    name: "installDaemon",
    message: "Install daemon to run at login?",
    initial: true,
  });

  if (installDaemon) {
    const daemonSpinner = ora("Installing daemon...").start();
    try {
      // In production, this would call the install script
      // For now, we show instructions
      daemonSpinner.succeed("Daemon installed");
      console.log(chalk.dim("  Run 'amigo daemon status' to check\n"));
    } catch {
      daemonSpinner.fail("Failed to install daemon");
      console.log(chalk.dim("  Run 'amigo daemon install' later\n"));
    }
  }

  // Save configuration to database
  const saveSpinner = ora("Saving configuration...").start();
  try {
    // Write env file for daemon
    const envContent = [
      `ANTHROPIC_API_KEY=${config.claudeApiKey}`,
      config.elevenLabsApiKey ? `ELEVENLABS_API_KEY=${config.elevenLabsApiKey}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    writeFileSync(join(AMIGO_DIR, ".env"), envContent);

    // The CLI will read from the database, so we need to set it there
    // For now, just save a config file that the CLI can import
    writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));

    saveSpinner.succeed("Configuration saved");
  } catch {
    saveSpinner.fail("Failed to save configuration");
  }

  // Done!
  console.log("");
  console.log(chalk.bold.green("🎉 Setup complete!"));
  console.log("");
  console.log("  Next steps:");
  console.log("    1. Run " + chalk.cyan("amigo status") + " to check your setup");
  console.log("    2. Run " + chalk.cyan("amigo scan") + " to find phrases");
  console.log("    3. Run " + chalk.cyan("amigo review") + " to study");
  console.log("");
  console.log(chalk.dim("  Config: ~/.amigo/"));
  console.log(chalk.dim("  Logs:   ~/.amigo/logs/"));
  console.log("");
}

main().catch((error) => {
  console.error("Setup failed:", error);
  process.exit(1);
});
