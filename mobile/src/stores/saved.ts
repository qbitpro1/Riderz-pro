import type { StateStorage } from "zustand/middleware";
import { createJSONStorage } from "zustand/middleware";
import { readSaved, save } from "@/lib/storage";

const WAIT_MS = 250;
const waiting = new Map<string, { text: string; timer: ReturnType<typeof setTimeout> }>();

/** Tapping + five times writes the file once, a moment after the last tap. */
const files: StateStorage = {
  getItem: (name) => waiting.get(name)?.text ?? readSaved(name),
  setItem: (name, text) => {
    const had = waiting.get(name);
    if (had) clearTimeout(had.timer);
    waiting.set(name, { text, timer: setTimeout(() => flush(name), WAIT_MS) });
  },
  removeItem: (name) => {
    const had = waiting.get(name);
    if (had) clearTimeout(had.timer);
    waiting.delete(name);
    save(name, "null");
  },
};

function flush(name: string): void {
  const had = waiting.get(name);
  if (!had) return;
  clearTimeout(had.timer);
  waiting.delete(name);
  save(name, had.text);
}

/** Writes what is still waiting. Called when the app goes to the background, which may be its end. */
export const flushSaved = (): void => [...waiting.keys()].forEach(flush);

export const savedOnPhone = <T>() => createJSONStorage<T>(() => files);
