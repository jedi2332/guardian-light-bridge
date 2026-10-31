## Repurpose this room for private adult relationship exploration

### What stays
- This existing room, Kaleb and Irony, and occasional general-purpose War Room use.
- Every saved conversation, draft, attachment workflow, and cached audio. No silent deletion or new storage keys that strand old chats.
- Existing persona identities, voice controls, and MP3 downloads.

### What changes
1. Remove all active BG/VG/Vee/Phoenix product connections, child/parent framing, Vee speech options, and leftover Vee branding. Preserve Vee text inside historical conversations rather than rewriting history.
2. Support adult relationship discussion, boundaries, jealousy, romantic non-graphic roleplay, and intimacy-book work without forcing those topics into ordinary War Room tasks. Keep the established personalities, banter-first responses, independent takes, and no unsolicited coaching checklist. Provider safeguards remain; do not promise unrestricted explicit generation.
3. Restrict access to Jed's verified account, not merely anyone who signs up. Use a remembered sign-in session rather than a new shared passphrase. Protect chat, speech, and prompt-inspection requests themselves. Do not claim privacy just because a prompt says so.
4. Preserve the “What they see” viewer, but keep the full last-send payload on the requesting device rather than exposing everybody's latest conversation through a public endpoint.
5. Keep branded voices; on provider failure preserve the text and show voice unavailable rather than silently substituting another persona voice.

### Privacy limits
Restricted access is not absolute confidentiality: chat text goes to the AI provider, speech text goes to the speech provider, and existing local history is accessible to someone using the same browser profile. Do not promise end-to-end encryption. Roleplay is exploration, not proof of how either partner will feel in real life.

### Technical implementation
- Preserve IndexedDB/localStorage persistence keys and locked base persona hashes. Change only task context where possible; log any prompt-stack change.
- Verify the owner account through managed authentication, then use a server-controlled owner identity check on every private endpoint. Stop for account selection if the owner cannot be unambiguously verified.
- Remove process-global LAST_PAYLOAD; capture the exact request locally for transparency. Authenticate prompt inspection and return private responses with no-store caching.
- Inspect every content route and add unique room-specific title, description, Open Graph, and Twitter metadata without BG/Vee wording.
- Record the new room architecture in AGENTS.md. Do not drop tables, remove unrelated security controls, or publish.

### Verification
- Test rejection of signed-out and non-owner requests before any provider call, and owner access to chat, speech, and prompt inspection.
- Check old chats, drafts, copy, uploads, mute, and MP3 controls still work; check BG has no active UI or speech path.
- Test prompt context, allowed persona choices, and owner authorization with concrete assertions. Run existing affected tests.
- Use mocked provider responses for routine browser checks to avoid unnecessary charges; report live voice/audio verification separately if not exercised.