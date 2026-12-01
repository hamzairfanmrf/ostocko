import { useEffect, useCallback, useRef } from 'react';

const CONFIRM_MESSAGE = 'You have unsaved changes. Are you sure you want to leave?';

interface UseUnsavedChangesOptions {
  isDirty: boolean;
}

export function useUnsavedChanges({ isDirty }: UseUnsavedChangesOptions) {
  const isDirtyRef = useRef(isDirty);

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  useEffect(() => {
    if (!isDirty) return;

    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = CONFIRM_MESSAGE;
    };

    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const checkNavigation = useCallback(
    (message: string = CONFIRM_MESSAGE): boolean => {
      if (isDirtyRef.current) {
        return window.confirm(message);
      }
      return true;
    },
    [],
  );

  return { checkNavigation };
}
