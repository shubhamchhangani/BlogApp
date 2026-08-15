"use client";

import { createContext, useCallback, useContext, useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "destructive";
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

/** App-wide imperative confirm dialog — `useConfirm()` gives any component a
 * `confirm(options) => Promise<boolean>` function, no trigger element
 * required. This is the piece `DeletePostDialog`'s pattern (a self-contained
 * <AlertDialog> with its own <AlertDialogTrigger>) can't do: that pattern
 * only works when the confirmation is attached to one specific button.
 * Things like "you have unsaved changes, leave anyway?" need to ask from
 * arbitrary code (a beforeunload handler, a navigation guard), the same way
 * sonner's `toast()` can be called from anywhere without rendering a
 * <Toaster> next to every call site — this Provider is mounted once
 * (layout.tsx), same idea. Existing trigger-based dialogs (DeletePostDialog)
 * don't need to change; this is additive, for the cases that pattern can't
 * reach. */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ options: ConfirmOptions; resolve: (value: boolean) => void } | null>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      setState({ options, resolve });
    });
  }, []);

  const settle = (value: boolean) => {
    state?.resolve(value);
    setState(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AlertDialog open={state !== null} onOpenChange={(open) => !open && settle(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{state?.options.title}</AlertDialogTitle>
            {state?.options.description && <AlertDialogDescription>{state.options.description}</AlertDialogDescription>}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel render={<Button variant="outline" onClick={() => settle(false)}>{state?.options.cancelLabel ?? "Cancel"}</Button>} />
            <AlertDialogAction
              render={
                <Button variant={state?.options.variant === "destructive" ? "destructive" : "default"} onClick={() => settle(true)}>
                  {state?.options.confirmLabel ?? "Continue"}
                </Button>
              }
            />
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConfirmContext.Provider>
  );
}

/** Returns a function you call and `await` — e.g.
 * `if (!(await confirm({ title: "Discard changes?" }))) return;` — instead
 * of hand-rolling a one-off dialog + boolean state for every place in the
 * app that needs to ask "are you sure?". */
export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used within a ConfirmProvider (see layout.tsx)");
  return ctx;
}
