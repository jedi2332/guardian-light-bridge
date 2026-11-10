# War Room speech selection

- **Speech model → v4 Turbo (half price)** selects ElevenLabs `eleven_v4_turbo`: the current expressive, real-time v4 model and the browser default. ElevenLabs lists its API price at $0.04 per 1,000 characters, half the $0.08 rate for full v4 and Multilingual v2. Actual account charges still depend on the provider plan and voice terms.
- **Speech model → Eleven v4 (best)** selects `eleven_v4`, the highest-quality v4 variant. Both choices play at 1×. The existing `war-room:voice-model:v1` preference values (`turbo` and `original`) remain unchanged, so a saved selection still works. The old `war-room:voice-speed:v1` value is left intact but does not change playback speed.
- Both v4 variants support only Stability and Similarity voice controls. Requests preserve each selected voice's Stability and Similarity values but omit the v2-only Style, Speed and Speaker Boost fields.
- **Caleb voice → Riley** selects ElevenLabs _Laura_ (bright, upbeat young American woman chosen to sit next to Sophie like a sister; UI label stays Riley), ID `FGY2WhTYpPnrIDTdsKH5`. **Chris (original)** remains available. Irony keeps Jessica. The selection affects Caleb's solo speech and his blocks in a Room reply; chat personas and their locked prompts are unchanged.
- Requests accept only the approved mode and Caleb voice labels. The server resolves the provider IDs and settings; failures do not substitute another voice or a more expensive model.
- New v4 clips use additive cache keys containing the actual model and voice IDs. Existing Multilingual v2, Flash v2.5 and legacy Turbo v2.5 clips retain their old keys and are checked as fallbacks, so upgrading does not erase or hide saved audio. An already-cached reply can therefore keep its original sound; new replies and previously unvoiced text use v4.

Provider references:

- https://elevenlabs.io/docs/overview/capabilities/text-to-speech/eleven-v4 — model variants and v4-compatible controls.
- https://elevenlabs.io/pricing/api — current listed per-character API prices.

Laura (shown as Riley) replaced Boo after Jed found Julia and Boo too boyish/childlike. Automated tests mock the app's provider boundary; they do not verify voice availability in the owner's ElevenLabs account or subjective sound quality. No audible match is claimed until Jed listens to both personas with neutral, playful and serious lines.
