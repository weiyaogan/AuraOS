/**
 * Deterministic Response System
 *
 * Provides local, AI-free responses for simple everyday questions.
 * No network requests, no external services, no AI models.
 */

export interface DeterministicIntent {
  id: string;
  patterns: RegExp[];
  responses: string[];
}

export interface DeterministicResponse {
  content: string;
  tone?: 'success' | 'info' | 'error' | 'loading';
}

/**
 * Common word abbreviations used in casual typing.
 * Maps abbreviated forms to their full expansions.
 * We use word boundaries (\b) so that 'u' matches 'u' but not 'but' or 'put'.
 */
const ABBREVIATIONS: Record<string, string> = {
  '\\bu\\b': 'you',
  '\\bur\\b': 'your',
  '\\br\\b': 'are',
  '\\bthx\\b': 'thanks',
  '\\bty\\b': 'thank you',
  '\\bgm\\b': 'good morning',
  '\\bgn\\b': 'good night',
  '\\bbrb\\b': 'be right back',
  '\\bbtw\\b': 'by the way',
  '\\bomg\\b': 'oh my god',
  '\\bidk\\b': 'i do not know',
  '\\btbh\\b': 'to be honest',
  '\\bimo\\b': 'in my opinion',
  '\\blol\\b': 'laugh out loud',
  '\\brofl\\b': 'rolling on floor laughing',
  '\\blmao\\b': 'laughing my ass off',
  '\\bsmh\\b': 'shaking my head',
  '\\bafk\\b': 'away from keyboard',
  '\\bttyl\\b': 'talk to you later',
  '\\bgtg\\b': 'got to go',
  '\\bbbl\\b': 'be back later',
  '\\bafaik\\b': 'as far as i know',
  '\\biirc\\b': 'if i recall correctly',
  '\\bfwiw\\b': 'for what it is worth',
  '\\btmi\\b': 'too much information',
  '\\bnvm\\b': 'never mind',
  '\\bjk\\b': 'just kidding',
  '\\btldr\\b': 'too long did not read',
  '\\byolo\\b': 'you only live once',
  '\\bfomo\\b': 'fear of missing out',
  '\\biykyk\\b': 'if you know you know',
  '\\bwdym\\b': 'what do you mean',
  '\\bpls\\b': 'please',
  '\\bplz\\b': 'please',
  '\\brn\\b': 'right now',
  '\\bw\\b': 'with',
};

/**
 * Normalizes input for matching:
 * - Lowercase
 * - Expand common chat abbreviations (word-boundary aware)
 * - Remove punctuation
 * - Collapse whitespace
 * - Trim
 */
export function normalizeInput(input: string): string {
  let normalized = input.toLowerCase().trim();

  // Expand abbreviations using word boundaries so 'u' matches 'u' but not 'but'
  for (const [abbrev, expansion] of Object.entries(ABBREVIATIONS)) {
    normalized = normalized.replace(new RegExp(abbrev, 'g'), expansion);
  }

  // Remove apostrophes between word characters (contractions: what's -> whats, don't -> dont)
  normalized = normalized.replace(/(\w)'(\w)/g, '$1$2');

  // Remove remaining punctuation, replacing with spaces so words don't merge
  normalized = normalized.replace(/[.,!?;:()[\]{}"'“”‘’]/g, ' ');

  // Collapse whitespace and trim
  normalized = normalized.replace(/\s+/g, ' ').trim();

  return normalized;
}

/**
 * Check if input matches any pattern in the intent.
 * Patterns are anchored (^...$) to avoid matching inside other words.
 */
function matchesIntent(normalized: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(normalized));
}

/**
 * Select a response from the list, cycling through them for variety.
 */
function selectResponse(responses: string[], counter: number): string {
  return responses[counter % responses.length];
}

/**
 * Response counter for cycling through variants.
 */
let responseCounters: Record<string, number> = {};

/**
 * Reset response counters (useful for testing).
 */
export function resetResponseCounters(): void {
  responseCounters = {};
}

/**
 * Core deterministic intents.
 * Patterns are anchored (^...$) so that 'hi' does not match inside 'history'.
 * Patterns are matched against normalized input (lowercase, punctuation removed,
 * abbreviations expanded).
 */
const INTENTS: DeterministicIntent[] = [
  {
    id: 'greeting',
    patterns: [
      /^hi+$/,        // hi, hii, hiii, hiiii
      /^hello$/,      // hello
      /^hey+$/,       // hey, heyy, heyyy, heyyyy
      /^howdy$/,
      /^good morning$/,
      /^good afternoon$/,
      /^good evening$/,
      /^greetings$/,
      /^gm$/,
      /^hi there$/,
      /^hello there$/,
    ],
    responses: [
      'Hello! How can I help you today?',
      'Hi there! What can I do for you?',
      'Hey! Nice to see you.',
      'Good to hear from you. How can I assist?',
    ],
  },
  {
    id: 'how_are_you',
    patterns: [
      /^how are you$/,
      /^how are you doing$/,
      /^hows it going$/,
      /^how do you do$/,
      /^whats up$/,
      /^what is up$/,
      /^how are things$/,
      /^how r u$/,
      /^how r u doing$/,
      /^are you there$/,
      /^are you there\?$/,
    ],
    responses: [
      "I'm doing well, thank you for asking! Ready to help with whatever you need.",
      "All systems running smoothly! How about you?",
      "I'm functioning perfectly. What can I do for you today?",
      "Doing great! Thanks for checking in.",
    ],
  },
  {
    id: 'name',
    patterns: [
      /^whats your name$/,
      /^what is your name$/,
      /^who are you$/,
      /^what should i call you$/,
      /^tell me your name$/,
      /^whats ur name$/,
      /^whats yr name$/,
      /^what is my name$/,
    ],
    responses: [
      "I'm AuraOS, your local-first computer assistant.",
      "You can call me AuraOS. I'm here to help you navigate your system.",
      "I'm AuraOS, a free and open-source autonomous computer agent.",
    ],
  },
  {
    id: 'identity_ai',
    patterns: [
      /^are you an ai$/,
      /^are you artificial intelligence$/,
      /^are you a bot$/,
      /^are you a robot$/,
      /^is this an ai$/,
      /^what kind of ai are you$/,
      /^r u an ai$/,
      /^r u artificial intelligence$/,
      /^r u a bot$/,
      /^r u a robot$/,
    ],
    responses: [
      "I'm AuraOS, a deterministic computer assistant. For simple questions like this, I use local pattern matching—no AI models, no cloud, no internet required. For complex tasks, I can route to AI providers if you configure them.",
      "I'm a local-first assistant. This response came from my built-in deterministic system—no AI involved. I can also use AI providers when needed, but only with your explicit setup.",
    ],
  },
  {
    id: 'capabilities',
    patterns: [
      /^what can you do$/,
      /^what are your capabilities$/,
      /^what do you do$/,
      /^help$/,
      /^what can i ask you$/,
      /^what are you for$/,
      /^show me what you can do$/,
      /^what features do you have$/,
      /^what can u do$/,
      /^what r ur capabilities$/,
      /^what do u do$/,
      /^help me$/,
      /^what can i ask u$/,
      /^what r u for$/,
      /^can you open applications$/,
      /^can you access my files$/,
      /^can you check my computer specifications$/,
    ],
    responses: [
      `I'm AuraOS, your local-first computer assistant. Here's what I can do right now:

**File Management**
• Browse your files through **My Files**
• Import files and folders into **Workspace** for AuraOS to use
• View file details (size, modified date, type)

**System Access**
• View computer specifications (CPU, memory, disk, GPU)
• Launch installed applications by name (e.g., "open Firefox")

**Conversation**
• Answer simple questions locally using deterministic responses (like this one!)
• No AI required for greetings, basic info, and capability questions

**Coming Soon (Phase 3+)**
• Chat with AI models (local via Ollama or cloud providers)
• File operations (copy, move, delete)
• Task automation and workflows
• Voice input and more

Just type naturally—I'll understand common variations. For app launching, try: "open Firefox" or "launch VS Code".`,
      `Here's what AuraOS can do today:

📁 **Files** – Browse your filesystem, import items to Workspace
💻 **System** – View specs, launch applications by name
💬 **Chat** – Local deterministic responses for everyday questions (no AI needed)
🔮 **Future** – AI chat, automation, voice, and more (see roadmap)

Try asking me "How are you?" or saying "open Firefox" to see it in action!`,
    ],
  },
  {
    id: 'thanks',
    patterns: [
      /^thank you$/,
      /^thanks$/,
      /^thank you very much$/,
      /^thanks a lot$/,
      /^much appreciated$/,
      /^thx$/,
      /^ty$/,
      /^thnx$/,
      /^tyvm$/,
    ],
    responses: [
      "You're welcome! Let me know if you need anything else.",
      "Happy to help! 😊",
      "Anytime! That's what I'm here for.",
      "You're very welcome. Have a great day!",
    ],
  },
  {
    id: 'goodbye',
    patterns: [
      /^goodbye$/,
      /^bye$/,
      /^see you$/,
      /^see you later$/,
      /^farewell$/,
      /^take care$/,
      /^have a good day$/,
      /^have a nice day$/,
      /^cya$/,
      /^ttyl$/,
      /^gtg$/,
      /^bbl$/,
      /^gn$/,
      /^talk to you later$/,
      /^got to go$/,
      /^be back later$/,
      /^good night$/,
    ],
    responses: [
      "Goodbye! Take care and have a wonderful day.",
      "See you later! Feel free to come back anytime.",
      "Bye! It was nice chatting with you.",
      "Farewell! AuraOS will be here when you need it.",
    ],
  },
  {
    id: 'acknowledgment',
    patterns: [
      /^ok$/,
      /^okay$/,
      /^alright$/,
      /^got it$/,
      /^understood$/,
      /^sure$/,
      /^yep$/,
      /^yeah$/,
      /^yes$/,
      /^no$/,
      /^nope$/,
      /^nah$/,
      /^k$/,
      /^kk$/,
      /^okie$/,
      /^okie dokie$/,
      /^roger$/,
      /^roger that$/,
    ],
    responses: [
      "Great! Let me know if there's anything else.",
      "Understood. How can I help further?",
      "OK! What's next?",
    ],
  },
];

/**
 * Get a deterministic response for the given input.
 * Returns null if no intent matches.
 */
export function getDeterministicResponse(input: string): DeterministicResponse | null {
  const normalized = normalizeInput(input);

  for (const intent of INTENTS) {
    if (matchesIntent(normalized, intent.patterns)) {
      const counter = responseCounters[intent.id] ?? 0;
      const response = selectResponse(intent.responses, counter);
      responseCounters[intent.id] = counter + 1;
      return { content: response, tone: 'info' };
    }
  }

  return null;
}

/**
 * Check if input should trigger a deterministic response.
 * Useful for deciding whether to show "thinking" indicator.
 */
export function hasDeterministicResponse(input: string): boolean {
  return getDeterministicResponse(input) !== null;
}

/**
 * Export intents for testing/inspection.
 */
export { INTENTS };