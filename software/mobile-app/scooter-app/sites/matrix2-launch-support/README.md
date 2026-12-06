# Local-only MATRIX2 account deletion resource

This source is prepared for review and is **not published**. The existing hosted email-confirmation/password-reset Site is unchanged.

`index.html` provides a web deletion path for users who no longer have the app. It signs in directly to the existing Supabase project, keeps the access token only in memory, and calls the same restricted `delete_own_account` function as the app. No administrative key is present. The configured public client key is intended to be public.

Run the mocked browser checks from the app root:

```powershell
node --test sites/matrix2-launch-support/delete-account.test.cjs
```

After owner review, serve these files on an approved HTTPS support domain and put its deletion URL in Play Console. Keep account deletion public and accessible without installing MATRIX2. Do not deploy this page as a replacement for the existing confirmation/reset page. A privacy policy with the operator's approved identity and support contact is also required; see `docs/release/STORE_PREPARATION.md`.

Visual checks on mobile browsers and real user testing remain required before publication. There are no analytics, cookies, localStorage, or third-party SDK scripts on this page.
