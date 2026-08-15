"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

interface PendingHighlight {
  id: string;
  quote: string;
}

const HighlightContext = createContext<{
  pending: PendingHighlight | null;
  setPending: (highlight: PendingHighlight | null) => void;
  panelHighlightId: string | null;
  openHighlight: (id: string) => void;
  closeHighlight: () => void;
} | null>(null);

// Bridges HighlightableBody (near the top of the article) and
// ResponseThread's composer (further down, past charts/hashtags/disclosure)
// — both client components, but with plain server-rendered JSX in between
// that has no reason to know this exists. Context instead of prop drilling,
// since page.tsx builds those intervening blocks inline rather than as
// components a prop could thread through.
export function HighlightProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingHighlight | null>(null);
  const [panelHighlightId, setPanelHighlightId] = useState<string | null>(null);

  const openHighlight = (id: string) => setPanelHighlightId(id);
  const closeHighlight = () => setPanelHighlightId(null);

  return (
    <HighlightContext.Provider value={{ pending, setPending, panelHighlightId, openHighlight, closeHighlight }}>
      {children}
    </HighlightContext.Provider>
  );
}

export function useHighlightContext() {
  const ctx = useContext(HighlightContext);
  if (!ctx) throw new Error("useHighlightContext must be used within HighlightProvider");
  return ctx;
}
