// What Kaleb and Irony remember about Jed between conversations. Notes live in
// this browser only (no table, no server store) and ride along with each chat
// request, so clearing the chat never clears what they know.
export const ROOM_MEMORY_KEY = "war-room:memory:v1";
export const ROOM_MEMORY_SEEN_KEY = "war-room:memory-seen:v1";
export const MAX_MEMORY_NOTES = 60;
export const MAX_MEMORY_NOTE_CHARS = 240;
export const MAX_MEMORY_TURN_CHARS = 6_000;
export const MAX_MEMORY_TURNS = 60;

export type MemoryTurn = { role: "user" | "assistant"; text: string };

/** Keeps only short, unique, plain-text notes; newest win when over the limit. */
export function sanitizeMemoryNotes(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const notes: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const note = item.replace(/\s+/g, " ").trim().slice(0, MAX_MEMORY_NOTE_CHARS);
    const key = note.toLowerCase();
    if (!note || seen.has(key)) continue;
    seen.add(key);
    notes.push(note);
  }
  return notes.slice(-MAX_MEMORY_NOTES);
}

export function sanitizeMemoryTurns(value: unknown): MemoryTurn[] {
  if (!Array.isArray(value)) return [];
  const turns: MemoryTurn[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const { role, text } = item as { role?: unknown; text?: unknown };
    if ((role !== "user" && role !== "assistant") || typeof text !== "string") continue;
    const clean = text.trim().slice(0, MAX_MEMORY_TURN_CHARS);
    if (clean) turns.push({ role, text: clean });
  }
  return turns.slice(-MAX_MEMORY_TURNS);
}

export function loadRoomMemory(): string[] {
  if (typeof window === "undefined") return [];
  try {
    return sanitizeMemoryNotes(JSON.parse(window.localStorage.getItem(ROOM_MEMORY_KEY) ?? "[]"));
  } catch {
    return [];
  }
}

export function saveRoomMemory(notes: string[]): string[] {
  const clean = sanitizeMemoryNotes(notes);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ROOM_MEMORY_KEY, JSON.stringify(clean));
    } catch {
      /* storage full — the notes stay in this visit's memory */
    }
  }
  return clean;
}

/**
 * Appended to the system prompt after the persona. Informs content only: the
 * no-standing-agenda rule still decides what gets raised.
 */
export function memoryPromptBlock(notes: string[]): string {
  const clean = sanitizeMemoryNotes(notes);
  if (clean.length === 0) return "";
  return `WHAT YOU ALREADY KNOW ABOUT JED: You and Jed have talked many times; this is never a first meeting. He told you the things below in earlier conversations. Treat them as things you simply know: never make him repeat them, never act like a stranger, and use them whenever they bear on what he is asking now. Do not recite this list, and do not steer the conversation toward it.\n${clean.map((note) => `- ${note}`).join("\n")}`;
}
