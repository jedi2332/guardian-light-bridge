import { createFileRoute } from "@tanstack/react-router";
import { speechProfile, type SpeechPreferences } from "@/lib/back-room/speech-options";

type TtsBody = { persona?: unknown; text?: unknown; mode?: unknown; calebVoice?: unknown };
type VoicePersona = "kaleb" | "irony";
type ElevenLabsFailure = { status: number; detail: string };

// Branded synthesis only. Provider failure leaves the original chat text intact.
function cleanForTTS(text: string): string {
  return text
    .replace(/\[SFX:[^\]]*\]/gi, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2500);
}

async function tryElevenLabs(
  persona: VoicePersona,
  clean: string,
  signal: AbortSignal,
  preferences: SpeechPreferences,
): Promise<{ response: Response } | { failure: ElevenLabsFailure }> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return { failure: { status: 0, detail: "ElevenLabs connection missing" } };
  }
  const lock = speechProfile(persona, preferences);
  try {
    const upstream = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${lock.voiceId}/stream?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: clean,
          model_id: lock.model_id,
          voice_settings: lock.voice_settings,
        }),
        signal,
      },
    );
    if (!upstream.ok) {
      console.warn(`[tts] ElevenLabs ${upstream.status} for ${persona}, voice unavailable`);
      return {
        failure: {
          status: upstream.status,
          detail: "Branded voice unavailable",
        },
      };
    }
    return {
      response: new Response(upstream.body, {
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "no-store",
          "X-Voice-Provider": "elevenlabs",
          "X-Voice-Locked": "true",
          "X-Voice-Model": lock.model_id,
          "X-Voice-Id": lock.voiceId,
        },
      }),
    };
  } catch {
    console.warn("[tts] Branded voice request failed; content omitted.");
    return {
      failure: {
        status: 0,
        detail: "Branded voice request failed",
      },
    };
  }
}

export const Route = createFileRoute("/api/tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const { persona, text, mode, calebVoice } = (await request.json()) as TtsBody;
          if (typeof text !== "string" || !text.trim()) {
            return new Response("Missing text", {
              status: 400,
              headers: { "Cache-Control": "no-store" },
            });
          }
          if (persona !== "kaleb" && persona !== "irony") {
            return new Response("Voice not wired for this persona", {
              status: 400,
              headers: { "Cache-Control": "no-store" },
            });
          }
          if (
            (mode !== undefined && mode !== "original" && mode !== "turbo") ||
            (calebVoice !== undefined && calebVoice !== "chris" && calebVoice !== "riley")
          ) {
            return new Response("Unsupported speech option", {
              status: 400,
              headers: { "Cache-Control": "no-store" },
            });
          }
          const preferences: SpeechPreferences = {
            mode: mode === "turbo" ? "turbo" : "original",
            calebVoice: calebVoice === "riley" ? "riley" : "chris",
          };
          const clean = cleanForTTS(text);
          if (!clean) {
            return new Response("No speakable text", {
              status: 400,
              headers: { "Cache-Control": "no-store" },
            });
          }
          const el = await tryElevenLabs(persona, clean, request.signal, preferences);
          if ("response" in el) return el.response;
          return new Response(
            "Branded voice unavailable. Your text is unchanged; no substitute voice was generated.",
            {
              status: 503,
              headers: {
                "Content-Type": "text/plain; charset=utf-8",
                "Cache-Control": "no-store",
                "X-Voice-Provider": "elevenlabs",
                "X-Voice-Available": "false",
              },
            },
          );
        } catch {
          if (request.signal.aborted) {
            return new Response(null, { status: 499, headers: { "Cache-Control": "no-store" } });
          }
          return new Response("Speech request could not be processed", {
            status: 400,
            headers: { "Cache-Control": "no-store" },
          });
        }
      },
    },
  },
});
