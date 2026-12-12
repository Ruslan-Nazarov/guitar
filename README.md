# Papanda Guitar

**Experimental source release** · Ruslan Nazarov

Practice a short original exercise, check a pitch and save an observation in a local journal.

## Architecture

The browser runs pitch analysis and stores sessions in IndexedDB. A Node server provides pairing. Android has a separate application ID.

## Author contribution

Ruslan Nazarov set the practice-first teaching method and immediate feedback requirements. AI tools assisted with implementation, review and documentation.

## Build and run

Run npm start with Node 22+. Use scripts/build.ps1 -Platform Android -AndroidSdk `<path>` for Android. The lesson uses an original replacement exercise with the original data model.

## Provider configuration

Local microphone and pairing require no external key.

## Verification

All eight Node tests passed, including the local HTTP server and pairing relay. Run `npm test`.

## Limitations

Microphone quality, physical devices and Android packaging remain unverified. Only pair devices on a trusted network.

## Rights

© 2026 Ruslan Nazarov. [All Rights Reserved](LICENSE). Third-party and previously licensed components retain their terms.

The included exercise replaces the earlier song lesson. No commercial track or recording is included.
