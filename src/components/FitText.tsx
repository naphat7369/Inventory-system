'use client';

import { useLayoutEffect, useRef } from 'react';

// Use layout widths so the document preview's zoom never changes the printed fit.
export function FitText({ text, className = '' }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const label = ref.current;
    const box = label?.parentElement;
    if (!label || !box) return;
    const fit = () => {
      const scale = Math.min(1, Math.max(0, box.clientWidth - 2) / Math.max(1, label.offsetWidth));
      label.style.transform = `scaleX(${scale})`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    observer.observe(label);
    return () => observer.disconnect();
  }, [text]);
  return (
    <span className={`flex w-full min-w-0 justify-center overflow-hidden ${className}`} title={text}>
      <span ref={ref} className="shrink-0 whitespace-nowrap px-0.5">{text}</span>
    </span>
  );
}
