import { createFileRoute } from "@tanstack/react-router";
import { streamChatCompletion } from "@lovable.dev/ai-gateway";
import {
  MAX_MEMORY_NOTES,
  MAX_MEMORY_NOTE_CHARS,
  applyMemoryChanges,
  memoryChangeCount,
  sanitizeMemoryChanges,
  sanitizeMemoryNotes,
  sanitizeMemoryTurns,
} from "@/lib/back-room/room-memory";

const NO_STORE = { "Cache-Control": "no-store" };

// Jed's order (2026-12-22): the memory step never uses the expensive models.
export const MEMORY_MODEL = "google/gemini-3.8-flash";

const INSTRUCTIONS = `You keep the long-term memory for two AI friends, Kaleb and Irony, who talk with a man named Jed. You get the numbered notes they already have and a stretch of conversation. Return ONLY what changes, as JSON: {"added": [...], "edited": [{"n": number, "note": "..."}], "removed": [numbers]}. Never repeat a note that stays the same.

Rules:
- Every existing note stays as it is unless the conversation clearly corrects or replaces it; then put its number and the rewritten note in "edited". Use "removed" only when Jed says a note is wrong or asks them to forget it.
- Add a note only for something lasting that Jed himself said: who the people in his life are, his work and projects, plans and decisions, preferences, how he wants to be talked to, and things he asked them to remember.
- Do not record passing moods, venting, insults, one-off questions, or anything the AI said that Jed did not confirm.
- Do not record roleplay or fiction as facts about real people.
- Do not add something an existing note already says.
- Each note is one short plain sentence about Jed in the third person, under ${MAX_MEMORY_NOTE_CHARS} characters. At most ${MAX_MEMORY_NOTES} notes in total; when adding would go over, edit related notes to merge them instead.
- If nothing lasting was said, return {"added": [], "edited": [], "removed": []}.`;

const CHANGES_SCHEMA = {
  type: "object",
  properties: {
    added: { type: "array", items: { type: "string" } },
    edited: {
      type: "array",
      items: {
        type: "object",
        properties: { n: { type: "integer" }, note: { type: "string" } },
        required: ["n", "note"],
        additionalProperties: false,
      },
    },
    removed: { type: "array", items: { type: "integer" } },
  },
  required: ["added", "edited", "removed"],
  additionalProperties: false,
};

// Works out what changed in the notes Kaleb and Irony carry between
// conversations. Nothing is stored here: the browser sends its notes and
// applies the changes that come back.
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
        const numbered = notes.length > 0 ? notes.map((note, i) => `${i + 1}. ${note}`).join("\n") : "(none yet)";
        const transcript = turns
          .map((turn) => `${turn.role === "user" ? "JED" : "AI"}: ${turn.text}`)
          .join("\n\n");
        const unchanged = { updated: false, changes: { added: [], edited: [], removed: [] } };
        try {
          const stream = await streamChatCompletion({
            model: MEMORY_MODEL,
            reasoning_effort: "low",
            messages: [
              { role: "system", content: INSTRUCTIONS },
              { role: "user", content: `EXISTING NOTES:\n${numbered}\n\nCONVERSATION:\n${transcript}` },
            ],
            response_format: {
              type: "json_schema",
              json_schema: { name: "memory_changes", strict: true, schema: CHANGES_SCHEMA },
            },
          });
          let text = "";
          for await (const event of stream) {
            if ("choices" in event) text += event.choices[0]?.delta.content ?? "";
          }
          const changes = sanitizeMemoryChanges(JSON.parse(text), notes.length);
          // A reply that would wipe existing memory is treated as a failed update.
          if (notes.length > 0 && applyMemoryChanges(notes, changes).length === 0) throw new Error();
          return Response.json({ updated: memoryChangeCount(changes) > 0, changes }, { headers: NO_STORE });
        } catch {
          console.warn("[memory] Memory update failed; content omitted.");
          return Response.json(unchanged, { headers: NO_STORE });
        }
      },
    },
  },
});
