import { createFileRoute } from "@tanstack/react-router";
import { personaVoiceLock } from "@/lib/back-room/persona-voice.lock";

type TtsBody = { persona?: unknown; text?: unknown };
type VoicePersona = "kaleb" | "irony" | "vee";
type ElevenLabsFailure = { status: number; detail: string };

// PRIMARY: ElevenLabs — that's where the personalities actually come to life
// (Jed's call). If the EL key is missing/dead OR the call fails, we FALL BACK
// to Lovable AI (OpenAI gpt-4o-mini-tts) so voices never go silent while
// driving. Everything is locked server-side so the client can't drift voices.
const FALLBACK_VOICES: Record<
  VoicePersona,
  { voice: string; instructions: string }
> = {
  kaleb: {
    voice: "ash",
    instructions:
      "Steady, grounded older-brother voice. Warm baritone, protective, unhurried. No theatrics — like a man who's already thought it through.",
  },
  irony: {
    voice: "sage",
    instructions:
      "Sharp, dry, brutally honest woman. A little smoky, a little amused, cuts through fog. Never sweet, never soft — but never cruel.",
  },
  vee: {
    voice: "coral",
    instructions:
      "Warm digital big-sister voice for kids and teens. Bright, tender, unshakable. Clean street/home cadence — no therapy speak, no baby talk.",
  },
};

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
        `[tts] ElevenLabs ${upstream.status} for ${persona}, falling back to Lovable AI: ${detail.slice(0, 220)}`,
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

async function tryLovableAI(
  persona: VoicePersona,
  clean: string,
  primaryFailure: ElevenLabsFailure,
  signal: AbortSignal,
): Promise<Response> {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) {
    return new Response("No voice providers available (EL + Lovable AI both missing)", {
      status: 500,
      headers: fallbackHeaders(primaryFailure),
    });
  }
  const v = FALLBACK_VOICES[persona];
  const upstream = await fetch(
    "https://ai.gateway.lovable.dev/v1/audio/speech",
    {
      method: "POST",
      headers: {
        "Lovable-API-Key": key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini-tts",
        input: clean,
        voice: v.voice,
        instructions: v.instructions,
        response_format: "mp3",
      }),
      signal,
    },
  );
  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => "");
    return new Response(`Fallback TTS failed: ${upstream.status} ${detail}`, {
      status: upstream.status,
      headers: fallbackHeaders(primaryFailure),
    });
  }
  return new Response(upstream.body, {
    headers: {
      "X-Voice-Provider": "lovable-ai-fallback",
      "X-Voice-Locked": "false",
      ...fallbackHeaders(primaryFailure),
    },
  });
}

function fallbackHeaders(primaryFailure: ElevenLabsFailure): Record<string, string> {
  return {
    "Content-Type": "audio/mpeg",
    "Cache-Control": "no-store",
    "X-Primary-Voice-Provider": "elevenlabs",
    "X-Primary-Voice-Status": String(primaryFailure.status),
    "X-Primary-Voice-Error": sanitizeHeader(primaryFailure.detail),
  };
}

function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n]+/g, " ").slice(0, 240);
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
          if (persona !== "kaleb" && persona !== "irony" && persona !== "vee") {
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
          return tryLovableAI(persona, clean, el.failure, request.signal);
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
