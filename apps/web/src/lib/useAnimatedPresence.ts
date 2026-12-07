import { useEffect, useState } from "react";

/**
 * Keeps an element mounted long enough for CSS exit animations to complete.
 */
export function useAnimatedPresence(open: boolean, exitDurationMs = 160): {
  mounted: boolean;
  visible: boolean;
} {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(raf);
    }

    setVisible(false);
    const timer = window.setTimeout(() => setMounted(false), exitDurationMs);
    return () => window.clearTimeout(timer);
  }, [open, exitDurationMs]);

  return { mounted, visible };
}
