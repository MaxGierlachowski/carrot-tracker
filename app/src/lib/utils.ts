import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merges Tailwind classNames; later classes win, as on the web. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
