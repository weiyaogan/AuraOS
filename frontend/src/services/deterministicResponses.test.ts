// @ts-nocheck
/**
 * Tests for Deterministic Response System
 *
 * Covers:
 * - All supported intents (greetings, how_are_you, name, identity_ai, capabilities, thanks, goodbye, acknowledgment)
 * - Abbreviations (u, r, ur, thx, ty, gm, gn, wdym, pls, rn, w, idk, etc.)
 * - Case insensitivity
 * - Extra spaces and punctuation
 * - Missing punctuation
 * - Repeated punctuation
 * - Unknown messages
 * - Ambiguous abbreviations (avoid false positives)
 * - Conversation context follow-ups (what do you mean, why, how, tell me more)
 *
 * Run with: npx vitest run deterministicResponses.test.ts
 */

import {
  getDeterministicResponse,
  hasDeterministicResponse,
  normalizeInput,
  resetResponseCounters,
  INTENTS,
} from './deterministicResponses';
import {
  createContext,
  processWithContext,
  detectFollowUp,
  addMessage,
  setLastIntent,
  setLastSubject,
  setPendingAction,
} from './conversationContext';

describe('normalizeInput', () => {
  beforeEach(() => resetResponseCounters());

  it('lowercases input', () => {
    expect(normalizeInput('HELLO')).toBe('hello');
  });

  it('removes punctuation', () => {
    expect(normalizeInput('Hello!')).toBe('hello');
    expect(normalizeInput('What?')).toBe('what');
    expect(normalizeInput("What's up?")).toBe('whats up');
  });

  it('collapses whitespace', () => {
    expect(normalizeInput('  hello   world  ')).toBe('hello world');
  });

  it('handles mixed case and punctuation', () => {
    expect(normalizeInput('  How ARE you??  ')).toBe('how are you');
  });

  it('expands abbreviation u -> you', () => {
    expect(normalizeInput('hi u')).toBe('hi you');
  });

  it('expands abbreviation r -> are', () => {
    expect(normalizeInput('how r u')).toBe('how are you');
  });

  it('expands abbreviation ur -> your', () => {
    expect(normalizeInput('whats ur name')).toBe('whats your name');
  });

  it('expands abbreviation wdym -> what do you mean', () => {
    expect(normalizeInput('wdym')).toBe('what do you mean');
  });

  it('expands abbreviation pls -> please', () => {
    expect(normalizeInput('pls help')).toBe('please help');
  });

  it('expands abbreviation rn -> right now', () => {
    expect(normalizeInput('do it rn')).toBe('do it right now');
  });

  it('expands abbreviation w -> with', () => {
    expect(normalizeInput('talk w me')).toBe('talk with me');
  });

  it('does not match u inside but', () => {
    expect(normalizeInput('but')).toBe('but');
  });

  it('does not match r inside your', () => {
    expect(normalizeInput('your')).toBe('your');
  });

  it('handles repeated punctuation', () => {
    expect(normalizeInput('hello!!!!')).toBe('hello');
    expect(normalizeInput('what???')).toBe('what');
  });

  it('handles missing punctuation before space', () => {
    expect(normalizeInput('hello.world')).toBe('hello world');
  });
});

describe('getDeterministicResponse - Greetings', () => {
  beforeEach(() => resetResponseCounters());

  const greetings = [
    'hi', 'hii', 'hiii', 'hiiii',
    'hello',
    'hey', 'heyy', 'heyyy', 'heyyyy',
    'howdy',
    'good morning', 'good afternoon', 'good evening',
    'greetings', 'gm', 'hi there', 'hello there',
  ];

  greetings.forEach((greeting) => {
    it(`responds to "${greeting}"`, () => {
      const response = getDeterministicResponse(greeting);
      expect(response).not.toBeNull();
      expect(response!.content.length).toBeGreaterThan(0);
      expect(response!.tone).toBe('info');
    });
  });

  it('handles variations in capitalisation', () => {
    expect(getDeterministicResponse('HI')).not.toBeNull();
    expect(getDeterministicResponse('Hello')).not.toBeNull();
    expect(getDeterministicResponse('HEY')).not.toBeNull();
    expect(getDeterministicResponse('Good Morning')).not.toBeNull();
  });

  it('handles punctuation', () => {
    expect(getDeterministicResponse('Hello!')).not.toBeNull();
    expect(getDeterministicResponse('Hi.')).not.toBeNull();
    expect(getDeterministicResponse('Hey?')).not.toBeNull();
  });

  it('handles extra spaces', () => {
    expect(getDeterministicResponse('  hi  ')).not.toBeNull();
    expect(getDeterministicResponse('hello   there')).not.toBeNull();
  });

  it('does not match hi inside other words', () => {
    expect(getDeterministicResponse('history')).toBeNull();
    expect(getDeterministicResponse('high')).toBeNull();
    expect(getDeterministicResponse('hike')).toBeNull();
    expect(getDeterministicResponse('this')).toBeNull();
    expect(getDeterministicResponse('highlight')).toBeNull();
    expect(getDeterministicResponse('highway')).toBeNull();
  });
});

describe('getDeterministicResponse - How are you', () => {
  beforeEach(() => resetResponseCounters());

  const variations = [
    'how are you', 'how are you doing', "hows it going",
    'how do you do', 'whats up', 'what is up', 'how are things',
    'how r u', 'how r u doing', 'are you there', 'are you there?',
  ];

  variations.forEach((v) => {
    it(`responds to "${v}"`, () => {
      const response = getDeterministicResponse(v);
      expect(response).not.toBeNull();
      expect(response!.content.length).toBeGreaterThan(0);
    });
  });

  it('handles capitalisation and punctuation', () => {
    expect(getDeterministicResponse('How are you?')).not.toBeNull();
    expect(getDeterministicResponse("WHAT'S UP?")).not.toBeNull();
  });
});

describe('getDeterministicResponse - Name/Identity', () => {
  beforeEach(() => resetResponseCounters());

  const variations = [
    "what's your name", 'what is your name', 'who are you',
    'what should i call you', 'tell me your name',
    "whats ur name", "whats yr name", 'what is my name',
  ];

  variations.forEach((v) => {
    it(`responds to "${v}"`, () => {
      const response = getDeterministicResponse(v);
      expect(response).not.toBeNull();
      expect(response!.content.toLowerCase()).toContain('auraos');
    });
  });
});

describe('getDeterministicResponse - AI Identity', () => {
  beforeEach(() => resetResponseCounters());

  const variations = [
    'are you an ai', 'are you artificial intelligence',
    'are you a bot', 'are you a robot', 'is this an ai',
    'what kind of ai are you', 'r u an ai',
    'r u artificial intelligence', 'r u a bot', 'r u a robot',
  ];

  variations.forEach((v) => {
    it(`responds to "${v}"`, () => {
      const response = getDeterministicResponse(v);
      expect(response).not.toBeNull();
      expect(response!.content.toLowerCase()).toMatch(/deterministic|local|pattern|no ai|no cloud|no internet/);
    });
  });
});

describe('getDeterministicResponse - Capabilities', () => {
  beforeEach(() => resetResponseCounters());

  const variations = [
    'what can you do', 'what are your capabilities', 'what do you do',
    'help', 'what can i ask you', 'what are you for',
    'show me what you can do', 'what features do you have',
    'what can u do', 'what do u do', 'help me',
    'can you open applications', 'can you access my files',
    'can you check my computer specifications',
  ];

  variations.forEach((v) => {
    it(`responds to "${v}"`, () => {
      const response = getDeterministicResponse(v);
      expect(response).not.toBeNull();
      const content = response!.content.toLowerCase();
      expect(content).toMatch(/file|workspace|system|specs|launch|application|deterministic|local/);
    });
  });

  it('does not claim unfinished features as available', () => {
    const response = getDeterministicResponse('what can you do');
    expect(response).not.toBeNull();
    const content = response!.content.toLowerCase();
    // Should mention "coming soon" or "phase 3" for unfinished features
    expect(content).toMatch(/coming soon|phase 3/);
    // Should not present unfinished features as currently available
    expect(content).not.toMatch(/available now|available today|available immediately/);
  });
});

describe('getDeterministicResponse - Thanks', () => {
  beforeEach(() => resetResponseCounters());

  const variations = [
    'thank you', 'thanks', 'thank you very much', 'thanks a lot',
    'much appreciated', 'thx', 'ty', 'thnx', 'tyvm',
  ];

  variations.forEach((v) => {
    it(`responds to "${v}"`, () => {
      const response = getDeterministicResponse(v);
      expect(response).not.toBeNull();
      expect(response!.content.length).toBeGreaterThan(0);
    });
  });
});

describe('getDeterministicResponse - Goodbye', () => {
  beforeEach(() => resetResponseCounters());

  const variations = [
    'goodbye', 'bye', 'see you', 'see you later', 'farewell',
    'take care', 'have a good day', 'have a nice day',
    'cya', 'ttyl', 'gtg', 'bbl', 'gn',
  ];

  variations.forEach((v) => {
    it(`responds to "${v}"`, () => {
      const response = getDeterministicResponse(v);
      expect(response).not.toBeNull();
      expect(response!.content.length).toBeGreaterThan(0);
    });
  });
});

describe('getDeterministicResponse - Acknowledgments', () => {
  beforeEach(() => resetResponseCounters());

  const variations = [
    'ok', 'okay', 'alright', 'got it', 'understood', 'sure',
    'yep', 'yeah', 'yes', 'no', 'nope', 'nah',
    'k', 'kk', 'okie', 'okie dokie', 'roger', 'roger that',
  ];

  variations.forEach((v) => {
    it(`responds to "${v}"`, () => {
      const response = getDeterministicResponse(v);
      expect(response).not.toBeNull();
    });
  });
});

describe('getDeterministicResponse - Unknown messages', () => {
  beforeEach(() => resetResponseCounters());

  it('returns null for unrecognized input', () => {
    expect(getDeterministicResponse('random text')).toBeNull();
    expect(getDeterministicResponse('what is the weather')).toBeNull();
    expect(getDeterministicResponse('calculate 2+2')).toBeNull();
    expect(getDeterministicResponse('open firefox')).toBeNull(); // Launch command, not deterministic
  });

  it('hasDeterministicResponse returns false for unknown', () => {
    expect(hasDeterministicResponse('random text')).toBe(false);
    expect(getDeterministicResponse('open firefox')).toBeNull();
  });

  it('hasDeterministicResponse returns true for known', () => {
    expect(hasDeterministicResponse('hello')).toBe(true);
    expect(hasDeterministicResponse('what can you do')).toBe(true);
  });
});

describe('Response variety', () => {
  beforeEach(() => resetResponseCounters());

  it('cycles through different responses for same intent', () => {
    const responses = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const r = getDeterministicResponse('hello');
      if (r) responses.add(r.content);
    }
    expect(responses.size).toBeGreaterThan(1);
  });
});

describe('Intent structure', () => {
  it('all intents have required fields', () => {
    INTENTS.forEach((intent) => {
      expect(intent.id).toBeTruthy();
      expect(intent.patterns.length).toBeGreaterThan(0);
      expect(intent.responses.length).toBeGreaterThan(0);
      intent.patterns.forEach((p) => expect(p).toBeInstanceOf(RegExp));
      intent.responses.forEach((r) => expect(typeof r).toBe('string'));
    });
  });
});

describe('Conversation context - follow-up intents', () => {
  beforeEach(() => resetResponseCounters());

  it('detects "what do you mean" follow-up', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, { id: '1', role: 'assistant', content: 'I am AuraOS, your assistant.', intent: 'name' });
    ctx = setLastIntent(ctx, 'name');

    const result = detectFollowUp(ctx, 'what do you mean');
    expect(result.intent).toBe('explain_more');
    expect(result.confidence).toBe('high');
    expect(result.data?.lastMessage).toBe('I am AuraOS, your assistant.');
    expect(result.data?.lastIntent).toBe('name');
  });

  it('detects "wdym" abbreviation follow-up', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, { id: '1', role: 'assistant', content: 'I can launch apps.', intent: 'capabilities' });

    const result = detectFollowUp(ctx, 'wdym');
    expect(result.intent).toBe('explain_more');
    expect(result.confidence).toBe('high');
  });

  it('detects "why" follow-up', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, { id: '1', role: 'assistant', content: 'I use local pattern matching.', intent: 'identity_ai' });

    const result = detectFollowUp(ctx, 'why?');
    expect(result.intent).toBe('explain_why');
    expect(result.confidence).toBe('medium');
  });

  it('detects "how" follow-up', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, { id: '1', role: 'assistant', content: 'I can launch apps.', intent: 'capabilities' });

    const result = detectFollowUp(ctx, 'how?');
    expect(result.intent).toBe('explain_how');
    expect(result.confidence).toBe('medium');
  });

  it('detects "tell me more" follow-up', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, { id: '1', role: 'assistant', content: 'I can launch apps.', intent: 'capabilities' });

    const result = detectFollowUp(ctx, 'tell me more');
    expect(result.intent).toBe('show_details');
    // Without listed items, confidence is medium
    expect(result.confidence).toBe('medium');
  });

  it('does not match unrelated messages as follow-up', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, { id: '1', role: 'assistant', content: 'I am AuraOS.', intent: 'name' });

    const result = detectFollowUp(ctx, 'open firefox');
    expect(result.intent).toBe('none');
    expect(result.confidence).toBe('low');
  });

  it('processWithContext handles follow-up end-to-end', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, { id: '1', role: 'assistant', content: 'I am AuraOS, your assistant.', intent: 'name' });
    ctx = setLastIntent(ctx, 'name');

    const detResponse = getDeterministicResponse('what do you mean');
    // detResponse will be null since "what do you mean" isn't a deterministic intent
    expect(detResponse).toBeNull();

    const result = processWithContext(ctx, 'what do you mean', null);
    expect(result.handled).toBe(true);
    expect(result.response?.content).toContain('I am AuraOS, your assistant.');
  });

  it('processWithContext handles unknown message', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, { id: '1', role: 'assistant', content: 'Hello!', intent: 'greeting' });

    const detResponse = getDeterministicResponse('random gibberish xyz');
    expect(detResponse).toBeNull();

    const result = processWithContext(ctx, 'random gibberish xyz', null);
    expect(result.handled).toBe(false);
  });
});

describe('ProcessedFollowUp structure', () => {
  beforeEach(() => resetResponseCounters());

  it('has required fields', () => {
    const ctx = createContext();
    const result = processWithContext(ctx, 'hello', getDeterministicResponse('hello'));

    expect(result.handled).toBeDefined();
    expect(result.newContext).toBeDefined();
    if (result.response) {
      expect(result.response.content).toBeTruthy();
      expect(result.response.tone).toBeDefined();
    }
  });

  it('unknown message returns handled false', () => {
    const ctx = createContext();
    const result = processWithContext(ctx, 'xyz unknown message xyz', null);

    expect(result.handled).toBe(false);
    expect(result.response).toBeUndefined();
    expect(result.newContext.messages.length).toBeGreaterThan(0);
  });
});

describe('Conversation context - follow-up intents (Phase 2)', () => {
  beforeEach(() => resetResponseCounters());

  it('follow-up: "tell me more" after capabilities question', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, {
      id: '1',
      role: 'assistant',
      content: "I'm AuraOS, your local-first computer assistant. Here's what I can do right now: ...",
      intent: 'capabilities',
    });
    ctx = setLastIntent(ctx, 'capabilities');
    ctx = setLastSubject(ctx, 'capabilities');

    const result = processWithContext(ctx, 'tell me more', null);
    expect(result.handled).toBe(true);
    expect(result.response?.content).toContain('more detail');
  });

  it('follow-up: "which ones?" after capabilities question', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, {
      id: '1',
      role: 'assistant',
      content: "Launch installed applications by name (e.g., \"open Firefox\").",
      intent: 'capabilities',
    });
    ctx = setLastIntent(ctx, 'capabilities');
    ctx = setLastSubject(ctx, 'applications');

    const result = processWithContext(ctx, 'which ones?', null);
    expect(result.handled).toBe(true);
    expect(result.response?.content).toContain('launch applications');
  });

  it('follow-up: "what about files?" after capabilities question', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, {
      id: '1',
      role: 'assistant',
      content: "Browse your files through My Files...",
      intent: 'capabilities',
    });
    ctx = setLastIntent(ctx, 'capabilities');

    const result = processWithContext(ctx, 'what about files?', null);
    expect(result.handled).toBe(true);
    expect(result.response?.content).toContain('My Files');
  });

  it('follow-up: "what about applications?" after capabilities question', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, {
      id: '1',
      role: 'assistant',
      content: "Launch installed applications by name...",
      intent: 'capabilities',
    });
    ctx = setLastIntent(ctx, 'capabilities');

    const result = processWithContext(ctx, 'what about applications?', null);
    expect(result.handled).toBe(true);
    expect(result.response?.content).toContain('launch installed applications');
  });

  it('follow-up: "can you give an example?" after capabilities question', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, {
      id: '1',
      role: 'assistant',
      content: 'Launch installed applications by name (e.g., "open Firefox").',
      intent: 'capabilities',
    });
    ctx = setLastIntent(ctx, 'capabilities');

    const result = processWithContext(ctx, 'can you give an example?', null);
    expect(result.handled).toBe(true);
    expect(result.response?.content).toContain('more detail');
  });

  it('follow-up: "continue." after capabilities question', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, {
      id: '1',
      role: 'assistant',
      content: 'Launch installed applications by name...',
      intent: 'capabilities',
    });
    ctx = setLastIntent(ctx, 'capabilities');

    const result = processWithContext(ctx, 'continue.', null);
    expect(result.handled).toBe(true);
    expect(result.response?.content).toContain('more detail');
  });

  it('follow-up: "go on." after capabilities question', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, {
      id: '1',
      role: 'assistant',
      content: 'Launch installed applications by name...',
      intent: 'capabilities',
    });
    ctx = setLastIntent(ctx, 'capabilities');

    const result = processWithContext(ctx, 'go on.', null);
    expect(result.handled).toBe(true);
    expect(result.response?.content).toContain('more detail');
  });

  it('follow-up: "give me details." after capabilities question', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, {
      id: '1',
      role: 'assistant',
      content: "I'm AuraOS, your local-first computer assistant.",
      intent: 'capabilities',
    });
    ctx = setLastIntent(ctx, 'capabilities');

    const result = processWithContext(ctx, 'give me details.', null);
    expect(result.handled).toBe(true);
    expect(result.response?.content).toContain('more detail');
  });

  it('yes answers pending confirmation (launch application)', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, {
      id: '1',
      role: 'assistant',
      content: 'Found **Firefox**. Launch it?',
      intent: 'launch_application',
    });
    ctx = setPendingAction(ctx, {
      type: 'launch_application',
      data: { applicationName: 'Firefox' },
      timestamp: Date.now(),
      expiresAt: Date.now() + 30000,
      requiresConfirmation: true,
    });

    const result = processWithContext(ctx, 'yes', null);
    expect(result.handled).toBe(true);
    expect(result.response?.content).toContain('Launching **Firefox**');
    expect(result.response?.action?.type).toBe('launch_application');
  });

  it('no answers pending confirmation (launch application)', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, {
      id: '1',
      role: 'assistant',
      content: 'Found **Firefox**. Launch it?',
      intent: 'launch_application',
    });
    ctx = setPendingAction(ctx, {
      type: 'launch_application',
      data: { applicationName: 'Firefox' },
      timestamp: Date.now(),
      expiresAt: Date.now() + 30000,
      requiresConfirmation: true,
    });

    const result = processWithContext(ctx, 'no', null);
    expect(result.handled).toBe(true);
    expect(result.response?.content).toContain('Launch cancelled');
  });

  it('yes without pending confirmation is not treated as confirmation', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, { id: '1', role: 'assistant', content: 'Hello!', intent: 'greeting' });

    const result = processWithContext(ctx, 'yes', null);
    expect(result.handled).toBe(false);
  });

  it('changing topics during conversation', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, { id: '1', role: 'assistant', content: 'I can launch apps.', intent: 'capabilities' });
    ctx = setLastIntent(ctx, 'capabilities');

    // User asks about name - new topic
    const detResponse = getDeterministicResponse('what is my name');
    expect(detResponse).not.toBeNull();

    const result = processWithContext(ctx, 'what is my name', detResponse);
    expect(result.handled).toBe(true);
    expect(result.response?.content).toContain('AuraOS');
  });

  it('expired context does not match follow-up', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, { id: '1', role: 'assistant', content: 'I can launch apps.', intent: 'capabilities' });
    ctx = setLastIntent(ctx, 'capabilities');

    // Expire the context
    ctx = { ...ctx, updatedAt: Date.now() - 600000 }; // 10 minutes ago

    const result = processWithContext(ctx, 'tell me more', null);
    expect(result.handled).toBe(false);
  });

  it('empty conversation history returns no follow-up', () => {
    const ctx = createContext();
    const result = processWithContext(ctx, 'tell me more', null);
    expect(result.handled).toBe(false);
  });

  it('ambiguous follow-up after capability question', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, { id: '1', role: 'assistant', content: 'I can launch apps.', intent: 'capabilities' });
    ctx = setLastIntent(ctx, 'capabilities');

    const result = processWithContext(ctx, 'random words', null);
    expect(result.handled).toBe(false);
  });

  it('multiple consecutive follow-ups', () => {
    let ctx = createContext();
    ctx = addMessage(ctx, {
      id: '1',
      role: 'assistant',
      content: 'I can launch applications by name.',
      intent: 'capabilities',
    });
    ctx = setLastIntent(ctx, 'capabilities');

    // First follow-up: "which ones?"
    const result1 = processWithContext(ctx, 'which ones?', null);
    expect(result1.handled).toBe(true);
    ctx = result1.newContext;

    // Second follow-up: "tell me more"
    const result2 = processWithContext(ctx, 'tell me more', null);
    expect(result2.handled).toBe(true);
    expect(result2.response?.content).toContain('more detail');
  });

  it('greets with capitalized variations', () => {
    expect(getDeterministicResponse('HI')).not.toBeNull();
    expect(getDeterministicResponse('Hello')).not.toBeNull();
    expect(getDeterministicResponse('HEY')).not.toBeNull();
    expect(getDeterministicResponse('Good Morning')).not.toBeNull();
  });

  it('does not match hi inside other words', () => {
    expect(getDeterministicResponse('history')).toBeNull();
    expect(getDeterministicResponse('high')).toBeNull();
    expect(getDeterministicResponse('hike')).toBeNull();
    expect(getDeterministicResponse('this')).toBeNull();
    expect(getDeterministicResponse('highlight')).toBeNull();
    expect(getDeterministicResponse('highway')).toBeNull();
  });
});