import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  AI_VOICE_OPTIONS,
  isAiVoiceName,
  loadAiVoicePreferences,
  saveAiVoicePreferences,
  type AiVoicePersona,
} from "@/lib/back-room/ai-voice";
import { playRoomAudio, primeRoomAudio } from "@/lib/back-room/room-audio";

const SPEAKERS: Array<{ persona: AiVoicePersona; name: string; sample: string }> = [
  { persona: "irony", name: "Irony", sample: "Hey Jed, it's Irony. This is how I sound with this voice." },
  { persona: "kaleb", name: "Kaleb", sample: "Hey Jed, it's Kaleb. This is how I sound with this voice." },
];

// Pick the Lovable AI voice for each speaker and hear a short sample of it.
export function AiVoiceControls({ onChange }: { onChange: () => void }) {
  const [preferences, setPreferences] = useState(loadAiVoicePreferences);
  const [busy, setBusy] = useState<AiVoicePersona | null>(null);
  const [note, setNote] = useState("");
  // Samples stay in memory for this visit so the same one is never paid for twice.
  const samples = useRef(new Map<string, Blob>());
  const playing = useRef<AbortController | null>(null);

  useEffect(() => () => playing.current?.abort(), []);

  const hear = async (persona: AiVoicePersona, text: string) => {
    onChange();
    playing.current?.abort();
    // Unlocks the room's own player during the tap, so the phone lets the
    // sample play once it arrives.
    primeRoomAudio();
    const controller = new AbortController();
    playing.current = controller;
    setNote("");
    const voice = preferences[persona];
    const id = `${persona}:${voice}`;
    setBusy(persona);
    try {
      let clip = samples.current.get(id);
      if (!clip) {
        const res = await fetch("/api/ai-voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ persona, text, voice }),
        });
        if (!res.ok || res.headers.get("X-Voice-Available") === "false") throw new Error("unavailable");
        clip = new Blob([await res.blob()], { type: "audio/wav" });
        samples.current.set(id, clip);
      }
      setBusy(null);
      try {
        await playRoomAudio(clip, controller.signal);
      } catch (error) {
        if (!controller.signal.aborted) {
          setNote(
            error instanceof DOMException && error.name === "NotAllowedError"
              ? "Sample is ready — tap Hear again to play it."
              : "This phone could not play the sample.",
          );
        }
      }
    } catch {
      setNote("That voice could not be made just now. Nothing else changed.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {SPEAKERS.map(({ persona, name, sample }) => (
        <div key={persona} className="flex items-end gap-2">
          <label className="flex min-w-0 flex-1 flex-col gap-1">
            <span>{name}'s Lovable voice</span>
            <select
              aria-label={`${name} Lovable voice`}
              value={preferences[persona]}
              onChange={(event) => {
                const picked = event.target.value;
                if (!isAiVoiceName(persona, picked)) return;
                const next = { ...preferences, [persona]: picked };
                setPreferences(next);
                saveAiVoicePreferences(next);
                onChange();
              }}
              className="min-h-12 rounded border border-border bg-background px-2 text-foreground"
            >
              {AI_VOICE_OPTIONS[persona].map((option) => (
                <option key={option.name} value={option.name}>{option.label}</option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            variant="outline"
            className="min-h-12 shrink-0 text-foreground"
            disabled={busy !== null}
            onClick={() => void hear(persona, sample)}
          >
            {busy === persona ? "Making…" : `Hear ${name}`}
          </Button>
        </div>
      ))}
      <p className="leading-relaxed text-foreground">
        Each new sample uses a little Lovable credit. Your pick is used the next time they speak.
      </p>
      {note && <p role="status" className="text-foreground">{note}</p>}
    </div>
  );
}
