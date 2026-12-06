import { cn } from "@/lib/utils";

/* Wordmark: the name over a lane marking that thins out to the right. */
export function Logo({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const dash = tone === "dark" ? "bg-lane-mark" : "bg-brand";
  return (
    <span className={cn("inline-flex flex-col gap-1", className)} aria-label="Feedlane">
      <span className={cn("text-[1.05rem] leading-none font-semibold tracking-[-0.01em]", tone === "dark" ? "text-asphalt-ink" : "text-ink")}>
        Feedlane
      </span>
      <span aria-hidden className="flex gap-1">
        <span className={cn("h-[3px] w-5 rounded-full", dash)} />
        <span className={cn("h-[3px] w-5 rounded-full opacity-60", dash)} />
        <span className={cn("h-[3px] w-3 rounded-full opacity-30", dash)} />
      </span>
    </span>
  );
}
