import type { UIMessage } from "ai";

// Recover both existing snapshots; equal length/last ID does not mean equal history.
export function mergeSavedMessages(stored: UIMessage[], current: UIMessage[]): UIMessage[] {
  const currentById = new Map(current.map((message) => [message.id, message]));
  const merged = stored.map((message) => {
    const live = currentById.get(message.id);
    if (!live) return message;
    const textSize = (value: UIMessage) => value.parts.reduce((size, part) =>
      size + (part.type === "text" ? part.text.length : 0), 0);
    const preferred = textSize(message) > textSize(live) ? message : live;
    const other = preferred === live ? message : live;
    // Restore full file URLs from IndexedDB when the instant backup has placeholders.
    return { ...preferred, parts: preferred.parts.map((part) => {
      if (part.type !== "file" || (part.url && !part.url.startsWith("blob:"))) return part;
      const saved = other.parts.find((candidate) => candidate.type === "file" &&
        candidate.filename === part.filename && candidate.mediaType === part.mediaType &&
        candidate.url && !candidate.url.startsWith("blob:"));
      return saved ?? part;
    }) };
  });
  const seen = new Set(stored.map((message) => message.id));
  return [...merged, ...current.filter((message) => !seen.has(message.id))];
}