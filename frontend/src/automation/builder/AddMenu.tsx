import { useEffect, useLayoutEffect, useRef } from "react";
import { BOX_NAMES, BOXES_FOR, type BoxType, type FlowKind } from "../shared/flow.ts";
import { BOX_INFO } from "./boxInfo.ts";

/** `at`: where on the canvas the menu opens, in pixels from its top left. */
export function AddMenu({ kind, at, onPick, onClose }: { kind: FlowKind; at: { x: number; y: number }; onPick: (type: BoxType) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // Keeps the whole menu inside the canvas.
  useLayoutEffect(() => {
    const menu = ref.current!, canvas = menu.offsetParent!;
    menu.style.left = `${Math.max(8, Math.min(at.x, canvas.clientWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(at.y, canvas.clientHeight - menu.offsetHeight - 8))}px`;
  }, [at]);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [onClose]);

  function keys(e: React.KeyboardEvent) {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const buttons = [...ref.current!.querySelectorAll("button")];
    const next = buttons.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowDown" ? 1 : -1);
    buttons[(next + buttons.length) % buttons.length]!.focus();
  }
  return (
    <div ref={ref} className="add-menu" role="menu" aria-label="Add a box" onKeyDown={keys}>
      {BOXES_FOR[kind].map((type) => {
        const { icon: Icon, about } = BOX_INFO[type];
        return <button key={type} type="button" role="menuitem" onClick={() => onPick(type)}><Icon size={18} aria-hidden /><span><strong>{BOX_NAMES[type]}</strong><small>{about}</small></span></button>;
      })}
    </div>
  );
}
