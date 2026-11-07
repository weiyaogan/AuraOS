/**
 * User Name Service
 *
 * Manages the user's display name locally.
 * No AI, no external services, no network requests.
 */

const USER_NAME_KEY = 'auraos.user_name';
export const NAME_CHANGE_EVENT = 'auraos-user-name-changed';

/**
 * Get the stored user name, or null if not set.
 */
export function getUserName(): string | null {
  try {
    const stored = localStorage.getItem(USER_NAME_KEY);
    if (!stored) return null;
    return stored;
  } catch {
    return null;
  }
}

/**
 * Save the user's name locally.
 * Dispatches a custom event so other components can react to the change.
 */
export function setUserName(name: string): void {
  try {
    localStorage.setItem(USER_NAME_KEY, name.trim());
    window.dispatchEvent(new CustomEvent(NAME_CHANGE_EVENT));
  } catch (error) {
    console.error('[UserName] Failed to save name:', error);
  }
}

/**
 * Clear the stored user name.
 * Dispatches a custom event so other components can react to the change.
 */
export function clearUserName(): void {
  try {
    localStorage.removeItem(USER_NAME_KEY);
    window.dispatchEvent(new CustomEvent(NAME_CHANGE_EVENT));
  } catch (error) {
    console.error('[UserName] Failed to clear name:', error);
  }
}

/**
 * Check whether a user name is currently stored.
 */
export function hasUserName(): boolean {
  return getUserName() !== null;
}