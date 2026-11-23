/**
 * Welcome/Onboarding Service
 *
 * Manages the first-time setup experience for AuraOS.
 * Tracks completion locally without external services.
 */

const WELCOME_COMPLETED_KEY = 'auraos.welcome_completed';
const WELCOME_VERSION_KEY = 'auraos.welcome_version';

/**
 * Current welcome version - increment when making significant changes
 * that should re-show the welcome screen to existing users.
 */
export const CURRENT_WELCOME_VERSION = 1;

/**
 * Check if the welcome experience has been completed for the current version
 */
export function isWelcomeCompleted(): boolean {
  try {
    const completed = localStorage.getItem(WELCOME_COMPLETED_KEY);
    const version = localStorage.getItem(WELCOME_VERSION_KEY);
    
    if (!completed || completed !== 'true') return false;
    if (!version || parseInt(version, 10) !== CURRENT_WELCOME_VERSION) return false;
    
    return true;
  } catch {
    return false;
  }
}

/**
 * Mark the welcome experience as completed
 */
export function markWelcomeCompleted(): void {
  try {
    localStorage.setItem(WELCOME_COMPLETED_KEY, 'true');
    localStorage.setItem(WELCOME_VERSION_KEY, String(CURRENT_WELCOME_VERSION));
  } catch (error) {
    console.error('[Welcome] Failed to save completion status:', error);
  }
}

/**
 * Reset the welcome experience (for testing or "Show Again" button)
 */
export function resetWelcome(): void {
  try {
    localStorage.removeItem(WELCOME_COMPLETED_KEY);
    localStorage.removeItem(WELCOME_VERSION_KEY);
  } catch (error) {
    console.error('[Welcome] Failed to reset welcome status:', error);
  }
}

/**
 * Get welcome status for display/debugging
 */
export function getWelcomeStatus(): { completed: boolean; version: number } {
  return {
    completed: isWelcomeCompleted(),
    version: CURRENT_WELCOME_VERSION,
  };
}