"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { LiveMap } from "./live-map";
import type { Day, Theme } from "./map-images";

type State = "off" | "ready" | "on";

// Phones, tablets, data-saver and weaker computers keep the still picture.
export function canRunLiveMap() {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (
    matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1024px) and (min-aspect-ratio: 1/1)").matches &&
    !n.connection?.saveData &&
    (n.deviceMemory ?? 8) >= 4
  );
}

// Loads the draggable 3D map after the mouse first moves over the hero. It takes
// over from the still picture only once it is dragged.
export function useLiveMap(
  host: RefObject<HTMLDivElement | null>,
  theme: Theme,
  day: Day,
  ground: readonly (readonly [number, number])[],
): State {
  const [state, setState] = useState<State>("off");
  const map = useRef<LiveMap | undefined>(undefined);
  const latest = useRef({ day, ground });

  useEffect(() => {
    latest.current = { day, ground };
  });

  useEffect(() => {
    // the canvas host sits inside the map layer, so look up the hero itself
    const box = host.current, hero = box?.closest<HTMLElement>("[data-hero]");
    if (!box || !hero || !canRunLiveMap()) return;
    const stop = new AbortController();
    const pins = hero.querySelectorAll<HTMLElement>("[data-pin]");
    const canvas = document.createElement("canvas");

    async function load() {
      box!.append(canvas);
      const { createLiveMap } = await import("./live-map");
      if (stop.signal.aborted) return;
      const made = await createLiveMap(
        canvas,
        theme,
        latest.current.day,
        latest.current.ground,
        (at) => {
          const words = hero!.querySelector("h1")!.getBoundingClientRect(), top = hero!.getBoundingClientRect().top;
          at.forEach(([x, y], i) => {
            const pin = pins[i];
            pin.style.transform = `translate(${x}px, ${y}px)`;
            pin.dataset.hidden = String(y < 90 || x < 20 || x > innerWidth - 20 || (x < words.right + 30 && y > words.top - top - 50));
            pin.dataset.flip = String(x > innerWidth - 260);
          });
        },
        () => setState("on"),
        stop.signal,
      );
      if (!made) return;
      if (stop.signal.aborted) return made.dispose();
      map.current = made;
      made.setDay(latest.current.day);
      setState((s) => (s === "off" ? "ready" : s));
    }
    hero.addEventListener("pointermove", () => load().catch(() => canvas.remove()), { once: true, signal: stop.signal });

    return () => {
      stop.abort();
      map.current?.dispose();
      map.current = undefined;
      canvas.remove();
      pins.forEach((p) => {
        p.style.transform = "";
        delete p.dataset.hidden;
        delete p.dataset.flip;
      });
      setState("off");
    };
  }, [host, theme]);

  useEffect(() => map.current?.setDay(day), [day]);

  return state;
}
