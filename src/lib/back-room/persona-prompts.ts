import {
  IRONY_PROMPT_SNAPSHOT_2026_12_15,
  IRONY_SNAPSHOT_LABEL_2026_12_15,
} from "./irony-prompt.snapshot-2026-12-15";
import {
  KALEB_PROMPT_SNAPSHOT_2026_12_16,
  KALEB_SNAPSHOT_LABEL_2026_12_16,
} from "./kaleb-prompt.snapshot-2026-12-16";

// Both active persona prompts are exact frozen snapshots, without calibration layers.
// Irony uses the gentle/helpful/coding rewrite Jed ordered on 2026-12-15 and
// Kaleb the grounded, principled rewrite he ordered on 2026-12-16; both
// 2026-06-30 prompts stay untouched in persona-prompts.snapshot.ts as backups.
export const PERSONA_PROMPT_LOCK_LABEL = KALEB_SNAPSHOT_LABEL_2026_12_16;
export const KALEB_PROMPT = KALEB_PROMPT_SNAPSHOT_2026_12_16;
export const IRONY_PROMPT = IRONY_PROMPT_SNAPSHOT_2026_12_15;
export const IRONY_PROMPT_LOCK_LABEL = IRONY_SNAPSHOT_LABEL_2026_12_15;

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