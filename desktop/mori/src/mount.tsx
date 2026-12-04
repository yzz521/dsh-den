import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { PetCharacter, type PetState } from "./PetCharacter";

const TRANSIENT = new Set<PetState>(["blink", "clicked", "happy", "completed", "reminder"]);

interface PetHandle {
  set: (next: PetState, holdMs?: number) => void;
  look: (dx: number, dy: number, dist: number) => void;
  poke: () => void;
}

function createHandle(): PetHandle & { bind: (api: PetHandle) => void } {
  let api: PetHandle = { set() {}, look() {}, poke() {} };
  return {
    set(next, holdMs) { api.set(next, holdMs); },
    look(dx, dy, dist) { api.look(dx, dy, dist); },
    poke() { api.poke(); },
    bind(next) { api = next; },
  };
}

function PetRoot({ handle }: { handle: ReturnType<typeof createHandle> }) {
  const [state, setState] = useState<PetState>("idle");
  const stateRef = useRef(state);
  const baseRef = useRef<PetState>("idle");
  const lockRef = useRef(0);
  const lastRef = useRef(Date.now());
  stateRef.current = state;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    handle.bind({
      set(next, holdMs = 0) {
        const now = Date.now();
        lastRef.current = now;
        const urgent = TRANSIENT.has(next);
        if (!urgent && now < lockRef.current && next !== "curious" && next !== "idle" && next !== "sleeping") return;
        if (next === stateRef.current && holdMs === 0) return;
        if (!TRANSIENT.has(next)) baseRef.current = next;
        setState(next);
        if (holdMs > 0) {
          lockRef.current = now + holdMs;
          window.setTimeout(() => {
            if (Date.now() >= lockRef.current) setState(baseRef.current);
          }, holdMs);
        } else {
          lockRef.current = 0;
        }
      },
      look(dx, dy, dist) {
        lastRef.current = Date.now();
        if (stateRef.current === "sleeping") {
          baseRef.current = "idle";
          setState("idle");
          return;
        }
        if (Date.now() < lockRef.current) return;
        const near = dist < 240 && dist > 1;
        const next: PetState = near ? "curious" : "idle";
        if (stateRef.current === "thinking" || stateRef.current === "working") return;
        if (next !== stateRef.current) {
          baseRef.current = next;
          setState(next);
        }
        void dx;
        void dy;
      },
      poke() { lastRef.current = Date.now(); },
    });
  }, [handle]);

  useEffect(() => {
    if (reduce) return;
    let timer = 0;
    const arm = () => {
      timer = window.setTimeout(() => {
        const current = stateRef.current;
        if ((current === "idle" || current === "curious") && Date.now() >= lockRef.current) {
          const back = current;
          setState("blink");
          window.setTimeout(() => {
            if (stateRef.current === "blink") setState(back);
          }, 150);
        }
        arm();
      }, 2800 + Math.random() * 4200);
    };
    arm();
    return () => window.clearTimeout(timer);
  }, [reduce]);

  useEffect(() => {
    if (reduce) return;
    const timer = window.setInterval(() => {
      if (Date.now() - lastRef.current > 90000 && (stateRef.current === "idle" || stateRef.current === "curious")) {
        baseRef.current = "sleeping";
        setState("sleeping");
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [reduce]);

  const [svg, setSvg] = useState<string | undefined>(undefined);
  useEffect(() => {
    let revision = -1;
    let stopped = false;
    const ask = async (path: string) => {
      const req = (window as unknown as { require?: (id: string) => { ipcRenderer: { invoke: (channel: string, payload: unknown) => Promise<{ status?: number; body?: { revision?: number; svg?: string } }> } } }).require;
      if (typeof req === "function") {
        return req("electron").ipcRenderer.invoke("api", { method: "GET", path });
      }
      const res = await fetch(path);
      const body = await res.json() as { revision?: number; svg?: string };
      return { status: res.status, body };
    };
    const tick = async () => {
      try {
        const meta = await ask("/api/workbench/pet-style?meta=1");
        const next = meta.body?.revision;
        if (stopped || meta.status !== undefined && meta.status >= 400 || typeof next !== "number" || next === revision) return;
        const full = await ask("/api/workbench/pet-style");
        if (stopped || full.status !== undefined && full.status >= 400 || typeof full.body?.svg !== "string") return;
        revision = next;
        setSvg(full.body.svg);
      } catch { /* 接口还没起来时继续用内置图 */ }
    };
    void tick();
    const timer = window.setInterval(() => { void tick(); }, 3000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, []);

  return <PetCharacter state={state} size={168} label="打开桌面助手" svg={svg} />;
}

function mount(host: HTMLElement): PetHandle {
  const handle = createHandle();
  createRoot(host).render(<PetRoot handle={handle} />);
  return handle;
}

window.PetActor = { mount };

declare global {
  interface Window {
    PetActor: { mount: (host: HTMLElement) => PetHandle };
  }
}
