import { Bell } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { dateTime, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { markRead, useNotices, useReadNotices } from "@/state/notices";

/*
  The inbox in the top bar: everything that needs someone, for the shops in view, newest
  first. Opening a notice marks it read; read state is kept in this browser.
*/

export function Notifications() {
  const notices = useNotices();
  const read = useReadNotices();
  const [open, setOpen] = useState(false);
  const unread = notices.filter((n) => !read.has(n.id));

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="relative h-8 gap-1.5 px-2 text-ink-2"
        onClick={() => setOpen(true)}
        aria-label={unread.length ? `Notifications, ${unread.length} new` : "Notifications"}
      >
        <Bell className="size-4" aria-hidden />
        {unread.length > 0 && (
          <span className="tabular rounded-full bg-warn-soft px-1.5 text-xs font-medium text-warn" aria-hidden>
            {unread.length}
          </span>
        )}
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader className="border-b border-line pr-12">
            <SheetTitle className="text-ink">Notifications</SheetTitle>
            <SheetDescription>
              {notices.length === 0
                ? "Nothing needs you right now."
                : unread.length
                  ? `${unread.length} new of ${notices.length}. Opening one marks it read.`
                  : "All read. They stay here until what they report is resolved."}
            </SheetDescription>
            {unread.length > 0 && (
              <Button variant="outline" size="sm" className="mt-2 w-fit" onClick={() => markRead(notices.map((n) => n.id))}>
                Mark all as read
              </Button>
            )}
          </SheetHeader>

          <ul className="divide-y divide-line">
            {notices.map((n) => {
              const isNew = !read.has(n.id);
              return (
                <li key={n.id} className={cn("px-4 py-3", isNew && "bg-brand-soft/40")}>
                  <div className="flex items-baseline justify-between gap-3">
                    <Link
                      to={n.link}
                      onClick={() => {
                        markRead([n.id]);
                        setOpen(false);
                      }}
                      className={cn("underline-offset-4 hover:underline", isNew ? "font-semibold text-ink" : "font-medium text-ink")}
                    >
                      {n.title}
                    </Link>
                    {isNew && <span className="shrink-0 text-xs font-medium text-brand">New</span>}
                  </div>
                  <p className="mt-0.5 text-ink-2">{n.detail}</p>
                  <p className="mt-1 text-xs text-ink-3" title={dateTime(n.at)}>
                    {timeAgo(n.at)}
                  </p>
                </li>
              );
            })}
          </ul>
        </SheetContent>
      </Sheet>
    </>
  );
}
