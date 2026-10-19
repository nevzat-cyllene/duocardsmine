"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

type SaveToastApi = {
  flash: (message: string) => void;
};

const SaveToastContext = createContext<SaveToastApi>({ flash: () => {} });

export function SaveToastProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);

  const flash = useCallback((next: string) => {
    setMessage(next);
    setVisible(true);
    window.setTimeout(() => setVisible(false), 1400);
  }, []);

  const value = useMemo(() => ({ flash }), [flash]);

  return (
    <SaveToastContext.Provider value={value}>
      {children}
      <div
        className={`save-toast ${visible && message ? "save-toast-in" : ""}`}
        role="status"
        aria-live="polite"
      >
        {message}
      </div>
    </SaveToastContext.Provider>
  );
}

export function useSaveToast() {
  return useContext(SaveToastContext);
}
