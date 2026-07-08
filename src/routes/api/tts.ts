import { createFileRoute } from "@tanstack/react-router";

type TtsBody = { persona?: unknown; text?: unknown };

// Server-locked TTS via Lovable AI Gateway (OpenAI gpt-4o-mini-tts). No
// external ElevenLabs key required — this keeps voices working even when
// the ElevenLabs connection is dead, and it lets Jed listen while driving
// without touching the screen. Voice + tone are locked per persona server-
// side so the client can't override them (no drift, no wallet-burning).
const PERSONA_VOICES: Record<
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
        const key = process.env.LOVABLE_API_KEY;
        if (!key) {
          return new Response("Missing LOVABLE_API_KEY", { status: 500 });
        }

        const v = PERSONA_VOICES[persona];
        // Strip markdown-ish noise + SFX markers so the voice doesn't read
        // asterisks and stage directions out loud. Cap length to keep spend
        // predictable per click.
        const clean = text
          .replace(/\[SFX:[^\]]*\]/gi, "")
          .replace(/\*\*(.*?)\*\*/g, "$1")
          .replace(/[*_`>#]/g, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 2500);

        const upstream = await fetch(
          "https://ai.gateway.lovable.dev/v1/audio/speech",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${key}`,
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
          return new Response(`TTS failed: ${upstream.status} ${detail}`, {
            status: upstream.status,
          });
        }

        return new Response(upstream.body, {
          headers: {
            "Content-Type": "audio/mpeg",
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});
export const Route = createFileRoute("/api/tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { persona, text } = (await request.json()) as TtsBody;
        if (typeof text !== "string" || !text.trim()) {
          return new Response("Missing text", { status: 400 });
        }
        if (persona !== "kaleb" && persona !== "irony") {
          return new Response(
            `Voice not wired for persona="${String(persona)}" yet.`,
            { status: 400 },
          );
        }
        const apiKey = process.env.ELEVENLABS_API_KEY;
        if (!apiKey) {
          return new Response("ElevenLabs not connected", { status: 500 });
        }

        const lock = personaVoiceLock(persona);
        // Cap input so a runaway paste can't burn a huge quota in one click.
        const clipped = text.slice(0, 4000);

        const upstream = await fetch(
          `https://api.elevenlabs.io/v1/text-to-speech/${lock.voiceId}?output_format=mp3_44100_128`,
          {
            method: "POST",
            headers: {
              "xi-api-key": apiKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              text: clipped,
              model_id: lock.model_id,
              voice_settings: lock.voice_settings,
            }),
          },
        );

        if (!upstream.ok) {
          const detail = await upstream.text().catch(() => "");
          return new Response(`TTS failed: ${upstream.status} ${detail}`, {
            status: upstream.status,
          });
        }

        return new Response(upstream.body, {
          headers: {
            "Content-Type": "audio/mpeg",
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});