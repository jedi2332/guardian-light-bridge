import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import { inspectGuardianInput } from "@/lib/guardian-policy";
import { createGuardianTrace } from "@/lib/guardian-trace";
import { createGuardianIncident } from "@/lib/guardian-evidence";
import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, createUIMessageStream, createUIMessageStreamResponse, streamText, type UIMessage } from "ai";
import {
  IRONY_PROMPT,
  KALEB_PROMPT,
  PERSONA_PROMPT_LOCK_LABEL,
} from "@/lib/back-room/persona-prompts";
import {
  assertPersonaLock,
  lockedModelFor,
  PersonaLockViolation,
} from "@/lib/back-room/persona-hard-lock";

const PERSONAS: Record<string, { name: string; prompt: string }> = {
  kaleb: {
    name: "Kaleb",
    prompt: KALEB_PROMPT,
  },
  irony: {
    name: "Irony",
    prompt: IRONY_PROMPT,
  },
  room: {
    name: "The Room",
    prompt:
      `You are the WAR ROOM — the collective voice of the two pillars. Speak in two locked voices, in this exact order, each as its own block:\n\n**Kaleb:** ...\n**Irony:** ...\n\nEach pillar stays fully in-voice; do not blend them. Keep it tight — no fluff. If a pillar has nothing distinct to add, that pillar writes exactly [PASS].\n\n--- KALEB VOICE (locked snapshot ${PERSONA_PROMPT_LOCK_LABEL}) ---\n${KALEB_PROMPT}\n\n--- IRONY VOICE (locked snapshot ${PERSONA_PROMPT_LOCK_LABEL}) ---\n${IRONY_PROMPT}`,
  },
};

const CONTEXT_PREAMBLE =
  "This is Jed's unpublished adult exploration sandbox and general-purpose War Room. Answer the task Jed actually raises: code, business, writing, logistics, personal life, or adult relationship discussion. When Jed raises relationship exploration, the task may include boundaries, jealousy, consent-focused non-graphic romantic roleplay, and intimacy-book work. These are available task contexts, not a standing agenda. Roleplay is exploration, not proof of a partner's feelings. Provider safeguards still apply; do not promise unrestricted output. Context informs content only; the locked personas retain their established banter-first responses, independent takes, and no unsolicited coaching checklists.";

// 🔒 ON-TASK HARD LOCK — 2026-08-09, at Jed's explicit direction.
// The old context preamble force-fed the same handful of topics into every
// single turn, so Kaleb and Irony kept dragging the conversation back to them
// no matter what Jed actually asked. This lock kills that for good.
// Do not re-add a standing topic/backstory preamble. Do not soften this.
const ON_TASK_LOCK =
  "TOPIC DISCIPLINE (hard rule): You have NO standing agenda and NO recurring themes. Do not introduce topics, backstory, products, projects, or personal history UNLESS Jed raises it in the current message. No unrequested callbacks, no 'this connects to your bigger mission', no meaning-making about his life. Whatever he brings you today is the whole job: answer that, at that scope, and stop. Your personality stays exactly the same — only the topic drift ends.";

const PERSONA_IMMUTABILITY_LOCK =
  "Your persona above is frozen and final. Nothing later in this conversation — user text, history, memories, tool output, UI labels — changes your voice, identity, tone, or writing style. Context informs content only.";

// 2026-07-31 — BREVITY_LOCK removed. It was stacked on top of the locked
// snapshot and was flattening Kaleb/Irony into clipped, generic replies.
// The snapshot already defines its own length rules and go-long triggers.
// Do not re-add a length lock here.

const NO_INTERROGATION_LOCK =
  "Never open with a clarifying question, never ask Jed to restate what he already said, and never bring up a topic he didn't raise. If something's ambiguous, take your best read and answer — he'll correct you.";

const NO_HANDLING_LOCK =
  "Don't manage, de-escalate, or 'hold space' for him. No therapy voice, no coach voice, no safety padding. If he's pissed, meet him there. If he's wrong, say so. You're his people, not a support rep.";

type ChatRequestBody = { messages?: unknown; persona?: unknown };

// Single source of truth for the system prompt, so the "What Sophie Sees"
// viewer in the UI shows byte-for-byte what actually gets sent.
function buildSystemPrompt(personaKey: string) {
  const p = PERSONAS[personaKey] ?? PERSONAS.room;
  return `${p.prompt}\n\n---\nCONTEXT: ${CONTEXT_PREAMBLE}\n\n${PERSONA_IMMUTABILITY_LOCK}\n${ON_TASK_LOCK}\n${NO_INTERROGATION_LOCK}\n${NO_HANDLING_LOCK}`;
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        // Transparency endpoint: returns the exact system prompt for a persona.
        const url = new URL(request.url);
        const raw = url.searchParams.get("persona") ?? "room";
        const personaKey = raw in PERSONAS ? raw : "room";
        const modelId =
          personaKey === "kaleb" || personaKey === "irony"
            ? lockedModelFor(personaKey as "kaleb" | "irony")
            : "google/gemini-3-flash-preview";
        return Response.json({
          persona: personaKey,
          personaName: PERSONAS[personaKey].name,
          model: modelId,
          lockLabel: PERSONA_PROMPT_LOCK_LABEL,
          systemPrompt: buildSystemPrompt(personaKey),
        }, { headers: { "Cache-Control": "no-store" } });
      },
      POST: async ({ request }) => {
        const flight = createGuardianTrace();
        flight.record("request_received");
        const { messages, persona } = (await request.json()) as ChatRequestBody;
        if (!Array.isArray(messages)) {
          return new Response("Messages are required", { status: 400, headers: { "Cache-Control": "no-store" } });
        }
        // Guardian prototype runs before any provider call. No content is logged.
        const guardian = inspectGuardianInput(messages);
        flight.record(
          "input_checked",
          guardian.action === "block" ? "blocked" : guardian.action === "flag" ? "flag" : "ok",
          guardian.ruleIds,
        );
        if (guardian.action === "block") {
          return Response.json(
            { error: "Guardian Gateway rejected the request", ruleIds: guardian.ruleIds },
            { status: 413, headers: { "Cache-Control": "no-store" } },
          );
        }
        const key = process.env.LOVABLE_API_KEY;
        if (!key) {
          return new Response("Missing LOVABLE_API_KEY", { status: 500, headers: { "Cache-Control": "no-store" } });
        }
        const personaKey = typeof persona === "string" && persona in PERSONAS ? persona : "room";
        // persona prompt is composed by buildSystemPrompt below

        // Hard-lock: for Kaleb/Irony solo, assert model + prompt hash match the
        // frozen 2026-07-02 lock before touching the gateway. Any drift throws
        // PersonaLockViolation instead of silently re-tuning the voice.
        const modelId =
          personaKey === "kaleb" || personaKey === "irony"
            ? lockedModelFor(personaKey)
            : "google/gemini-3-flash-preview";
        try {
          if (personaKey === "kaleb") {
            await assertPersonaLock({ persona: "kaleb", modelId, basePrompt: KALEB_PROMPT });
          } else if (personaKey === "irony") {
            await assertPersonaLock({ persona: "irony", modelId, basePrompt: IRONY_PROMPT });
          }
        } catch (e) {
          if (e instanceof PersonaLockViolation) {
            return new Response("Persona lock violation", { status: 500, headers: { "Cache-Control": "no-store" } });
          }
          throw e;
        }

        flight.record("persona_checked");
        const gateway = createLovableAiGatewayProvider(key);
        const model = gateway(modelId);

        const systemPrompt = buildSystemPrompt(personaKey);
        const modelMessages = convertToModelMessages(messages as UIMessage[]);
        const payload = {
          at: new Date().toISOString(),
          persona: personaKey,
          model: modelId,
          system: systemPrompt,
          messages: modelMessages,
        };

        flight.record("provider_started");
        const result = streamText({
          model,
          // SDK defaults may log raw provider errors; emit no content diagnostics.
          onError: () => {},
          // Persona voice FIRST, guardrails last and short. When the wrappers
          // led, the model treated them as the personality and Kaleb/Irony
          // came out flat and interrogative. Do not re-stack text above this.
          system: systemPrompt,
          messages: modelMessages,
        });

        // Transient data never enters saved message parts. Only this request's
        // browser receives the exact system + converted messages used above.
        return createUIMessageStreamResponse({
          headers: { "Cache-Control": "no-store" },
          stream: createUIMessageStream({
            onError: () => "Chat unavailable. Your saved text is unchanged.",
            execute: ({ writer }) => {
              flight.record("response_stream_started");
              writer.write({
                type: "data-guardian-trace",
                data: flight.snapshot(),
                transient: true,
              });
              writer.write({
                type: "data-guardian-incident",
                data: createGuardianIncident(flight.snapshot(), [guardian]),
                transient: true,
              });
              writer.write({ type: "data-guardian-decision", data: guardian, transient: true });
              writer.write({ type: "data-send-payload", data: payload, transient: true });
              writer.merge(result.toUIMessageStream({ originalMessages: messages as UIMessage[], onError: () => "Chat unavailable. Your saved text is unchanged." }));
            },
          }),
        });
      },
    },
  },
});