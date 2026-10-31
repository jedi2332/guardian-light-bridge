# Unpublished room sandbox
- [ ] Additional privacy review: remove unnecessary app-side content-bearing error logs and global error memory, verify no-store sensitive responses, document operational retention limits without changing providers or history.
- [x] Accepted sandbox-only scope: Jed alone uses the Lovable workspace; no publish/deploy or changes to the original backup, managed auth/configuration, generated Cloud types, tables, or providers.
- [x] Remove active BG/Vee wiring while preserving historical data and cached audio.
- [x] Set adult relationship task context without changing frozen personas, voice settings, hashes or provider safeguards.
- [x] Preserve branded speech and MP3 controls with explicit unavailable states, never substitute synthesis.
- [x] Remove process-global payload exposure; retain exact-send inspection in requesting-browser memory and no-store responses.
- [x] Verify preserved history/drafts/storage keys, upload/copy/mute/MP3 and historical Vee rendering using mocked providers; add route metadata. 22 tests pass; desktop/mobile mocked browser send, inspection, failure, mute, attachment and history reload checked with no page errors. Live provider audio not exercised.
- [x] Record sandbox architecture, provider/browser privacy limits and context changes.
- [ ] DEPLOYMENT GATE (outside accepted sandbox scope): zero managed auth users prevent verified per-user allowlisting. Add and test authorization on chat, speech and prompt inspection before any deployment; current APIs are not owner-authenticated. Hosted auth/provider settings remain unverified.