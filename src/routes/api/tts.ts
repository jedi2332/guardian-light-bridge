import { createFileRoute } from "@tanstack/react-router";
import { personaVoiceLock } from "@/lib/back-room/persona-voice.lock";

type TtsBody = { persona?: unknown; text?: unknown };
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
): Promise<{ response: Response } | { failure: ElevenLabsFailure }> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return { failure: { status: 0, detail: "ElevenLabs connection missing" } };
  }
  const lock = personaVoiceLock(persona);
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
      const detail = await upstream.text().catch(() => "");
      console.warn(
        `[tts] ElevenLabs ${upstream.status} for ${persona}, voice unavailable`,
      );
      return {
        failure: {
          status: upstream.status,
          detail: detail.slice(0, 500) || `ElevenLabs failed with ${upstream.status}`,
        },
      };
    }
    return { response: new Response(upstream.body, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
        "X-Voice-Provider": "elevenlabs",
        "X-Voice-Locked": "true",
      },
    }) };
  } catch (err) {
    console.warn(`[tts] ElevenLabs threw for ${persona}:`, err);
    return {
      failure: {
        status: 0,
        detail: err instanceof Error ? err.message.slice(0, 500) : "ElevenLabs request failed",
      },
    };
  }
}

export const Route = createFileRoute("/api/tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const { persona, text } = (await request.json()) as TtsBody;
          if (typeof text !== "string" || !text.trim()) {
            return new Response("Missing text", { status: 400 });
          }
          if (persona !== "kaleb" && persona !== "irony") {
            return new Response(
              `Voice not wired for persona="${String(persona)}"`,
              { status: 400 },
            );
          }
          const clean = cleanForTTS(text);
          if (!clean) {
            return new Response("No speakable text", { status: 400 });
          }
          const el = await tryElevenLabs(persona, clean, request.signal);
          if ("response" in el) return el.response;
          return new Response("Branded voice unavailable. Your text is unchanged; no substitute voice was generated.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Voice-Provider": "elevenlabs", "X-Voice-Available": "false" },
          });
        } catch (err) {
          if (request.signal.aborted) {
            return new Response(null, { status: 499 });
          }
          throw err;
        }
      },
    },
  },
});
