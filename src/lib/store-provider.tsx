"use client";

import { useState } from "react";
import { Provider } from "react-redux";

import { makeStore } from "@/lib/store";

// Safe for SSR/SEO despite living in the root layout: Next.js App Router's
// children-as-slot pattern means `{children}` here is already a fully
// server-rendered React element tree (the RSC payload for whichever
// page.tsx matched the request) by the time it reaches this "use client"
// boundary. Wrapping it in a Client Component Provider does NOT re-render
// or re-execute the Server Components inside it — only this file's own
// code joins the client bundle. ThemeProvider/AuthProvider already rely on
// this exact guarantee. Store is built once per browser session via
// useState's lazy-initializer form (not a ref — this codebase's lint config
// flags reading/writing ref.current during render) — the standard
// RTK+Next.js App Router pattern, so no state can leak across users/requests
// even though this app never renders this store on the server.
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(() => makeStore());
  return <Provider store={store}>{children}</Provider>;
}
