import { createFileRoute } from "@tanstack/react-router";
import { personaVoiceLock } from "@/lib/back-room/persona-voice.lock";

type TtsBody = { persona?: unknown; text?: unknown };

// Server-locked TTS. Voice IDs and settings come ONLY from persona-voice.lock.ts
// so the client cannot override them (no accidental voice/style drift, no
// wallet-burning). Only Kaleb and Irony are wired today; Vee returns 400
// until Jed picks her voice.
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