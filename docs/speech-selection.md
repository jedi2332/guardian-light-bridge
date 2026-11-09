# Phoenix speech selection

- **Speech model → Turbo / Flash** now selects ElevenLabs `eleven_flash_v2_5`, the recommended replacement for legacy Turbo v2.5. This is the lower-cost API synthesis tier, not accelerated playback. It is the new browser default.
- **Original** retains `eleven_multilingual_v2`. Both choices play at 1×. The old `war-room:voice-speed:v1` value is left intact but no longer changes playback speed.
- **Caleb voice → Riley** selects ElevenLabs *Boo* (voice-library description: young woman in her early 20s, warm, expressive, naturally conversational American voice; UI label stays Riley), ID `Y0G5nEDw2qHnUHGmtoM9`. **Chris (original)** remains available. Irony keeps Jessica. The selection affects Caleb's solo speech and his blocks in a Room reply; chat personas and their locked prompts are unchanged.
- Requests accept only the approved mode and Caleb voice labels. The server resolves the provider IDs and settings; failures do not substitute another voice or a more expensive model.
- Original Chris/Jessica clips keep their existing cache keys. Alternate voices and models use additive keys, including both voice ID and model ID. Switching stops playback and resets the associated playback/download controls without erasing history or old clips.

Provider reference: https://elevenlabs.io/docs/overview/models — Flash v2.5 is the recommended successor to legacy Turbo and is documented at 50% lower API price per character. Actual account charges depend on the provider plan and voice terms.

Boo (shown as Riley) was chosen by Jed after testing Julia and finding that candidate too male/childlike. Riley was originally resolved through the connected ElevenLabs voice-library search. Existing automated tests mock the app's provider boundary; they do not verify voice availability in the owner's ElevenLabs account or subjective sound quality. No tests, live synthesis, provider account changes, or deployment were performed for the Boo replacement.
