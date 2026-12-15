import { createFileRoute } from "@tanstack/react-router";
import { generateSpeech } from "@lovable.dev/ai-gateway";
import { AI_VOICE_NAMES, AI_VOICE_PROVIDER, cleanSpeechText, isAiVoicePersona } from "@/lib/back-room/ai-voice";

const NO_STORE = { "Cache-Control": "no-store" };

function unavailable() {
  // An expected playback state, not a crash; the room keeps the text as written.
  return Response.json(
    { available: false, message: "Lovable AI voice unavailable. Your text is unchanged." },
    { headers: { ...NO_STORE, "X-Voice-Provider": AI_VOICE_PROVIDER, "X-Voice-Available": "false" } },
  );
}

// Lovable AI speech for the engine Jed picks in the Voice menu. Never called as
// a fallback for the free or branded voices.
export const Route = createFileRoute("/api/ai-voice")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: { persona?: unknown; text?: unknown };
        try {
          body = (await request.json()) as { persona?: unknown; text?: unknown };
        } catch {
          return new Response("Speech request could not be processed", { status: 400, headers: NO_STORE });
        }
        if (typeof body.text !== "string" || !body.text.trim()) {
          return new Response("Missing text", { status: 400, headers: NO_STORE });
        }
        if (!isAiVoicePersona(body.persona)) {
          return new Response("Voice not wired for this persona", { status: 400, headers: NO_STORE });
        }
        const clean = cleanSpeechText(body.text);
        if (!clean) return new Response("No speakable text", { status: 400, headers: NO_STORE });
        try {
          // The request runs to completion so a clip is made, and billed, once.
          const audio = await generateSpeech({
            model: "google/gemini-3.8-flash-tts",
            contents: [{ role: "user", parts: [{ text: clean }] }],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                languageCode: "en-US",
                voiceConfig: { prebuiltVoiceConfig: { voiceName: AI_VOICE_NAMES[body.persona] } },
              },
            },
          });
          const blob = await audio.blob();
          if (!blob.size) return unavailable();
          return new Response(blob, {
            headers: { ...NO_STORE, "Content-Type": "audio/wav", "X-Voice-Provider": AI_VOICE_PROVIDER },
          });
        } catch {
          console.warn("[ai-voice] Lovable AI voice request failed; content omitted.");
          return unavailable();
        }
      },
    },
  },
});
