import React from "react";
import petSvg from "./petSvg";

export type PetState =
  | "idle"
  | "blink"
  | "happy"
  | "thinking"
  | "curious"
  | "clicked"
  | "working"
  | "reminder"
  | "completed"
  | "sleeping";

export interface PetCharacterProps {
  state?: PetState;
  size?: number;
  label?: string;
  className?: string;
  /** 用户在设置里上传的 SVG。缺省用内置 Mori。 */
  svg?: string;
  onClick?: () => void;
  onPointerEnter?: React.PointerEventHandler<HTMLButtonElement>;
  onPointerLeave?: React.PointerEventHandler<HTMLButtonElement>;
}

/**
 * Vector desktop pet. The SVG is a trusted local asset bundled with the app.
 * Keep window dragging on the surrounding Electron drag region, not this button.
 *
 * The upstream file imports `../assets/pet-character.svg?raw`. This Electron
 * page is not bundled by Vite, so the same SVG text is imported from `petSvg`,
 * which is generated from that file and injected inline.
 */
export function PetCharacter({
  state = "idle",
  size = 280,
  label = "打开桌面助手",
  className = "",
  svg,
  onClick,
  onPointerEnter,
  onPointerLeave,
}: PetCharacterProps) {
  const art = svg && svg.includes("<svg") ? svg : petSvg;
  const mori = /id=["']eyes-idle["']/.test(art);
  return (
    <button
      type="button"
      className={`pet-actor ${className}`.trim()}
      data-character={mori ? "mori" : "custom"}
      data-state={state}
      style={{ "--pet-size": `${size}px` } as React.CSSProperties}
      aria-label={label}
      title={label}
      onClick={onClick}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <span className="pet-actor__art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: art }} />
    </button>
  );
}

export default PetCharacter;
