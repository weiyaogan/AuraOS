/**
 * Launch command parsing utilities.
 * Extracted for testability and reusability.
 */

const LAUNCH_COMMAND_PATTERN = /^\s*([a-z][a-z]*)\b([\s\S]*)$/i;

const LAUNCH_COMMAND_ALIASES: Record<string, string> = {
  open: 'open',
  launch: 'launch',
  start: 'start',
  run: 'run',
  execute: 'execute',
  opn: 'open',
  launc: 'launch',
  strt: 'start',
  runn: 'run',
  exect: 'execute',
};

/** Polite ending words/phrases that should be stripped from the end of application names. */
const POLITE_ENDINGS = [
  'please',
  'pls',
  'plz',
  'thanks',
  'thank you',
  'thankyou',
  'for me',
  'thanks a lot',
  'thank you very much',
  'thanks a bunch',
] as const;

/**
 * Trims punctuation, quotes, and whitespace from both ends of a string.
 */
export function trimApplicationName(value: string): string {
  return value
    .replace(/^[\s"'“”‘’.,!?;:()[\]{}]+/, '')
    .replace(/[\s"'“”‘’.,!?;:()[\]{}]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips polite endings from the end of an application name.
 * Only removes polite words/phrases that appear at the end of the string.
 * Case-insensitive, handles punctuation and extra whitespace.
 * Does not strip if it would remove a legitimate app name (like "Thank You").
 * But DOES strip if the entire string is just a polite ending (e.g., "thanks!").
 */
export function stripPoliteEndings(name: string): string {
  let result = name.trim();

  // Keep looping in case there are multiple polite endings (e.g., "please thanks")
  let changed = true;
  while (changed) {
    changed = false;
    for (const ending of POLITE_ENDINGS) {
      // Create a regex that matches the ending at the end of the string,
      // optionally preceded by whitespace, commas, or other punctuation
      const escapedEnding = ending.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(
        `\\s*[,;:]?\\s*${escapedEnding}\\s*[.,!?;:]*\\s*$`,
        'i'
      );
      if (regex.test(result)) {
        const stripped = result.replace(regex, '').trim();
        // If stripping results in empty, check if the ENTIRE string was just a polite ending.
        // If so, allow the stripping (return empty to be filtered out).
        // If the original had more content before the polite ending, preserve it.
        if (stripped.length === 0) {
          // Check if the entire string was just the polite ending (with optional punctuation)
          const fullMatchRegex = new RegExp(
            `^\\s*[,;:]?\\s*${ending.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[.,!?;:]*\\s*$`,
            'i'
          );
          if (fullMatchRegex.test(result)) {
            // Check if the string looks like a proper noun (multiple capital letters)
            // "Thank You" has multiple capitals -> proper noun, don't strip
            // "thank you" / "thanks!" -> all lowercase -> polite ending, strip it
            const capitalCount = (result.match(/[A-Z]/g) || []).length;
            const isProperNoun = capitalCount >= 2;
            if (!isProperNoun) {
              // The entire string was just this polite ending - allow stripping to empty
              result = '';
              changed = true;
              break;
            }
            // Otherwise, the polite ending was at the end of a longer name (e.g., "Thank You")
            // Don't strip it - preserve the legitimate app name
            continue;
          }
          // Otherwise, the polite ending was at the end of a longer name (e.g., "Thank You")
          // Don't strip it - preserve the legitimate app name
          continue;
        }
        result = stripped;
        changed = true;
        break; // Restart the loop after a match
      }
    }
  }

  return result;
}

/**
 * Parses a launch command string into a command and application names.
 * Returns null if the input doesn't match a launch command pattern.
 */
export interface ParsedLaunchCommand {
  command: string;
  applicationNames: string[];
}

export function parseLaunchCommand(input: string): ParsedLaunchCommand | null {
  const match = input.match(LAUNCH_COMMAND_PATTERN);
  if (!match) return null;

  const command = LAUNCH_COMMAND_ALIASES[match[1].toLowerCase()];
  if (!command) return null;

  const rest = (match[2] ?? '').trim();
  const rawNames = rest
    .split(/\s*(?:,|&|\band\b)\s*/i)
    .map((name) => trimApplicationName(name))
    .filter((name) => name.length > 0);

  const applicationNames: string[] = [];
  for (const rawName of rawNames) {
    // Strip polite endings from each raw name
    const politeStripped = stripPoliteEndings(rawName);

    const words = politeStripped.split(/\s+/).filter((word) => word.length > 0);
    const dedupedWords: string[] = [];
    for (const word of words) {
      const previous = dedupedWords[dedupedWords.length - 1];
      if (previous && previous.toLowerCase() === word.toLowerCase()) continue;
      dedupedWords.push(word);
    }
    const applicationName = dedupedWords.join(' ');
    if (
      applicationName &&
      !applicationNames.some(
        (name) => name.toLowerCase() === applicationName.toLowerCase(),
      )
    ) {
      applicationNames.push(applicationName);
    }
  }

  if (applicationNames.length === 0) return null;

  return { command, applicationNames };
}