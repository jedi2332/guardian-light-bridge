import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_BROWSER_VOICE_PREFERENCES,
  browserVoiceAvailable,
  listBrowserVoices,
  loadBrowserVoicePreferences,
  saveBrowserVoicePreferences,
  speakWithBrowser,
  type BrowserVoicePersona,
  type BrowserVoicePreferences,
  type BrowserVoiceProfile,
  type DeviceVoiceOption,
} from "@/lib/back-room/browser-voice";

const PRESETS: Record<BrowserVoicePersona, Array<{ id: string; label: string; pitch: number; rate: number }>> = {
  irony: [
    { id: "sister", label: "Sophie-sister · bright adult", pitch: 1.08, rate: 1.02 },
    { id: "warm", label: "Warm & softer", pitch: 1, rate: 0.96 },
    { id: "playful", label: "Playful & quicker", pitch: 1.12, rate: 1.08 },
    { id: "natural", label: "Natural phone voice", pitch: 1, rate: 1 },
  ],
  kaleb: [
    { id: "grounded", label: "Kaleb · grounded", pitch: 0.85, rate: 1 },
    { id: "warm", label: "Warm & relaxed", pitch: 0.92, rate: 0.96 },
    { id: "natural", label: "Natural phone voice", pitch: 1, rate: 1 },
    { id: "energetic", label: "Energetic & quicker", pitch: 0.95, rate: 1.08 },
  ],
};

function presetFor(persona: BrowserVoicePersona, profile: BrowserVoiceProfile): string {
  return PRESETS[persona].find((preset) => preset.pitch === profile.pitch && preset.rate === profile.rate)?.id ?? "custom";
}

function voiceSort(a: DeviceVoiceOption, b: DeviceVoiceOption): number {
  const aAmerican = /^en[-_]US/i.test(a.lang) ? 0 : 1;
  const bAmerican = /^en[-_]US/i.test(b.lang) ? 0 : 1;
  return aAmerican - bAmerican || a.name.localeCompare(b.name);
}

export function FreeVoiceControls({
  onChange,
  onUseBranded,
  onUseLovable,
}: {
  onChange: () => void;
  onUseBranded: () => void;
  onUseLovable: () => void;
}) {
  const [preferences, setPreferences] = useState(loadBrowserVoicePreferences);
  const [voices, setVoices] = useState<DeviceVoiceOption[]>([]);
  const [voicesChecked, setVoicesChecked] = useState(false);
  const [previewing, setPreviewing] = useState<BrowserVoicePersona | null>(null);
  const [previewError, setPreviewError] = useState("");
  const previewAbortRef = useRef<AbortController | null>(null);
  const sortedVoices = useMemo(() => [...voices].sort(voiceSort), [voices]);

  useEffect(() => {
    let active = true;
    void listBrowserVoices().catch(() => []).then((available) => {
      if (!active) return;
      setVoices(available);
      setVoicesChecked(true);
    });
    return () => {
      active = false;
      previewAbortRef.current?.abort();
    };
  }, []);

  const stopPreview = () => {
    previewAbortRef.current?.abort();
    previewAbortRef.current = null;
    setPreviewing(null);
  };

  const updateProfile = (persona: BrowserVoicePersona, update: Partial<BrowserVoiceProfile>) => {
    stopPreview();
    onChange();
    const next: BrowserVoicePreferences = {
      ...preferences,
      [persona]: { ...preferences[persona], ...update },
    };
    saveBrowserVoicePreferences(next);
    setPreferences(next);
    setPreviewError("");
  };

  const preview = async (persona: BrowserVoicePersona) => {
    if (previewing === persona) {
      stopPreview();
      return;
    }
    stopPreview();
    onChange();
    const controller = new AbortController();
    previewAbortRef.current = controller;
    setPreviewError("");
    setPreviewing(persona);
    try {
      const sample = persona === "irony"
        ? "Hey Jed, Sophie-sister checking in. Bright, quick, and completely free on your phone."
        : "Hey Jed, Kaleb here. Warm, grounded, and completely free on your phone.";
      await speakWithBrowser(persona, sample, controller.signal, preferences);
    } catch (error) {
      if (!controller.signal.aborted) {
        setPreviewError(error instanceof Error && error.name !== "AbortError" ? "This screen stayed silent, so the free voice can't play here. Pick Lovable AI voice to hear them on this screen; nothing was charged." : "");
      }
    } finally {
      if (previewAbortRef.current === controller) {
        previewAbortRef.current = null;
        setPreviewing(null);
      }
    }
  };

  const renderTuner = (persona: BrowserVoicePersona) => {
    const profile = preferences[persona];
    const name = persona === "irony" ? "Irony / Sophie" : "Kaleb";
    const selectedPreset = presetFor(persona, profile);
    return (
      <section className="flex flex-col gap-2 rounded-md border border-border bg-card p-3" aria-label={`${name} free voice settings`}>
        <div className="flex items-center justify-between gap-2">
          <span className={persona === "irony" ? "font-semibold text-persona-irony" : "font-semibold text-persona-kaleb"}>{name}</span>
          <Button
            type="button"
            variant="outline"
            className="min-h-12 px-3 text-xs text-foreground"
            onClick={() => void preview(persona)}
            aria-label={previewing === persona ? `Stop ${name} free voice preview` : `Test ${name} free voice`}
          >
            {previewing === persona ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            {previewing === persona ? "Stop" : "Test free"}
          </Button>
        </div>
        <label className="flex flex-col gap-1">
          <span>Phone voice</span>
          <select
            aria-label={`${name} phone voice`}
            value={profile.voiceURI}
            onChange={(event) => updateProfile(persona, { voiceURI: event.target.value })}
            className="min-h-12 rounded border border-border bg-background px-2 text-foreground"
          >
            <option value="">Best automatic match</option>
            {sortedVoices.map((voice) => (
              <option key={`${voice.voiceURI}:${voice.lang}`} value={voice.voiceURI}>
                {voice.name} — {voice.lang}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span>Voice style</span>
          <select
            aria-label={`${name} free voice style`}
            value={selectedPreset}
            onChange={(event) => {
              const preset = PRESETS[persona].find((candidate) => candidate.id === event.target.value);
              if (preset) updateProfile(persona, { pitch: preset.pitch, rate: preset.rate });
            }}
            className="min-h-12 rounded border border-border bg-background px-2 text-foreground"
          >
            {selectedPreset === "custom" && <option value="custom">Custom tuning</option>}
            {PRESETS[persona].map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span>Pitch · {profile.pitch.toFixed(2)}</span>
          <input
            aria-label={`${name} free voice pitch`}
            type="range"
            min="0.75"
            max="1.35"
            step="0.01"
            value={profile.pitch}
            onChange={(event) => updateProfile(persona, { pitch: Number(event.target.value) })}
            className="min-h-12 w-full accent-primary"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span>Speed · {profile.rate.toFixed(2)}×</span>
          <input
            aria-label={`${name} free voice speed`}
            type="range"
            min="0.75"
            max="1.25"
            step="0.01"
            value={profile.rate}
            onChange={(event) => updateProfile(persona, { rate: Number(event.target.value) })}
            className="min-h-12 w-full accent-primary"
          />
        </label>
        <Button
          type="button"
          variant="ghost"
          className="min-h-12 self-start px-2 text-xs text-foreground"
          onClick={() => updateProfile(persona, {
            pitch: DEFAULT_BROWSER_VOICE_PREFERENCES[persona].pitch,
            rate: DEFAULT_BROWSER_VOICE_PREFERENCES[persona].rate,
          })}
        >
          <RotateCcw className="h-4 w-4" />
          Reset {persona === "irony" ? "sister" : "Kaleb"} tuning
        </Button>
      </section>
    );
  };

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      <div>
        <p className="font-semibold text-foreground">Free voice studio · no credits</p>
        <p className="mt-1 leading-relaxed text-foreground">
          Sophie-sister is now Irony’s starting sound. Your phone supplies the voice, so it cannot be identical to Jessica; choose a voice and tune it here.
        </p>
      </div>
      <p role="status" className="rounded-md border border-border bg-card p-3 font-semibold text-foreground">
        {!browserVoiceAvailable() || (voicesChecked && !voices.length)
          ? "This screen has no built-in voice, so the free voice can't play here and no credits are used. Use the Lovable AI voice below to hear them on this screen."
          : voices.length
            ? `${voices.length} free phone voices found.`
            : "Looking for your phone's voices…"}
      </p>
      {voicesChecked && !voices.length && (
        <Button type="button" variant="outline" className="min-h-12 w-full text-foreground" onClick={onUseLovable}>
          Use Lovable AI voice here (uses Lovable credits)
        </Button>
      )}
      {renderTuner("irony")}
      {renderTuner("kaleb")}
      {previewError && <p role="alert" className="text-foreground">{previewError}</p>}
      <div className="rounded-md border border-primary/60 bg-primary/10 p-3">
        <p className="font-semibold text-foreground">Real voices when credits return</p>
        <p className="my-2 leading-relaxed text-foreground">
          Auto-return is on for December 24, 2026. The room will then use real Sophie/Jessica, your selected Caleb voice, and half-price v4 Turbo. Use the button to switch sooner.
        </p>
        <Button type="button" className="min-h-12 w-full" onClick={onUseBranded}>
          Use real ElevenLabs voices now
        </Button>
      </div>
    </div>
  );
}
