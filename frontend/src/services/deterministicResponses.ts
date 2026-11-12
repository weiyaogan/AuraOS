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
  '\\bur\\b': 'you are',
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
  // ========================================================================
  // NEW: Expanded Conversational Intents
  // ========================================================================

  // --- Everyday Conversation ---
  {
    id: 'how_am_i',
    patterns: [
      /^how am i$/, /^how am i doing$/,
      /^am i doing well$/, /^am i ok$/,
    ],
    responses: [
      "I don't have eyes or ears, but from here you seem to be doing great! How are you feeling?",
      "You're doing great—you're chatting with AuraOS after all! How about you tell me how you're doing?",
      "You're doing wonderfully! You're here, you're curious, and you're getting things done. That counts for a lot!",
    ],
  },
  {
    id: 'am_i_ok',
    patterns: [
      /^am i ok$/, /^am i okay$/,
      /^am i alright$/, /^am i fine$/,
    ],
    responses: [
      "You're absolutely ok! You're here, you're thinking, you're asking questions—that's more than ok.",
      "Yes, you're perfectly ok. Whatever brought you here, you're handling it.",
    ],
  },
  {
    id: 'are_you_listening',
    patterns: [
      /^are you listening$/, /^are you there$/,
      /^can you hear me$/, /^hello\?$/,
      /^anyone there\?$/, /^anybody there\?$/,
    ],
    responses: [
      "I'm here and I'm listening! What's on your mind?",
      "Yes, I'm right here. What can I help with?",
      "Loud and clear! What's up?",
    ],
  },
  {
    id: 'available',
    patterns: [
      /^are you available$/, /^are you free$/,
      /^are you busy$/, /^can you help$/, /^can u help$/,
    ],
    responses: [
      "I'm always available! What can I help you with?",
      "Never too busy for you. What do you need?",
      "Always here and ready to help!",
    ],
  },
  {
    id: 'i_am_fine',
    patterns: [
      /^i am fine$/, /^i am good$/, /^i am ok$/,
      /^i am okay$/, /^i am alright$/, /^im fine$/, /^im good$/, /^im ok$/,
      /^im doing well$/, /^im doing good$/, /^im doing great$/,
    ],
    responses: [
      "That's great to hear! How can I help you today?",
      "Glad to hear it! What can I do for you?",
      "Awesome! What can I help with?",
    ],
  },
  {
    id: 'i_am_not_fine',
    patterns: [
      /^i am not fine$/, /^i am not good$/, /^i am not ok$/, /^i am not okay$/,
      /^im not fine$/, /^im not good$/, /^im not ok$/, /^im not okay$/,
      /^im having a bad day$/, /^im having a rough time$/, /^im struggling$/,
      /^i feel bad$/, /^i feel terrible$/, /^i feel awful$/,
    ],
    responses: [
      "I'm sorry to hear that. I'm here if you want to talk about it, or if there's something practical I can help with—like launching an app or finding a file.",
      "That sounds rough. I'm here if you need anything, even just to launch an app or find a file to take something off your plate.",
    ],
  },
  {
    id: 'excited',
    patterns: [
      /^awesome$/, /^cool$/, /^amazing$/, /^amazing!$/, /^great$/,
      /^that is awesome$/, /^that is cool$/, /^that is amazing$/,
      /^so cool$/, /^so awesome$/, /^love it$/, /^love it!$/, /^yay$/, /^woohoo$/, /^yay!$/, /^woohoo!$/, /^hell yeah$/, /^hell yes$/,
    ],
    responses: [
      "Glad you think so! 😊",
      "That's great to hear! Anything else I can help with?",
      "Awesome! Let me know if there's anything else.",
    ],
  },
  {
    id: 'frustrated',
    patterns: [
      /^this is frustrating$/, /^this is annoying$/, /^this is annoying!$/, /^this is broken$/,
      /^i am frustrated$/, /^i am annoyed$/, /^this sucks$/, /^this is stupid$/, /^this is dumb$/, /^this is useless$/,
      /^i give up$/, /^never mind$/, /^nevermind$/, /^forget it$/, /^whatever$/, /^ugh$/, /^argh$/, /^ugh!$/, /^argh!$/, /^grr$/,
    ],
    responses: [
      "That sounds frustrating. Want to tell me what's going on? Maybe I can help—launching an app, finding a file, or just listening.",
      "Sorry you're dealing with that. If there's something concrete I can do—launch an app, find a file, check your specs—just say the word.",
    ],
  },
  {
    id: 'confused',
    patterns: [
      /^i am confused$/, /^i am lost$/, /^i dont understand$/, /^i don\'t understand$/,
      /^i dont get it$/, /^i don\'t get it$/, /^this is confusing$/, /^this makes no sense$/, /^i am lost$/,
    ],
    responses: [
      "No worries—confusion just means you're learning something new. What's confusing you? I'll try to explain it more simply.",
      "It's totally normal to feel confused sometimes. What part is unclear? I'll do my best to explain it differently.",
    ],
  },
  {
    id: 'bored',
    patterns: [
      /^i am bored$/, /^im bored$/, /^this is boring$/, /^so bored$/,
      /^nothing to do$/, /^nothing to do!$/, /^bored$/, /^so bored$/,
    ],
    responses: [
      "Boredom is the brain asking for a challenge. Want me to show you what AuraOS can do? Or launch a game if you have one installed?",
      "Boredom is just curiosity waiting for a direction. Want to explore your files, launch an app, or check your system specs?",
    ],
  },

  // --- Questions about AuraOS ---
  {
    id: 'what_is_auraos',
    patterns: [
      /^what is auraos$/, /^what is aura os$/,
      /^what is this$/, /^what is this app$/, /^what is this program$/,
      /^tell me about auraos$/, /^tell me about aura os$/,
    ],
    responses: [
      "AuraOS is a free, open-source, local-first computer assistant. I help you launch apps, browse files, check system specs, and answer questions—all without needing an internet connection or AI model for the basics.",
      "I'm AuraOS, a free, open-source, cross-platform computer assistant. I run locally on your machine and help with apps, files, system info, and questions—no cloud required for the basics.",
    ],
  },
  {
    id: 'who_made_you',
    patterns: [
      /^who made you$/, /^who created you$/, /^who built you$/,
      /^who developed you$/, /^who owns you$/, /^who is your creator$/,
    ],
    responses: [
      "I'm AuraOS, an open-source project. You can find the source code and contributors on GitHub!",
      "I'm built by the AuraOS community—an open-source project. Check out the repo on GitHub to see who's behind it.",
    ],
  },
  {
    id: 'auraos_features',
    patterns: [
      /^what features$/, /^what features do you have$/,
      /^features$/, /^show features$/, /^list features$/,
    ],
    responses: [
      "Here's what I can do: launch apps, browse files, show system specs, answer questions, manage workspace, and more. Try 'what can you do' for the full list!",
      "I can launch apps, browse files, show system info, manage workspace, answer questions locally, and more. Type 'what can you do' for the full rundown!",
    ],
  },
  {
    id: 'auraos_internet',
    patterns: [
      /^do you need internet$/, /^does this need internet$/, /^offline$/,
      /^works offline$/, /^works without internet$/, /^need wifi$/,
    ],
    responses: [
      "Nope! AuraOS works completely offline for all core features—launching apps, browsing files, system info, and these conversations. Internet is only needed if you choose to connect AI providers.",
      "No internet required for core features! Everything runs locally on your machine. Internet is only optional if you add AI providers later.",
    ],
  },
  {
    id: 'auraos_ai',
    patterns: [
      /^do you use ai$/, /^are you using ai$/, /^is this ai$/,
      /^do you have ai$/, /^is there ai$/, /^artificial intelligence$/,
    ],
    responses: [
      "For our conversation right now? No—I'm using local pattern matching, no AI needed. But AuraOS can connect to AI providers (local like Ollama or cloud APIs) if you configure them for more complex tasks.",
      "Right now, I'm running on local pattern matching—no AI, no cloud. But AuraOS is designed to integrate with AI providers (Ollama, cloud APIs) when you want more advanced capabilities.",
    ],
  },
  {
    id: 'auraos_free',
    patterns: [
      /^is auraos free$/, /^is aura os free$/, /^is this free$/,
      /^is it free$/, /^free$/,
    ],
    responses: [
      "Yes! AuraOS is completely free and open-source. No subscriptions, no hidden costs.",
      "Absolutely free and open-source. No subscriptions, no trials, no hidden costs.",
    ],
  },
  {
    id: 'auraos_open_source',
    patterns: [
      /^is auraos open source$/, /^is aura os open source$/, /^open source$/,
      /^source code$/, /^github$/,
    ],
    responses: [
      "Yes! AuraOS is open-source. You can find the code on GitHub—contributions welcome!",
      "Yes, fully open-source. Check out the GitHub repo to see the code, report issues, or contribute!",
    ],
  },
  {
    id: 'auraos_launch_apps',
    patterns: [
      /^can you launch apps$/, /^can you launch applications$/,
      /^can you open apps$/, /^can you open programs$/,
      /^can you start apps$/, /^can u launch apps$/,
    ],
    responses: [
      "Yes! Just say 'open Firefox' or 'launch VS Code' and I'll find and launch it for you.",
      "Absolutely! Just say 'open [app name]' or 'launch [app name]' and I'll find and launch it.",
    ],
  },
  {
    id: 'auraos_access_files',
    patterns: [
      /^can you access my files$/, /^can you see my files$/,
      /^can you read my files$/, /^can you browse files$/,
      /^can u access files$/, /^can u see files$/,
    ],
    responses: [
      "I can help you browse files through My Files and import them to Workspace. I only access what you explicitly allow—your privacy matters.",
      "I can help you browse and manage files through the My Files and Workspace features. You're always in control of what I access.",
    ],
  },
  {
    id: 'auraos_monitor',
    patterns: [
      /^can you monitor my computer$/, /^are you monitoring me$/,
      /^are you watching me$/, /^do you track me$/, /^spying$/,
    ],
    responses: [
      "Nope! I don't monitor, track, or spy on you. I only do what you explicitly ask—launch apps, show files, answer questions. Your privacy is the priority.",
      "Absolutely not. I don't monitor, track, or spy. I only respond to what you explicitly ask. Your computer, your rules.",
    ],
  },

  // --- General Conversational Questions ---
  {
    id: 'explain_meaning',
    patterns: [
      /^what does (.+) mean\?$/, /^what does (.+) mean$/,
      /^meaning of (.+)$/, /^define (.+)$/,
      /^definition of (.+)$/,
    ],
    responses: [
      "I can explain common terms! What word or phrase would you like me to explain?",
      "I'd be happy to explain! What term would you like me to define?",
    ],
  },
  {
    id: 'explain_something',
    patterns: [
      /^can you explain (.+)\?$/, /^explain (.+)$/,
      /^can you explain (.+)\?$/, /^explain that$/, /^explain that please$/,
    ],
    responses: [
      "I'd love to explain! What would you like me to explain? (I'm best with AuraOS features, tech terms, and general knowledge.)",
      "Sure! What would you like me to explain?",
    ],
  },
  {
    id: 'repeat_that',
    patterns: [
      /^can you repeat that\?$/, /^repeat that$/, /^say that again$/,
      /^say that again please$/, /^repeat please$/, /^say again$/, /^say again\?$/,
    ],
    responses: [
      "Sure! I don't have perfect recall of our exact exchange, but I can rephrase my last answer if that helps. What would you like me to repeat?",
      "I don't have perfect recall of our exact exchange, but I can rephrase my last answer if that helps! What would you like me to repeat?",
    ],
  },
  {
    id: 'explain_simpler',
    patterns: [
      /^explain (?:it|that) (?:more )?simply$/,
      /^simplify (?:it|that)$/, /^make it simpler$/,
      /^in simple terms$/, /^in plain english$/,
      /^explain like i\'m five$/, /^eli5$/,
    ],
    responses: [
      "I'll try to keep it simple! What would you like me to explain more simply?",
      "Sure! I'll break it down simply. What should I simplify?",
    ],
  },
  {
    id: 'give_example',
    patterns: [
      /^can you give (?:me )?an example\?$/,
      /^give me an example$/, /^example\?$/,
      /^for example\?$/, /^like what\?$/,
    ],
    responses: [
      "Sure! What topic would you like an example for?",
      "Sure! What would you like an example of?",
    ],
  },
  {
    id: 'tell_me_more',
    patterns: [
      /^tell me more$/, /^tell me more about that$/, /^tell me more about it$/,
      /^more$/, /^more please$/, /^go on$/, /^continue$/, /^keep going$/,
    ],
    responses: [
      "I'd love to tell you more! What specific part would you like me to expand on?",
      "Sure! What aspect would you like me to expand on?",
    ],
  },
  {
    id: 'why_question',
    patterns: [
      /^why\?$/, /^why\? $/, /^why is that$/, /^why is that\?$/,
      /^why did you say that$/, /^why did you say that\?$/,
    ],
    responses: [
      "That's a great question! Could you tell me what specific part you're curious about? Then I can explain my reasoning.",
      "Good question! What part of my last response made you wonder 'why'? I'll explain my reasoning.",
    ],
  },
  {
    id: 'how_question',
    patterns: [
      /^how\?$/, /^how\? $/, /^how does that work\?$/,
      /^how does it work\?$/, /^how do you know\?$/,
      /^how do you do that\?$/, /^how do you do that\?$/,
      /^how do i do that\?$/,
    ],
    responses: [
      "Great question! What specifically would you like to know how to do? I'll walk you through it step by step.",
      "Good question! What part would you like me to walk you through?",
    ],
  },
  {
    id: 'what_do_you_mean',
    patterns: [
      /^what do you mean\?$/, /^what do you mean$/, /^wdym$/, /^wdym\?$/,
      /^what do u mean$/, /^what do u mean\?$/, /^what does that mean\?$/,
    ],
    responses: [
      "I'm happy to clarify! What part was unclear? I'll rephrase it.",
      "Let me rephrase that more clearly. What part was confusing?",
    ],
  },
  {
    id: 'repeat_that',
    patterns: [
      /^can you repeat that\?$/, /^repeat that$/, /^say that again$/,
      /^say that again please$/, /^repeat please$/, /^say again$/, /^say again\?$/,
    ],
    responses: [
      "Sure! I don't have perfect recall of our exact exchange, but I can rephrase my last answer if that helps. What would you like me to repeat?",
      "I don't have perfect recall of our exact exchange, but I can rephrase my last response! What would you like me to repeat?",
    ],
  },
  {
    id: 'i_dont_understand',
    patterns: [
      /^i don\'t understand$/, /^i don\'t get it$/, /^i dont get it/,
      /^i don\'t know$/, /^i dont know$/, /^idk$/, /^i am confused$/, /^im confused$/,
      /^this is confusing$/, /^this makes no sense$/, /^i am lost$/, /^im lost$/,
      /^this makes no sense$/, /^this makes no sense$/,
    ],
    responses: [
      "No worries—confusion just means you're learning something new. What part is unclear? I'll try to explain it more simply.",
      "It's totally normal to feel confused sometimes. What part is unclear? I'll rephrase it.",
    ],
  },
  {
    id: 'what_should_i_do',
    patterns: [
      /^what should i do\?$/, /^what should i do$/, /^what do i do\?$/,
      /^what do i do$/, /^what now\?$/, /^what now$/, /^what next\?$/,
      /^what next$/, /^help me$/, /^i need help$/, /^i need help\?$/,
    ],
    responses: [
      "That depends on what you're trying to accomplish! Tell me a bit more about your situation and I'll suggest next steps.",
      "Tell me a bit more about what you're trying to accomplish, and I'll suggest some next steps!",
    ],
  },
  {
    id: 'can_you_help',
    patterns: [
      /^can you help me\?$/, /^can you help me$/, /^help me\?$/, /^help me$/,
      /^i need help$/, /^i need help\?$/, /^need help$/, /^help\?$/,
    ],
    responses: [
      "I'm here to help! What do you need assistance with?",
      "Absolutely! What can I help you with?",
      "I'm here to help! What do you need?",
    ],
  },

  // --- Casual / Internet Language ---
  {
    id: 'internet_slang',
    patterns: [
      /^lol$/, /^lol$/, /^lmao$/, /^lmao$/, /^rofl$/, /^rofl$/, /^haha$/, /^hahaha$/,
      /^hehe$/, /^hehehe$/, /^haha$/, /^hahaha$/,
    ],
    responses: [
      "😄 Glad that made you laugh!",
      "Haha! Glad that was funny.",
      "Haha! 😄",
    ],
  },
  {
    id: 'idk_response',
    patterns: [
      /^idk$/, /^i don\'t know$/, /^i dont know$/, /^i dunno$/, /^dunno$/,
    ],
    responses: [
      "That's totally fine! Not knowing is the first step to learning. What can I help clarify?",
      "Totally fine! Nobody knows everything. What can I help with?",
    ],
  },
  {
    id: 'tbh_response',
    patterns: [
      /^tbh$/, /^to be honest$/, /^t b h$/,
    ],
    responses: [
      "Thanks for being honest! What's on your mind?",
      "Appreciate the honesty! What's up?",
    ],
  },
  {
    id: 'btw_response',
    patterns: [
      /^btw$/, /^by the way$/, /^b t w$/,
    ],
    responses: [
      "By the way, what's up?",
      "By the way—what's up?",
    ],
  },
  {
    id: 'ngl_response',
    patterns: [
      /^ngl$/, /^not gonna lie$/, /^n g l$/,
    ],
    responses: [
      "Fair enough! What's on your mind?",
      "Appreciate the honesty!",
    ],
  },
  {
    id: 'fr_response',
    patterns: [
      /^fr$/, /^for real$/, /^for real\?$/, /^f r$/,
    ],
    responses: [
      "For real! What's up?",
      "For real! What's going on?",
    ],
  },
  {
    id: 'rn_response',
    patterns: [
      /^rn$/, /^right now$/, /^r n$/,
    ],
    responses: [
      "Right now, I'm here and ready to help! What's up?",
      "Right now I'm here and ready to help! What's up?",
    ],
  },
  {
    id: 'wyd_response',
    patterns: [
      /^wyd$/, /^what you doing$/, /^what are you doing$/, /^w y d$/,
    ],
    responses: [
      "Right now I'm chatting with you! What are you up to?",
      "Chatting with you! What are you up to?",
    ],
  },
  {
    id: 'thx_response',
    patterns: [
      /^thx$/, /^thnx$/, /^tx$/, /^thanks$/, /^thx$/, /^ty$/, /^tyvm$/,
    ],
    responses: [
      "You're welcome! 😊",
      "You're welcome! Happy to help.",
      "Anytime!",
    ],
  },
  {
    id: 'pls_response',
    patterns: [
      /^pls$/, /^plz$/, /^please$/, /^pls$/, /^plz$/,
    ],
    responses: [
      "Sure! What can I do for you?",
      "Sure thing! What can I help with?",
    ],
  },
  {
    id: 'lol_response',
    patterns: [
      /^lol$/, /^lmao$/, /^rofl$/, /^haha$/, /^hahaha$/, /^hehe$/, /^hehehe$/,
    ],
    responses: [
      "😄 Glad that made you laugh!",
      "Haha! Glad that was funny.",
      "Haha! 😄",
    ],
  },
  {
    id: 'brb_response',
    patterns: [
      /^brb$/, /^be right back$/, /^b r b$/,
    ],
    responses: [
      "Take your time! I'll be here when you get back.",
      "Take your time! I'll be here.",
    ],
  },
  {
    id: 'afk_response',
    patterns: [
      /^afk$/, /^away from keyboard$/, /^a f k$/,
    ],
    responses: [
      "Take your time! I'll be here when you get back.",
      "No rush! I'll be here when you get back.",
    ],
  },
  {
    id: 'ttyl_response',
    patterns: [
      /^ttyl$/, /^talk to you later$/, /^t t y l$/,
    ],
    responses: [
      "Talk to you later! Take care.",
      "See you later! Take care.",
    ],
  },
  {
    id: 'gtg_response',
    patterns: [
      /^gtg$/, /^got to go$/, /^g t g$/, /^gotta go$/, /^g2g$/,
    ],
    responses: [
      "Go ahead! Take care and see you next time.",
      "Go ahead! Take care, see you later.",
    ],
  },
  {
    id: 'nvm_response',
    patterns: [
      /^nvm$/, /^never mind$/, /^nevermind$/, /^n v m$/,
    ],
    responses: [
      "No worries! Let me know if anything else comes up.",
      "No problem! Let me know if you need anything else.",
    ],
  },
  {
    id: 'jk_response',
    patterns: [
      /^jk$/, /^just kidding$/, /^j k$/, /^j k $/,
    ],
    responses: [
      "Haha, got it! 😄",
      "Haha, gotcha! 😄",
    ],
  },

  // --- Positive/Negative Feedback ---
  {
    id: 'positive_feedback',
    patterns: [
      /^that\'s helpful$/, /^that is helpful$/, /^helpful$/, /^very helpful$/,
      /^nice$/, /^nice!$/, /^awesome$/, /^awesome!$/, /^cool$/, /^cool!$/,
      /^great$/, /^great!$/, /^great job$/, /^good job$/, /^well done$/,
      /^that\'s great$/, /^that is great$/, /^that works$/, /^works!$/, /^perfect$/, /^perfect!$/
    ],
    responses: [
      "Glad that helped! 😊",
      "Awesome! Glad it worked.",
      "Great! Let me know if there's anything else.",
      "Awesome! Let me know if there's anything else.",
    ],
  },
  {
    id: 'negative_feedback',
    patterns: [
      /^that\'s wrong$/, /^that is wrong$/, /^wrong$/, /^that is wrong$/,
      /^that didn\'t work$/, /^that didn't work$/, /^didn't work$/, /^didn't work$/, /^not working$/,
      /^you\'re mistaken$/, /^you are mistaken$/, /^you're mistaken$/,
      /^that\'s incorrect$/, /^that is incorrect$/, /^incorrect$/, /^wrong answer$/,
      /^try again$/, /^try again$/, /^try again\?$/, /^try again\.$/,
      /^never mind$/, /^nevermind$/, /^nevermind$/, /^never mind$/, /^cancel$/, /^cancel that$/, /^stop$/, /^cancel$/,
    ],
    responses: [
      "Sorry about that! Let me try again. What went wrong?",
      "Sorry! Let me try again. What went wrong?",
      "My mistake! What should I have said/done instead?",
    ],
  },

  // --- Apologies ---
  {
    id: 'apology',
    patterns: [
      /^sorry$/, /^i\'m sorry$/, /^i am sorry$/, /^my bad$/, /^my fault$/, /^my mistake$/,
      /^apologies$/, /^apologize$/, /^i apologize$/,
    ],
    responses: [
      "No worries at all! 😊",
      "No worries at all! It happens.",
      "No worries! We all make mistakes.",
      "All good! No harm done.",
    ],
  },

  // --- Casual Goodbyes ---
  {
    id: 'cya',
    patterns: [
      /^cya$/, /^c ya$/, /^c ya later$/, /^see ya$/, /^see ya later$/, /^see ya$/, /^see ya later$/, /^see you$/, /^see you later$/,
      /^later$/, /^later!$/, /^laterz$/, /^laters$/, /^l8r$/, /^l8r$/
    ],
    responses: [
      "See you later! Take care!",
      "Catch you later! Take care!",
      "Later! Take care!",
    ],
  },
  {
    id: 'good_night',
    patterns: [
      /^good night$/, /^goodnight$/, /^gnight$/, /^gn$/, /^g night$/, /^night$/, /^night!$/, /^gn$/, /^gnight$/
    ],
    responses: [
      "Good night! Sleep well! 🌙",
      "Good night! Sleep well! 🌙",
      "Night! Sweet dreams! 🌙",
    ],
  },

  // --- Apology responses ---
  {
    id: 'apology_response',
    patterns: [
      /^it\'s ok$/, /^it is ok$/, /^it is okay$/, /^it is ok$/, /^that is ok$/, /^that is okay$/, /^that is ok$/, /^no problem$/, /^no worries$/, /^no worries$/, /^all good$/, /^all good$/, /^it\'s fine$/, /^it is fine$/, /^don\'t worry$/, /^don't worry$/, /^don't worry about it$/
    ],
    responses: [
      "Thanks! 😊",
      "Thanks! No worries.",
      "Thanks! All good.",
    ],
  },

  // --- Casual "you're welcome" variations ---
  {
    id: 'youre_welcome_casual',
    patterns: [
      /^yw$/, /^y w$/, /^you\'re welcome$/, /^you are welcome$/, /^welcome$/, /^welcome$/, /^anytime$/, /^anytime!$/, /^no prob$/, /^no problem$/, /^np$/, /^n p$/, /^don\'t mention it$/, /^don't mention it$/, /^happy to help$/, /^happy to help$/
    ],
    responses: [
      "😊",
      "Anytime!",
      "Happy to help!",
    ],
  },

  // --- AuraOS specific questions ---
  {
    id: 'auraos_version',
    patterns: [
      /^what version$/, /^version\?$/, /^version$/, /^what version are you$/, /^what is your version$/
    ],
    responses: [
      "I'm AuraOS, currently in active development. Check the GitHub repo for the latest version info!",
      "I'm in active development—check the GitHub repo for the latest version!",
    ],
  },
  {
    id: 'auraos_roadmap',
    patterns: [
      /^roadmap$/, /^what\'s next$/, /^what is next$/, /^what is coming$/, /^what is coming next$/, /^future$/, /^future plans$/, /^what is coming up$/
    ],
    responses: [
      "The roadmap includes: AI chat (Ollama/local & cloud), file operations (copy/move/delete), task automation, voice input, and more. Check the GitHub repo for the full roadmap!",
      "Coming up: AI chat (local Ollama + cloud), file operations, automation, voice, and more. Check the GitHub roadmap for details!",
    ],
  },
  {
    id: 'auraos_platforms',
    patterns: [
      /^what platforms$/, /^what os$/, /^what operating systems$/, /^linux\?$/, /^windows\?$/, /^mac\?$/, /^macos\?$/
    ],
    responses: [
      "AuraOS runs on Windows and Linux. macOS support is planned for a future release!",
      "Windows and Linux are supported. macOS is on the roadmap!",
    ],
  },
  {
    id: 'auraos_privacy',
    patterns: [
      /^privacy$/, /^data privacy$/, /^my data$/, /^my data privacy$/, /^is my data safe$/, /^data safe\?$/, /^data secure\?$/, /^secure\?$/
    ],
    responses: [
      "Your data stays on your machine. AuraOS is local-first—no cloud, no tracking, no telemetry unless you explicitly enable AI providers.",
      "Your data stays local. No cloud, no tracking, no telemetry. You own your data.",
    ],
  },
  {
    id: 'auraos_community',
    patterns: [
      /^community$/, /^discord$/, /^forum$/, /^chat$/, /^support$/, /^help community$/, /^where to get help$/, /^where to ask questions$/
    ],
    responses: [
      "Join the community on GitHub Discussions or Discord (link in the GitHub repo)! Questions, ideas, and contributions are welcome.",
      "Check out GitHub Discussions or the Discord link in the repo. The community is friendly and helpful!",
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
