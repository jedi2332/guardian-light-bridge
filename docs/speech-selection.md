# War Room speech selection

- **Speech model → v4 Turbo (half price)** selects ElevenLabs `eleven_v4_turbo`: the current expressive, real-time v4 model and the browser default. ElevenLabs lists its API price at $0.04 per 1,000 characters, half the $0.08 rate for full v4 and Multilingual v2. Actual account charges still depend on the provider plan and voice terms.
- **Speech model → Eleven v4 (best)** selects `eleven_v4`, the highest-quality v4 variant. Both choices play at 1×. The existing `war-room:voice-model:v1` preference values (`turbo` and `original`) remain unchanged, so a saved selection still works. The old `war-room:voice-speed:v1` value is left intact but does not change playback speed.
- Both v4 variants support only Stability and Similarity voice controls. Requests preserve each selected voice's Stability and Similarity values but omit the v2-only Style, Speed and Speaker Boost fields.
- **Riley · Sophie's sister** remains ElevenLabs _Laura_, ID `FGY2WhTYpPnrIDTdsKH5`, now tuned to Stability `0.35` and Similarity `0.85` for a brighter, more playful conversational delivery beside Sophie. **Sarah · warm American** and **River · easygoing American** are the only alternates. Lily, Matilda, Alice, Brian and Liam were removed from the picker after Jed rejected the British/bookish direction. A saved retired selection moves to Riley rather than silently becoming Chris.
- **Chris · original Kaleb** and Sophie/Irony's Jessica remain on their locked voice IDs and Stability/Similarity values. The selection affects Caleb's solo speech and his blocks in a Room reply; chat personas and their locked prompts are unchanged.
- Requests accept only the approved mode and Caleb voice labels. The server resolves the provider IDs and settings; failures do not substitute another voice or a more expensive model.
- New clip cache identity contains the actual model, voice ID, profile revision, tone, effective Stability/Similarity settings and spoken-text hash. Retuned selectable voices do not replay any earlier model/profile clips, so changing the selection or tuning can actually be heard. Locked Chris/Jessica profiles retain their unversioned v4 and older lookups. Existing browser-vault objects and storage names are never deleted.
- Automated tests mock the app's provider boundary; they do not verify voice availability in the owner's ElevenLabs account or subjective sound quality. No audible match is claimed until Jed listens to both personas with neutral, playful and serious lines. English-language voices can still vary in accent; the removed British/bookish options are not being silently substituted.

Provider references:

- https://elevenlabs.io/docs/overview/capabilities/text-to-speech/eleven-v4 — model variants and v4-compatible controls.
- https://elevenlabs.io/pricing/api — current listed per-character API prices.

Laura (shown as Riley) replaced Boo after Jed found Julia and Boo too boyish/childlike. On November 10, Jed also rejected Lily's British/librarian sound and asked for a bright American Sophie-sister vibe instead.
