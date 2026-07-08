import { createFileRoute } from "@tanstack/react-router";
import { personaVoiceLock } from "@/lib/back-room/persona-voice.lock";

type TtsBody = { persona?: unknown; text?: unknown };

// PRIMARY: ElevenLabs — that's where the personalities actually come to life
// (Jed's call). If the EL key is missing/dead OR the call fails, we FALL BACK
// to Lovable AI (OpenAI gpt-4o-mini-tts) so voices never go silent while
// driving. Everything is locked server-side so the client can't drift voices.
const FALLBACK_VOICES: Record<
  "kaleb" | "irony" | "vee",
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
  persona: "kaleb" | "irony" | "vee",
  clean: string,
): Promise<Response | null> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return null;
  const lock = personaVoiceLock(persona);
  try {
    const upstream = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${lock.voiceId}?output_format=mp3_44100_128`,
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
      },
    );
    if (!upstream.ok) {
      console.warn(
        `[tts] ElevenLabs ${upstream.status} for ${persona}, falling back to Lovable AI`,
      );
      return null;
    }
    return new Response(upstream.body, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
        "X-Voice-Provider": "elevenlabs",
      },
    });
  } catch (err) {
    console.warn(`[tts] ElevenLabs threw for ${persona}:`, err);
    return null;
  }
}

async function tryLovableAI(
  persona: "kaleb" | "irony" | "vee",
  clean: string,
): Promise<Response> {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) {
    return new Response("No voice providers available (EL + Lovable AI both missing)", {
      status: 500,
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
    },
  );
  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => "");
    return new Response(`Fallback TTS failed: ${upstream.status} ${detail}`, {
      status: upstream.status,
    });
  }
  return new Response(upstream.body, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "no-store",
      "X-Voice-Provider": "lovable-ai-fallback",
    },
  });
}

export const Route = createFileRoute("/api/tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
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
        const el = await tryElevenLabs(persona, clean);
        if (el) return el;
        return tryLovableAI(persona, clean);
      },
    },
  },
});
