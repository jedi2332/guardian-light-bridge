import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_MEMORY_NOTE_CHARS } from "@/lib/back-room/room-memory";

/** Lets Jed see, add to, and remove what Kaleb and Irony remember about him. */
export function MemoryPanel({
  notes,
  onChange,
  onClose,
}: {
  notes: string[];
  onChange: (notes: string[]) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const note = draft.trim();
    if (!note) return;
    onChange([...notes, note]);
    setDraft("");
  };
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="What they remember"
        className="flex max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border/70 bg-card text-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border/60 px-4 py-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-foreground">What Kaleb and Irony remember</div>
            <div className="text-xs text-foreground">
              They carry these into every conversation, even after you clear the chat. Saved on this
              phone only.
            </div>
          </div>
          <Button
            variant="ghost"
            onClick={onClose}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-md text-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close memory"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {notes.length === 0 && (
            <li className="px-2 py-3 text-sm text-foreground">
              Nothing yet. They pick things up as you talk, or you can add something below.
            </li>
          )}
          {notes.map((note, index) => (
            <li
              key={`${index}-${note}`}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md px-2 py-1 hover:bg-muted"
            >
              <span className="min-w-0 break-words text-sm text-foreground">{note}</span>
              <Button
                variant="ghost"
                onClick={() => onChange(notes.filter((_, i) => i !== index))}
                className="grid h-12 w-12 shrink-0 place-items-center rounded-md text-foreground hover:bg-background hover:text-foreground"
                aria-label={`Forget: ${note}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
        <form
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-t border-border/60 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={MAX_MEMORY_NOTE_CHARS}
            aria-label="Something to remember"
            placeholder="Add something they should remember"
            className="min-h-12 min-w-0 rounded-md border border-border bg-background px-3 text-sm text-foreground placeholder:text-foreground/70"
          />
          <Button type="submit" variant="outline" className="min-h-12 text-foreground" aria-label="Remember this">
            <Plus className="h-4 w-4" />
            Remember
          </Button>
        </form>
        {notes.length > 0 && (
          <div className="border-t border-border/60 p-3">
            <Button
              variant="ghost"
              onClick={() => {
                if (window.confirm("Make Kaleb and Irony forget everything? This can't be undone.")) onChange([]);
              }}
              className="min-h-12 w-full justify-start gap-2 text-sm text-foreground hover:bg-muted hover:text-foreground"
            >
              <Trash2 className="h-4 w-4" />
              Forget everything
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
