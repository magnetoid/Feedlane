import { cn } from "@/lib/utils";

/* Wordmark: the name over a lane marking that thins out to the right. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex flex-col gap-1", className)} aria-label="Feedlane">
      <span className="text-[1.05rem] leading-none font-semibold tracking-[-0.01em] text-ink">Feedlane</span>
      <span aria-hidden className="flex gap-1">
        <span className="h-[3px] w-5 rounded-full bg-brand" />
        <span className="h-[3px] w-5 rounded-full bg-brand/60" />
        <span className="h-[3px] w-3 rounded-full bg-brand/30" />
      </span>
    </span>
  );
}
