import { useEffect, useState } from "react";

/** True on a demo page. Known after the first render, which has to match the server's. */
export function useIsDemo(): boolean {
  const [isDemo, setIsDemo] = useState(false);
  useEffect(() => setIsDemo(Boolean(document.documentElement.dataset.demo)), []);
  return isDemo;
}
