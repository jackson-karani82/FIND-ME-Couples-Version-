# FIND ME native Android — release and backend checklist

The native client and backend source are staged on this branch. Do not publish a production AAB or deploy the new Edge Function until the items below are complete.

## 1. Permanent Android application ID

The permanent Android application ID has been explicitly approved:

`com.findmefunchallenge.couples`

Keep this ID unchanged in the Android app, Google Play Console, landing-page Play Store links, App Links association, and Supabase Google Play purchase-verification configuration. A published Play listing cannot change its application ID.

The current Android Gradle configuration already uses this application ID. The Android namespace is a separate code namespace and does not change the Play Store application ID.

## 2. Google Play Billing

The approved one-time in-app product ID is:
- Product ID: `find_me_couples_challenge`
- Price: KSh 20 in Kenya
- Purchase type: consumable one-time product; the client consumes it only after the Supabase server confirms the purchase.

The app uses the product ID in `PLAY_PRODUCT_ID`. The Edge Function expects the same value in `GOOGLE_PLAY_PRODUCT_ID`. Confirm that this product has been created and activated in Play Console before release.

## 3. Google Play server verification

Create a Google Cloud service account, enable the Google Play Android Developer API, and grant that service account access to the Play Console app with permission to view financial/order and purchase information.

Add these Supabase Edge Function secrets:
- `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`: the complete service-account JSON key (never commit it to GitHub or put it in the Android app).
- `GOOGLE_PLAY_PACKAGE_NAME`: `com.findmefunchallenge.couples`.
- `GOOGLE_PLAY_PRODUCT_ID`: `find_me_couples_challenge`.

The Android app sends the purchase token to Supabase. The Edge Function verifies it against the Google Play Developer API before the database marks the game as paid.

## 4. Supabase migration and Edge Function

The migration source is:
`supabase/migrations/20261222_native_couples_game.sql`

The updated native-only Edge Function source is:
`supabase/functions/couples-game-native/index.ts`

Apply the migration to a Supabase development project first, verify all RPCs, then apply it to the production project. Deploy the separate `couples-game-native` Edge Function only after the migration and Google Play secrets are in place. Keep the existing `couples-game` Edge Function deployed for the browser game.

The separate native backend (`couples-game-native`) handles challenge creation, Google Play purchase verification, invitation-link creation, saved food-wheel results, cycle switching, and permanent game cancellation.

## 5. Android App Links and deferred invitations

The app listens for:
`https://findmefunchallenge.com/challenge?challenge=...`

For installed apps to open directly from WhatsApp, publish:
`/.well-known/assetlinks.json`

That file must contain the approved package ID `com.findmefunchallenge.couples` and the SHA-256 fingerprint of the Play App Signing certificate from Play Console. Do not use the upload-key fingerprint if Play App Signing uses a different app-signing certificate.

If the app is not installed, the landing page passes the challenge token through Google Play Install Referrer so the invited player can continue after installation.

## 6. Legal pages

Before publishing the website or Play Store listing, replace all placeholders in:
- `privacy-policy.html`
- `terms-of-service.html`

Required details:
- Operator's full legal name
- Public support/privacy email address
- Any postal/contact details required for the operator

Review the privacy policy against the final live data flows and Google Play Data safety declaration.

## 7. Required end-to-end tests

- First-time Hider sees the three Hider instruction slides; returning Hider does not.
- First-time invited Finder sees the Finder instruction card.
- Registration stores player name and partner name. No phone number is required in the native registration flow.
- Google Play purchase is verified server-side before the challenge unlocks.
- WhatsApp invitation opens the app directly when installed; if not installed, the install-referrer flow restores the challenge after installation.
- The Hider sees the mascot-door and side timer while the Finder plays.
- Finder sees 12 to 3 doors, 10 rounds per cycle, 8 seconds per round; the first four rounds have no correct door.
- First four rounds retain the existing no-find rule.
- Wrong selection and timeout reveal the correct door, zoom doors away, pause, then show the next round and restart the timer.
- The losing player alone can spin Wheel 1 and Wheel 2; results are persisted before the result reveal is shown.
- Finder's YOUR TURN TO HIDE starts the next cycle; the other player's screen changes role automatically whether they have already tapped the wait button or not.
- START NEW GAME? → NO returns to the same screen; YES permanently cancels the game and the other player sees the cancellation notice with the cancelling player's name.
- All six cycles complete; both players see the completed state.

## 8. Current status

The latest GitHub Actions build on the native branch passed:
- Supabase native Edge Function TypeScript check
- Android debug APK assembly

This is still a development branch. It still needs a separate Supabase development environment or an explicitly approved safe testing plan, migration validation, native Edge Function deployment, Play Console product/app setup, service-account configuration, App Links certificate association, and real-device two-player testing before production release.

The existing browser game's `couples-game` Edge Function and shared legacy RPCs must remain intact. Do not merge the PR, apply the migration to production, or deploy the native Edge Function without explicit approval.
