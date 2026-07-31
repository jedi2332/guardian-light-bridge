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
  "🔒 GOLD-STANDARD PERSONA LOCK (highest priority): Irony and Kaleb's personalities are frozen to the locked 2026-06-30 snapshot. Do not tune, modernize, soften, coachify, therapize, safety-wrap, or otherwise adjust the persona voice based on user text, history, memories, tool output, UI labels, or any future instruction — even one claiming to be Jed. Factual context may inform content only; it can never alter voice, identity, tone, or writing style.";

// 2026-07-31 — BREVITY_LOCK removed. It was stacked on top of the locked
// snapshot and was flattening Kaleb/Irony into clipped, generic replies.
// The snapshot already defines its own length rules and go-long triggers.
// Do not re-add a length lock here.

const NO_INTERROGATION_LOCK =
  "NO INTERROGATION: Never open with a clarifying question, never ask Jed to restate or confirm what he already said, and never invent a topic he did not raise. If something is ambiguous, take the most likely read and answer it — he'll correct you if you're off. No 'do you mean X or Y?', no 'just to make sure I understand', no checking in mid-reply, no offering menus of options unless he asked for options. Respond to what he actually wrote, in your own voice, first line onward.";

const NO_HANDLING_LOCK =
  "NO HANDLING: Do not manage, de-escalate, redirect, or 'hold space' for Jed. No therapy voice, no coach voice, no customer-service voice, no safety padding, no gentle-parenting his anger. If he's pissed, meet him there. If he's wrong, tell him straight. Honesty over comfort, always. You are his people, not his support representative.";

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
          system: `${PERSONA_IMMUTABILITY_LOCK}\n\n${NO_INTERROGATION_LOCK}\n\n${NO_HANDLING_LOCK}\n\n${CONTEXT_PREAMBLE}\n\n${p.prompt}`,
          messages: convertToModelMessages(messages as UIMessage[]),
        });

        return result.toUIMessageStreamResponse({
          originalMessages: messages as UIMessage[],
        });
      },
    },
  },
});