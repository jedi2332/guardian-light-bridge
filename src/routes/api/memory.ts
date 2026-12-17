import { createFileRoute } from "@tanstack/react-router";
import { streamResponse } from "@lovable.dev/ai-gateway";
import {
  MAX_MEMORY_NOTES,
  MAX_MEMORY_NOTE_CHARS,
  sanitizeMemoryNotes,
  sanitizeMemoryTurns,
} from "@/lib/back-room/room-memory";

const NO_STORE = { "Cache-Control": "no-store" };

const INSTRUCTIONS = `You keep the long-term memory for two AI friends, Kaleb and Irony, who talk with a man named Jed. You get the notes they already have and a stretch of conversation. Return the full updated list of notes.

Rules:
- Keep every existing note unless the conversation clearly corrects or replaces it; then rewrite that note.
- Add a note only for something lasting that Jed himself said: who the people in his life are, his work and projects, plans and decisions, preferences, how he wants to be talked to, and things he asked them to remember.
- Do not record passing moods, venting, insults, one-off questions, or anything the AI said that Jed did not confirm.
- Do not record roleplay or fiction as facts about real people.
- Each note is one short plain sentence about Jed in the third person, under ${MAX_MEMORY_NOTE_CHARS} characters. No duplicates. At most ${MAX_MEMORY_NOTES} notes; when over, merge related notes and drop the least useful.
- If nothing lasting was said, return the existing notes unchanged.`;

// Updates the notes Kaleb and Irony carry between conversations. Nothing is
// stored here: the browser sends its notes and keeps what comes back.
export const Route = createFileRoute("/api/memory")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: { notes?: unknown; turns?: unknown };
        try {
          body = (await request.json()) as { notes?: unknown; turns?: unknown };
          if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
        } catch {
          return new Response("Invalid request", { status: 400, headers: NO_STORE });
        }
        const notes = sanitizeMemoryNotes(body.notes);
        const turns = sanitizeMemoryTurns(body.turns);
        if (!turns.some((turn) => turn.role === "user")) {
          return new Response("Nothing to remember", { status: 400, headers: NO_STORE });
        }
        const transcript = turns
          .map((turn) => `${turn.role === "user" ? "JED" : "AI"}: ${turn.text}`)
          .join("\n\n");
        try {
          const stream = await streamResponse({
            model: "openai/gpt-6-astra",
            instructions: INSTRUCTIONS,
            input: [
              {
                role: "user",
                content: `EXISTING NOTES (JSON):\n${JSON.stringify(notes)}\n\nCONVERSATION:\n${transcript}`,
              },
            ],
            text: {
              format: {
                type: "json_schema",
                name: "memory_notes",
                strict: true,
                schema: {
                  type: "object",
                  properties: { notes: { type: "array", items: { type: "string" } } },
                  required: ["notes"],
                  additionalProperties: false,
                },
              },
            },
          });
          let text = "";
          for await (const event of stream) {
            if (event.type === "response.output_text.delta") text += event.delta;
          }
          const parsed = JSON.parse(text) as { notes?: unknown };
          const next = sanitizeMemoryNotes(parsed.notes);
          // A reply that would wipe existing memory is treated as a failed update.
          if (notes.length > 0 && next.length === 0) throw new Error();
          return Response.json({ updated: true, notes: next }, { headers: NO_STORE });
        } catch {
          console.warn("[memory] Memory update failed; content omitted.");
          return Response.json({ updated: false, notes }, { headers: NO_STORE });
        }
      },
    },
  },
});
