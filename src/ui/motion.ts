import { useEffect, useRef, useState } from 'react';

// The motion of the interface (docs/art-bible.md, section 6): everything moves in a few steps, never smoothly, and nothing runs longer than a third of a second.
// The animations are in the style of the windows (see wbWindow.tsx); this file only switches them on and off and tells a component when a number has changed.
// A phone that asks for reduced motion gets none (a rule in styles.css), and so does a player who turns Interface motion off in the settings: the page then has the class no-motion.
export function applyMotion(on: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('no-motion', !on);
}

// How many times the value has changed since the component was drawn (0 until the first change). A component puts this in the key of an element and a class on it,
// so the element is drawn again and its flash plays once for each change.
export function useChanged(value: unknown): number {
  const prev = useRef(value);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (prev.current !== value) {
      prev.current = value;
      setN((c) => c + 1);
    }
  }, [value]);
  return n;
}
