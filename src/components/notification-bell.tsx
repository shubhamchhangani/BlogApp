"use client";

import Link from "next/link";
import { useEffect, useState, type ComponentProps } from "react";
import { Bell, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyTitle } from "@/components/ui/empty";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAuth } from "@/lib/auth-context";
import { deleteNotification, markAllNotificationsRead, markNotificationRead, subscribeToNotifications } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import type { Notification } from "@/lib/types";

function describe(n: Notification): string {
  const actor = n.actor_display_name ?? "Someone";
  switch (n.type) {
    case "clap":
      return `${actor} clapped your post${n.post_title ? ` "${n.post_title}"` : ""}`;
    case "response":
      return `${actor} responded${n.post_title ? ` on "${n.post_title}"` : ""}`;
    case "follow":
      return `${actor} started following you`;
    case "new_post":
      return `${actor} published${n.post_title ? ` a new post "${n.post_title}"` : " a new post"}`;
    case "publication_submission":
      return `${actor} submitted${n.post_title ? ` "${n.post_title}"` : " a post"} to your publication`;
    case "publication_decision":
      return `${actor} reviewed your submission${n.post_title ? ` "${n.post_title}"` : ""}`;
    default:
      return `${actor} — new activity`;
  }
}

// Links to where the notification is "about" — the article (responses
// jump straight to #responses, reusing the anchor ResponseThread already
// has for HighlightableBody's "scroll to composer" flow) or the follower's
// own profile, or the publication's submission queue.
function href(n: Notification): string {
  if (n.type === "follow") return n.actor_slug ? `/author/${n.actor_slug}` : "#";
  if (n.type === "publication_submission" && n.publication_id) return `/publication/${n.publication_id}/submissions`;
  if (n.post_slug) return n.type === "response" ? `/${n.post_slug}#responses` : `/${n.post_slug}`;
  return "#";
}

// Spreads {...props} onto Button — DropdownMenuTrigger/SheetTrigger's `render`
// composition injects onClick/ref/aria-expanded/aria-haspopup onto whatever
// element it's given. Dropping those (as an earlier version of this
// component did, only accepting unreadCount/className) means the button
// renders but clicking it does nothing — same bug, same fix, as
// post-overflow-menu.tsx's OverflowTrigger.
function BellTrigger({ unreadCount, className, ...props }: { unreadCount: number } & ComponentProps<typeof Button>) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
      className={cn("relative", className)}
      {...props}
    >
      <Bell className="size-4.5" />
      {unreadCount > 0 && (
        <span
          aria-hidden
          className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-medium text-primary-foreground"
        >
          {unreadCount > 20 ? "20+" : unreadCount}
        </span>
      )}
    </Button>
  );
}

// A sibling of the row's own Link/SheetClose, not nested inside it —
// nesting an interactive button inside an <a> is invalid HTML and would
// also mean its click bubbles into the Link's navigate/SheetClose's close
// behavior no matter how carefully stopPropagation is applied. Desktop:
// fades in on row hover (matches embed-node-view.tsx's trash-button
// pattern). Mobile: always visible — there's no hover state on touch.
function DismissButton({ onDismiss, alwaysVisible }: { onDismiss: () => void; alwaysVisible?: boolean }) {
  return (
    <button
      type="button"
      aria-label="Dismiss notification"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDismiss();
      }}
      className={cn(
        "absolute top-1.5 right-1.5 rounded-sm p-1 opacity-0 hover:bg-muted group-hover/notif:opacity-100",
        alwaysVisible && "opacity-60",
      )}
    >
      <X className="size-3.5" />
    </button>
  );
}

function NotificationEmpty() {
  return (
    <Empty className="border-0 p-4">
      <EmptyTitle className="text-sm font-normal opacity-60">No notifications yet</EmptyTitle>
    </Empty>
  );
}

/** Bell + unread badge in the header, dropdown of the latest 20
 * notifications (see notifications.ts's subscribeToNotifications — the one
 * other deliberate onSnapshot listener in this app besides ClapButton's
 * documented exception). Scoped down from the full docs/02-database-design-doc.md
 * §9 design: no email digest (needs an email provider picked, still
 * undecided — see docs/04-backlog.md), no dedicated /notifications page —
 * the dropdown's latest 20 is the whole surface for this pass. Unread badge
 * is capped at what's visible in those 20 (shows "20+" past that), not a
 * separate count() aggregation query — a deliberately approximate v1
 * number, not a promise of exact accounting.
 *
 * Below `sm`, a dropdown squeezed into a narrow viewport is exactly what
 * `01-frontend-design-doc.md` §12 calls out as bad mobile UX for this
 * surface — it wants a full-screen takeover instead. Same split as
 * header-nav.tsx's nav/hamburger: one DropdownMenu (`hidden sm:block`) for
 * desktop, one Sheet (`sm:hidden`) for mobile, sharing all the read/unread
 * logic below and the same list markup. */
export function NotificationBell() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    // No signed-out reset needed — the component returns null below
    // whenever `!user`, so stale notification state never actually renders.
    if (!user) return;
    return subscribeToNotifications(user.uid, setNotifications);
  }, [user]);

  if (!user) return null;

  const unread = notifications.filter((n) => !n.read);
  const unreadIds = unread.map((n) => n.notification_id);

  const handleOpenChange = (open: boolean) => {
    // Mark-as-read on CLOSE, not open — so the unread state (bold text,
    // badge count) stays visible for the moment the reader is actually
    // looking at the dropdown, rather than clearing out from under them the
    // instant it renders.
    if (!open && unreadIds.length > 0) void markAllNotificationsRead(user.uid, unreadIds);
  };

  return (
    <>
      <DropdownMenu onOpenChange={handleOpenChange}>
        <DropdownMenuTrigger render={<BellTrigger unreadCount={unread.length} className="hidden sm:inline-flex" />} />
        <DropdownMenuContent align="end" className="w-80">
          {notifications.length === 0 && <NotificationEmpty />}
          {notifications.map((n, i) => (
            <div key={n.notification_id} className="group/notif relative">
              <DropdownMenuItem
                onClick={() => {
                  if (!n.read) void markNotificationRead(user.uid, n.notification_id);
                }}
                render={
                  <Link href={href(n)} className="flex flex-col items-start gap-0.5 pr-6 whitespace-normal">
                    <span className={cn("text-sm", !n.read && "font-medium")}>{describe(n)}</span>
                  </Link>
                }
              />
              <DismissButton onDismiss={() => void deleteNotification(user.uid, n.notification_id)} />
              {i < notifications.length - 1 && <DropdownMenuSeparator />}
            </div>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Sheet onOpenChange={handleOpenChange}>
        <SheetTrigger render={<BellTrigger unreadCount={unread.length} className="sm:hidden" />} />
        <SheetContent side="bottom" className="inset-0 h-dvh w-full rounded-none border-t-0 sm:max-w-none">
          <SheetHeader>
            <SheetTitle>Notifications</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col overflow-y-auto px-2">
            {notifications.length === 0 && <NotificationEmpty />}
            {notifications.map((n) => (
              <div key={n.notification_id} className="group/notif relative">
                <SheetClose
                  nativeButton={false}
                  render={<Link href={href(n)} />}
                  className="flex flex-col items-start gap-0.5 rounded-md py-3 pr-8 pl-2 text-left whitespace-normal hover:bg-muted"
                  onClick={() => {
                    if (!n.read) void markNotificationRead(user.uid, n.notification_id);
                  }}
                >
                  <span className={cn("text-sm", !n.read && "font-medium")}>{describe(n)}</span>
                </SheetClose>
                <DismissButton alwaysVisible onDismiss={() => void deleteNotification(user.uid, n.notification_id)} />
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
