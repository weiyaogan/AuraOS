/**
 * useUserName Hook
 *
 * React hook for reading and updating the user's display name.
 * Keeps components in sync across the app via a custom DOM event.
 */

import { useState, useEffect, useCallback } from 'react';
import { getUserName, setUserName, clearUserName, NAME_CHANGE_EVENT } from '../services/userName';

export function useUserName() {
  const [name, setNameState] = useState<string | null>(null);

  // Load name from localStorage on mount
  useEffect(() => {
    setNameState(getUserName());
  }, []);

  // Listen for name changes from other components (e.g. Settings page)
  useEffect(() => {
    const handler = () => setNameState(getUserName());
    window.addEventListener(NAME_CHANGE_EVENT, handler);
    return () => window.removeEventListener(NAME_CHANGE_EVENT, handler);
  }, []);

  const setName = useCallback((newName: string) => {
    setUserName(newName);
    setNameState(newName);
  }, []);

  const clearName = useCallback(() => {
    clearUserName();
    setNameState(null);
  }, []);

  return { name, setName, clearName };
}