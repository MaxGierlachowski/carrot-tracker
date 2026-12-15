import { cn } from "@/lib/utils";

/** The carrot mark: brand body, income-green leaves. Decorative; pair it with the name. */
export function CarrotLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("size-[22px] shrink-0", className)}>
      <path
        d="M14.6 9.4c-2.6-2.6-6.4-1.5-8.3 1.9L2.6 19.6c-.5 1 .7 2.2 1.8 1.7l8.3-3.7c3.4-1.9 4.5-5.6 1.9-8.2Z"
        className="fill-brand"
      />
      <path
        d="M14.5 9.5 18 6m-3.2 2.2.6-5.2M15.8 9.2l5.2-.6"
        fill="none"
        stroke="var(--income)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="m7.5 13.5 1.5 1.5m-3.5 2 1.3 1.3"
        fill="none"
        stroke="var(--brand-soft)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
