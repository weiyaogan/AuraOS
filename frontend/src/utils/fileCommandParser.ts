/**
 * File command parsing utilities.
 * Extracted for testability and reusability.
 */

const FILE_CATEGORY_KEYWORDS: Record<string, 'pdf' | 'image'> = {
  pdf: 'pdf',
  pdfs: 'pdf',
  image: 'image',
  images: 'image',
  picture: 'image',
  pictures: 'image',
  photo: 'image',
  photos: 'image',
  img: 'image',
  imgs: 'image',
};

const DESTINATION_KEYWORDS: Record<string, 'documents' | 'pictures'> = {
  document: 'documents',
  documents: 'documents',
  doc: 'documents',
  docs: 'documents',
  picture: 'pictures',
  pictures: 'pictures',
  photo: 'pictures',
  photos: 'pictures',
  image: 'pictures',
  images: 'pictures',
};

const SOURCE_KEYWORDS: Record<string, 'downloads'> = {
  download: 'downloads',
  downloads: 'downloads',
};

export type FileCategory = 'pdf' | 'image';

export interface FileCategoryRule {
  category: FileCategory;
  destination: 'documents' | 'pictures';
}

export interface OrganizeFilesCommand {
  type: 'organize_files';
  source: 'downloads';
  rules: FileCategoryRule[];
  unmatched_policy: 'leave_untouched';
}

export type FileCommandParseResult =
  | {
      success: true;
      command: OrganizeFilesCommand;
    }
  | {
      success: false;
      reason:
        | 'unsupported_command'
        | 'ambiguous_command'
        | 'missing_source'
        | 'missing_destination'
        | 'unsupported_category'
        | 'conflicting_rules'
        | 'missing_unmatched_policy';
      message: string;
    };

function extractSource(input: string): 'downloads' | null {
  const normalized = input.toLowerCase();
  for (const [keyword, source] of Object.entries(SOURCE_KEYWORDS)) {
    if (normalized.includes(keyword)) {
      return source;
    }
  }
  return null;
}

function extractRules(input: string): { rules: FileCategoryRule[]; errors: string[] } {
  const rules: FileCategoryRule[] = [];
  const errors: string[] = [];
  const seenCategories = new Set<FileCategory>();
  const seenDestinations = new Map<FileCategory, 'documents' | 'pictures'>();

  // Pattern to match "put X to Y" or "move X to Y" or "put X in Y" or "move X into Y"
  const patterns = [
    /(?:put|move|place)\s+(?:all\s+)?(?:my\s+)?(?:the\s+)?(?:all\s+)?(?<category>\w+(?:\s+\w+)?)\s+(?:to|into|in)\s+(?<destination>\w+(?:\s+\w+)*)/gi,
    /(?<category>\w+(?:\s+\w+)?)\s+(?:to|into|in)\s+(?<destination>\w+(?:\s+\w+)*)/gi,
  ];

  let hasExplicitRule = false;
  for (const pattern of patterns) {
    const matches = [...input.matchAll(pattern)];
    for (const match of matches) {
      if (match.groups?.category && match.groups?.destination) {
        hasExplicitRule = true;
        const categoryRaw = match.groups!.category.trim().toLowerCase();
        const destRaw = match.groups!.destination.trim().toLowerCase();

        const category = FILE_CATEGORY_KEYWORDS[categoryRaw];
        const destination = DESTINATION_KEYWORDS[destRaw];

        if (!category) {
          errors.push(`Unsupported file category: "${match.groups!.category}"`);
          continue;
        }
        if (!destination) {
          errors.push(`Unsupported destination: "${match.groups!.destination}"`);
          continue;
        }

        if (seenCategories.has(category)) {
          if (seenDestinations.get(category) !== destination) {
            errors.push(`Conflicting destinations for ${category}: "${seenDestinations.get(category)}" vs "${destination}"`);
            continue;
          }
        }

        seenCategories.add(category);
        seenDestinations.set(category, destination);
        rules.push({ category, destination });
      }
    }
  }

  // Also check for simple "X to Y" patterns in the remaining text
  if (!hasExplicitRule) {
    const simplePattern = /(?<category>pdf|pdfs|image|images|picture|pictures|photo|photos|img|imgs)\s+(?:to|into|in)\s+(?<destination>documents?|pictures?)/gi;
    const matches = [...input.matchAll(simplePattern)];
    for (const match of matches) {
      if (match.groups?.category && match.groups?.destination) {
        const category = FILE_CATEGORY_KEYWORDS[match.groups!.category];
        const destination = DESTINATION_KEYWORDS[match.groups!.destination];
        if (category && destination) {
          if (seenCategories.has(category)) {
            if (seenDestinations.get(category) !== destination) {
              continue; // Skip conflicting
            }
          }
          seenCategories.add(category);
          seenDestinations.set(category, destination);
          rules.push({ category, destination });
        }
      }
    }
  }

  return { rules, errors };
}

/**
 * Parses a file organization command string into a structured command.
 * Returns an error result if the input doesn't match a supported file organization command pattern.
 */
export function parseFileCommand(input: string): {
  success: true;
  command: OrganizeFilesCommand;
} | {
  success: false;
  reason: string;
} {
  const normalized = input.toLowerCase().trim();
  
  // Check for organize/sort/move commands
  const organizeMatch = input.match(/^\s*(organize|organise|move|sort)\b/i);
  if (!organizeMatch) {
    return { success: false, reason: 'unsupported_command' };
  }

  // Extract source
  const source = extractSource(normalized);
  if (!source) {
    return { success: false, reason: 'missing_source' };
  }

  // Extract rules
  const { rules, errors } = extractRules(input);
  if (errors.length > 0) {
    return { success: false, reason: errors.join('; ') };
  }
  if (rules.length === 0) {
    return { success: false, reason: 'missing_destination' };
  }

  // Check for conflicting rules
  const seenCategories = new Map<string, string>();
  for (const rule of rules) {
    if (seenCategories.has(rule.category)) {
      if (seenCategories.get(rule.category) !== rule.destination) {
        return { success: false, reason: 'conflicting_rules' };
      }
    }
    seenCategories.set(rule.category, rule.destination);
  }

  return {
    success: true,
    command: {
      type: 'organize_files',
      source: 'downloads',
      rules,
      unmatched_policy: 'leave_untouched',
    },
  };
}