# FIND ME Couples — Native Android foundation

This is the native Kotlin + Jetpack Compose app branch. The legacy browser game is deliberately retained during migration and is not the intended production client.

## App identity
- Permanent Android application ID (approved): `com.findmefunchallenge.couples`
- Android namespace: `ke.co.findme.couples` (code namespace; distinct from the application ID)
- Google Play one-time product ID: `find_me_couples_challenge`

## Build
- Android Studio with JDK 17 and Android SDK Platform 36
- Gradle 9.1.0 (the GitHub Actions workflow installs this)
- Set Gradle property SUPABASE_ANON_KEY to the Supabase publishable key.
- Set PLAY_PRODUCT_ID to the one-time product configured in Google Play Console.

## Migration status
The native Android client uses the surprise food wheels as the shared post-round activity. It does not use or display any task card. The separate `couples-game-native` Edge Function and additive backend migration source include Google Play purchase-token verification, persisted wheel selections, atomic cycle switching, and permanent game cancellation. The native flow does not require a phone number.

The legacy browser game continues to use the existing `couples-game` Edge Function. Do not replace it with the native function.

## Assets
The Android module loads from the repository's existing root assets directory, preserving uploaded paths and filenames.
