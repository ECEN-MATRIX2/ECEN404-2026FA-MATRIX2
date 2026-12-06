# Account email verification and password recovery

All signup confirmation, resend, and password recovery requests use:

https://matrix2-account.supermesa18.chatgpt.site/

Google OAuth continues to return directly to the app using its registered native callback. Existing native email callbacks remain supported for older emails.

## Supabase project configuration

Project: lbnnepurdgjhkozjjpzr.

In Authentication > URL Configuration:

- Set Site URL to the HTTPS account page above, replacing the localhost default.
- Add the exact account page URL, including its trailing slash, to Redirect URLs.
- Preserve existing Google OAuth and app recovery redirect entries.

Keep the email templates using Supabase's `{{ .ConfirmationURL }}` verification link. A plain link to the account page does not verify the email or establish a recovery session.

New emails must be requested after changing the app and configuration. Already issued links retain their original redirect destination.

## Browser page

Source lives in `sites/matrix2-account`, an independently versioned Sites checkout. The page is public; it does not require ChatGPT login. Valid email tokens remain required by Supabase.

The browser receives a session in the URL fragment after Supabase verifies the emailed link. The page removes that fragment from history, validates the session against Supabase, and shows either email confirmation or a password form. It keeps credentials in memory, submits password updates directly to Supabase, and revokes the recovery browser session after a successful password change. No service-role key is used.

The user can open an email on any device. After verifying or changing their password, they return to MATRIX2 and sign in.

Run app checks with `npx tsc --noEmit` and `npm test -- --runInBand`. Run the page's mocked DOM checks with `node --test sites/matrix2-account/account.test.cjs` from the app checkout.

## Delivery

For public signup, configure a production SMTP sender in Supabase. The built-in sender has restrictive recipient rules and currently limits the project to two emails per hour. Inspect Auth logs and sender delivery logs when an email is missing; a generic client response is not proof of delivery.

References:

- https://supabase.com/docs/guides/auth/redirect-urls
- https://supabase.com/docs/guides/auth/auth-email-templates
- https://supabase.com/docs/guides/auth/auth-smtp
