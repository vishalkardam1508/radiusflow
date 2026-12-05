import { useEffect } from 'react';

/**
 * A convenience deterrent only. Publicly served assets and code remain accessible.
 * Do not block ordinary text-editing shortcuts such as Ctrl/Cmd+C or Ctrl/Cmd+V.
 */
export function usePreventBrowserSave(): void {
  useEffect(() => {
    const preventSave = (event: KeyboardEvent): void => {
      const saveShortcut = (event.ctrlKey || event.metaKey) &&
        !event.altKey && event.key.toLowerCase() === 's';
      if (!saveShortcut) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', preventSave, { capture: true });
    return () => window.removeEventListener('keydown', preventSave, { capture: true });
  }, []);
}
