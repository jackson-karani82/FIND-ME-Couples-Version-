# FIND ME Couples — Native Android foundation

This is the native Kotlin + Jetpack Compose app branch. The legacy browser game is deliberately retained during migration and is not the intended production client.

## Build
- Android Studio with JDK 17 and Android SDK Platform 36
- Gradle 9.1.0 (the GitHub Actions workflow installs this)
- Set Gradle property SUPABASE_ANON_KEY to the Supabase publishable key.
- Set PLAY_PRODUCT_ID to the one-time product configured in Google Play Console.

## Migration status
This first foundation commit establishes the Android module, native Compose screens, full supplied food catalog, and local asset loading. It is not yet a production-ready game. The production couples-game Edge Function still contains the retired You Owe Me card and M-PESA requirements. Before release, the backend must be migrated for phone-number records, Google Play purchase-token verification, persisted wheel selections, atomic cycle switching, and permanent game cancellation. The UI also needs full backend and BillingClient wiring before real payments/gameplay are enabled.

## Assets
The Android module loads from the repository's existing root assets directory, preserving uploaded paths and filenames.
