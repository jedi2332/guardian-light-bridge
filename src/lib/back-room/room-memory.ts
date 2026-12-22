// What Kaleb and Irony remember about Jed between conversations. Notes live in
// this browser only (no table, no server store) and ride along with each chat
// request, so clearing the chat never clears what they know.
export const ROOM_MEMORY_KEY = "war-room:memory:v1";
export const ROOM_MEMORY_SEEN_KEY = "war-room:memory-seen:v1";
export const MAX_MEMORY_NOTES = 60;
export const MAX_MEMORY_NOTE_CHARS = 240;
export const MAX_MEMORY_TURN_CHARS = 6_000;
export const MAX_MEMORY_TURNS = 60;
// The memory update is a paid AI call, so it waits for this many new messages
// from Jed (or an explicit "remember this") instead of running on every reply.
export const MEMORY_UPDATE_EVERY = 5;
// One update may drop at most this many notes; a larger purge is ignored.
export const MAX_MEMORY_REMOVALS = 3;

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

/** What one update changed; `n` and `removed` are 1-based note numbers. */
export type MemoryChanges = {
  added: string[];
  edited: { n: number; note: string }[];
  removed: number[];
};

const cleanNote = (value: unknown) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_MEMORY_NOTE_CHARS) : "";

/** Keeps only changes that point at a real note; anything else is dropped. */
export function sanitizeMemoryChanges(value: unknown, noteCount: number): MemoryChanges {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const valid = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= noteCount;
  const added = (Array.isArray(raw["added"]) ? raw["added"] : []).map(cleanNote).filter(Boolean);
  const edited: MemoryChanges["edited"] = [];
  for (const item of Array.isArray(raw["edited"]) ? raw["edited"] : []) {
    if (!item || typeof item !== "object") continue;
    const { n, note } = item as { n?: unknown; note?: unknown };
    const clean = cleanNote(note);
    if (valid(n) && clean && !edited.some((edit) => edit.n === n)) edited.push({ n, note: clean });
  }
  const removed = [...new Set((Array.isArray(raw["removed"]) ? raw["removed"] : []).filter(valid))];
  return { added: added.slice(0, MAX_MEMORY_NOTES), edited, removed };
}

export function memoryChangeCount(changes: MemoryChanges): number {
  return changes.added.length + changes.edited.length + changes.removed.length;
}

/** Applies an update to the notes. A purge of more than a few notes is ignored. */
export function applyMemoryChanges(notes: string[], changes: MemoryChanges): string[] {
  const next: (string | null)[] = [...notes];
  for (const { n, note } of changes.edited) if (n >= 1 && n <= next.length) next[n - 1] = note;
  if (changes.removed.length <= MAX_MEMORY_REMOVALS) {
    for (const n of changes.removed) if (n >= 1 && n <= next.length) next[n - 1] = null;
  }
  return sanitizeMemoryNotes([...next.filter((note) => note !== null), ...changes.added]);
}

/**
 * True when the notes should be updated now: enough new messages from Jed have
 * piled up, or he asked for something to be remembered.
 */
export function memoryUpdateDue(jedMessages: string[]): boolean {
  if (jedMessages.length >= MEMORY_UPDATE_EVERY) return true;
  return jedMessages.some((text) => /\bremember\b|\bdon'?t (you )?forget\b|\bkeep in mind\b/i.test(text));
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
