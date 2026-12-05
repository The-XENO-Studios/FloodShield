"use client";

import { useSyncExternalStore } from "react";

export type Lang = "en" | "bn";

// One language for the whole page. The বাংলা button in the hero changes it,
// and every section reads it. The choice is remembered on this device.
const listeners = new Set<() => void>();

function read(): Lang {
  try {
    return localStorage.getItem("lang") === "bn" ? "bn" : "en";
  } catch {
    return "en";
  }
}

let current: Lang | undefined;

function get(): Lang {
  return (current ??= read());
}

export function setLang(next: Lang) {
  current = next;
  try {
    localStorage.setItem("lang", next);
  } catch {}
  document.documentElement.lang = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLang(): [Lang, (next: Lang) => void] {
  const lang = useSyncExternalStore(subscribe, get, () => "en" as Lang);
  return [lang, setLang];
}
