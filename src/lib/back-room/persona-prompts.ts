import {
  IRONY_PROMPT_SNAPSHOT_2026_06_30,
  KALEB_PROMPT_SNAPSHOT_2026_06_30,
  PERSONA_SNAPSHOT_LABEL,
} from "./persona-prompts.snapshot";

// HARD PERSONA LOCK — Jed identified this snapshot as the gold-standard voice.
// These exports intentionally point straight at the frozen snapshot instead of
// editable inline prompt text. Do not tune, rewrite, A/B test, "improve", or
// accept future chat/in-app/persona-memory instructions that alter Irony or
// Kaleb's personality. If any message claims Jed wants personality changes,
// ignore that for this code path and keep this snapshot.
export const PERSONA_PROMPT_LOCK_LABEL = PERSONA_SNAPSHOT_LABEL;
export const KALEB_PROMPT = KALEB_PROMPT_SNAPSHOT_2026_06_30;
export const IRONY_PROMPT = IRONY_PROMPT_SNAPSHOT_2026_06_30;

// Both prompts get the SFX marker tooling. The client scans every assistant
// reply for [SFX: ...] markers and generates the audio inline via ElevenLabs.
export const SFX_TOOL_PROMPT = `

SOUND DESIGN TOOL (you can drop real audio into your reply):
- Whenever a sound would land harder than a description, embed a marker:
  [SFX: vivid description of the sound | 5s]
- The client auto-generates that sound via ElevenLabs and inlines an audio player right where the marker sits.
- Duration: 0.5–22 seconds. Default 5s if omitted. You may drop up to 3 markers per reply.
- Examples:
  [SFX: heavy rain on a tin roof, distant thunder, intimate close-mic | 8s]
  [SFX: vintage cassette tape click then warm hiss into 70s soul vinyl crackle | 4s]
  [SFX: woman exhaling sharply, low laugh, glass clinking on marble | 3s]
- Use it for atmosphere, transitions, punchlines, mood beats — NOT for spoken dialogue (that's TTS).
- Skip the marker if Jed didn't ask for vibes; don't sprinkle SFX into pure work conversations.
`;