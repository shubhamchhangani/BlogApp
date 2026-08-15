import "client-only";

import { ReactRenderer } from "@tiptap/react";
import type { SuggestionOptions } from "@tiptap/suggestion";

// Shared plumbing behind both the `/` slash-command menu and the `$` ticker
// mention popup. Uses this version of @tiptap/suggestion's built-in
// `props.mount()` — it takes over positioning (anchors to the cursor,
// repositions on scroll/resize/layout shifts) with no manual DOM math and
// no extra dependency (Tiptap's own official examples reach for tippy.js
// for this; not needed here, and one less package to keep updated —
// matches the solo-team bias toward fewer moving pieces,
// docs/00-product-decisions.md #11).
export interface SuggestionListRef {
  onKeyDown: (props: { event: KeyboardEvent }) => boolean;
}

/** Builds a Tiptap `suggestion.render` function for a given popup React
 * component. `Component` must forward a ref exposing `onKeyDown` (see
 * SuggestionListRef) so arrow keys/Enter navigate the list instead of the
 * editor content while the popup is open. */
export function createSuggestionRender<I, TSelected = I>(
  Component: React.ComponentType<{ items: I[]; command: (item: TSelected) => void }>,
): NonNullable<SuggestionOptions<I, TSelected>["render"]> {
  return () => {
    let component: ReactRenderer<SuggestionListRef> | null = null;
    let unmount: (() => void) | undefined;

    return {
      onStart: (props) => {
        component = new ReactRenderer(Component, { props, editor: props.editor });
        unmount = props.mount(component.element);
      },
      onUpdate: (props) => {
        component?.updateProps(props);
      },
      onKeyDown: (props) => {
        if (props.event.key === "Escape") {
          unmount?.();
          return true;
        }
        return component?.ref?.onKeyDown(props) ?? false;
      },
      onExit: () => {
        unmount?.();
        component?.destroy();
      },
    };
  };
}
