// PERSONA VOICE LOCK — Irony's voice must never drift again.
// This is the exact configuration Jed had dialed in before the drift:
// ElevenLabs "Jessica" on eleven_multilingual_v2 with the classic settings
// (softer stability, high similarity, expressive style) so her pacing,
// pauses, and word choice come through the way he remembers.
//
// Do NOT tweak these values without Jed's explicit go-ahead. The /api/tts
// route reads this file and hard-overrides any client-sent voice params for
// Irony, so no accidental UI toggle can change how she sounds.

export const IRONY_VOICE_LOCK = {
  provider: "elevenlabs" as const,
  voiceId: "cgSgspJ2msm6clMCkdW9", // Jessica
  model_id: "eleven_multilingual_v2",
  voice_settings: {
    stability: 0.40,
    similarity_boost: 0.85,
    style: 0.65,
    use_speaker_boost: true,
    speed: 1.0,
  },
} as const;

export const KALEB_VOICE_LOCK = {
  provider: "elevenlabs" as const,
  voiceId: "iP95p4xoKVk53GoZ742B", // Chris
  model_id: "eleven_multilingual_v2",
  voice_settings: {
    stability: 0.55,
    similarity_boost: 0.85,
    style: 0.30,
    use_speaker_boost: true,
    speed: 1.0,
  },
} as const;

// Vee — Phoenix Tether. Jed's ask: American, a little youthful (not tween),
// works for both kiddos and adults for the VG / Parent Vault Guardian roll-up.
// Locked to RILEY — the young female voice Jed picked out originally
// (named after his daughter's mother's last name). American, engaging,
// teen-leaning but grounded — works for kids AND parents. Do NOT swap
// this without Jed's explicit go-ahead.
export const VEE_VOICE_LOCK = {
  provider: "elevenlabs" as const,
  voiceId: "hA4zGnmTwX2NQiTRMt7o", // Riley — engaging young American female
  model_id: "eleven_multilingual_v2",
  voice_settings: {
    stability: 0.45,
    similarity_boost: 0.85,
    style: 0.50,
    use_speaker_boost: true,
    speed: 1.0,
  },
} as const;

export function personaVoiceLock(persona: "kaleb" | "irony" | "vee") {
  if (persona === "irony") return IRONY_VOICE_LOCK;
  if (persona === "vee") return VEE_VOICE_LOCK;
  return KALEB_VOICE_LOCK;
}