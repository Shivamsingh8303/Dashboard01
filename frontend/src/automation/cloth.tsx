import type { CSSProperties } from "react";

/** Each answer has its own silk: the same one on the canvas, in the bot's swatch and in the week's cloth. */
export const silk = (index: number) => `var(--thread-${(index % 5) + 1})`;

export const UNDYED = "var(--undyed)";

/** Warp stripes, each as wide as its part. */
export function Stripes({ parts }: { parts: { colour: string; width: number }[] }) {
  return <>{parts.map((p, i) => <i key={i} style={{ "--colour": p.colour, flexGrow: p.width } as CSSProperties} />)}</>;
}

/** The colours of a bot's answers, side by side. */
export function Swatch({ colours }: { colours: string[] }) {
  const threads = colours.length ? colours.slice(0, 10) : [UNDYED];
  return <div className="cloth swatch" aria-hidden><Stripes parts={threads.map((colour) => ({ colour, width: 1 }))} /></div>;
}
