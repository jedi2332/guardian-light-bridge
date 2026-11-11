# War Room speech selection

- **Speech model → v4 Turbo (half price)** selects ElevenLabs `eleven_v4_turbo`: the current expressive, real-time v4 model and the browser default. ElevenLabs lists its API price at $0.04 per 1,000 characters, half the $0.08 rate for full v4 and Multilingual v2. Actual account charges still depend on the provider plan and voice terms.
- **Speech model → Eleven v4 (best)** selects `eleven_v4`, the highest-quality v4 variant. Both choices play at 1×. The existing `war-room:voice-model:v1` preference values (`turbo` and `original`) remain unchanged, so a saved selection still works. The old `war-room:voice-speed:v1` value is left intact but does not change playback speed.
- Both v4 variants support only Stability and Similarity voice controls. Requests preserve each selected voice's Stability and Similarity values but omit the v2-only Style, Speed and Speaker Boost fields.
- **Emma · sweet American** is the renamed Riley/Riot voice option using ElevenLabs _Sarah_, ID `EXAVITQu4vr4xnSDxMaL`, with the same Stability `0.4` and Similarity `0.8`. Jed's requested sound is sweet, adult American, approximately 22–25 years old; apparent age and sweetness are not guaranteed by these controls and need a live listen. The historical `riley` preference remains valid and now displays Emma. **Sarah · warm American** and **River · easygoing American** retain their existing tuning (`0.35` / `0.85`). Retired selections move to the same historical option rather than silently becoming Chris. No Emma chat persona or personality prompt is added; Kaleb and Irony's writing remains unchanged.
- **Chris · original Kaleb** and Sophie/Irony's Jessica remain on their locked voice IDs and Stability/Similarity values. The selection affects Caleb's solo speech and his blocks in a Room reply; chat personas and their locked prompts are unchanged.
- Requests accept only the approved mode and Caleb voice labels. The server resolves the provider IDs and settings; failures do not substitute another voice or a more expensive model.
- New clip cache identity contains the actual model, voice ID, profile revision, tone, effective Stability/Similarity settings and spoken-text hash. Retuned selectable voices do not replay any earlier model/profile clips, so changing the selection or tuning can actually be heard. Locked Chris/Jessica profiles retain their unversioned v4 and older lookups. Existing browser-vault objects and storage names are never deleted.
- Automated tests mock the app's provider boundary; they do not verify voice availability in the owner's ElevenLabs account or subjective sound quality. No audible match is claimed until Jed listens to both personas with neutral, playful and serious lines. English-language voices can still vary in accent; the removed British/bookish options are not being silently substituted.

Provider references:

- https://elevenlabs.io/docs/overview/capabilities/text-to-speech/eleven-v4 — model variants and v4-compatible controls.
- https://elevenlabs.io/pricing/api — current listed per-character API prices.

Laura (shown as Riley) replaced Boo after Jed found Julia and Boo too boyish/childlike. On November 10, Jed also rejected Lily's British/librarian sound and asked for a bright American Sophie-sister vibe instead.

On November 11, Jed chose Riot to replace only the Riley voice option. Riot's cache revision and tone are separate from the unchanged Chris/Jessica and alternate profiles; historical audio is retained but never replayed as Riot. Verification uses mocked audio; no live synthesis or audible approval is claimed.

Later on November 11, Jed renamed the option Emma and requested a sweet 22–25-year-old adult sound while explicitly keeping the same settings. This is a display-only rename: provider voice, model, settings, cache identity, saved preferences and audio remain unchanged. The historical Riot cache identifiers are deliberately retained to avoid needless resynthesis.
