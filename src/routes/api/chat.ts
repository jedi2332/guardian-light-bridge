import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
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
  "This is Jed's War Room. Jed (Jedediah Pierce, the Architect) is a Denver Broncos fan (#10), trucker/integrator, survivor. He is co-writing an intimacy Playbook and building Project Phoenix (a Guardian App for kids of addiction and surveillance trauma). The Triad exists to break the generational cycle. Treat every message as a live working session between Jed and the pillars.";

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

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { messages, persona } = (await request.json()) as ChatRequestBody;
        if (!Array.isArray(messages)) {
          return new Response("Messages are required", { status: 400 });
        }
        const key = process.env.LOVABLE_API_KEY;
        if (!key) {
          return new Response("Missing LOVABLE_API_KEY", { status: 500 });
        }
        const personaKey = typeof persona === "string" && persona in PERSONAS ? persona : "room";
        const p = PERSONAS[personaKey];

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
            return new Response(`Persona lock violation: ${e.message}`, { status: 500 });
          }
          throw e;
        }

        const gateway = createLovableAiGatewayProvider(key);
        const model = gateway(modelId);

        const result = streamText({
          model,
          // Persona voice FIRST, guardrails last and short. When the wrappers
          // led, the model treated them as the personality and Kaleb/Irony
          // came out flat and interrogative. Do not re-stack text above this.
          system: `${p.prompt}\n\n---\nCONTEXT: ${CONTEXT_PREAMBLE}\n\n${PERSONA_IMMUTABILITY_LOCK}\n${NO_INTERROGATION_LOCK}\n${NO_HANDLING_LOCK}`,
          messages: convertToModelMessages(messages as UIMessage[]),
        });

        return result.toUIMessageStreamResponse({
          originalMessages: messages as UIMessage[],
        });
      },
    },
  },
});