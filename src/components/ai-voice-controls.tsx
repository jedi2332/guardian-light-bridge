import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  AI_VOICE_OPTIONS,
  isAiVoiceName,
  loadAiVoicePreferences,
  saveAiVoicePreferences,
  type AiVoicePersona,
} from "@/lib/back-room/ai-voice";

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
  const samples = useRef(new Map<string, string>());
  const player = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const made = samples.current;
    return () => {
      player.current?.pause();
      for (const url of made.values()) URL.revokeObjectURL(url);
    };
  }, []);

  const hear = async (persona: AiVoicePersona, text: string) => {
    onChange();
    player.current?.pause();
    setNote("");
    const voice = preferences[persona];
    const id = `${persona}:${voice}`;
    // Made during the tap so the phone lets it play once the clip arrives.
    const audio = new Audio();
    player.current = audio;
    setBusy(persona);
    try {
      let url = samples.current.get(id);
      if (!url) {
        const res = await fetch("/api/ai-voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ persona, text, voice }),
        });
        if (!res.ok || res.headers.get("X-Voice-Available") === "false") throw new Error("unavailable");
        const blob = await res.blob();
        url = URL.createObjectURL(new Blob([blob], { type: "audio/wav" }));
        samples.current.set(id, url);
      }
      audio.src = url;
      try {
        await audio.play();
      } catch {
        setNote("Sample is ready — tap Hear again to play it.");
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
