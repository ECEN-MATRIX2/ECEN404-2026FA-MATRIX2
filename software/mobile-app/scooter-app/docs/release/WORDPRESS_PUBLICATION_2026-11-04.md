# MATRIX2 public support pages — November 4, 2026

Actable Development Solutions published two dedicated WordPress pages on `actable.org`:

- Privacy policy: https://actable.org/index.php/matrix2-privacy-policy/ (WordPress page 1236)
- Account deletion: https://actable.org/index.php/matrix2-account-deletion/ (WordPress page 1237)

Both URLs returned HTTP 200 over HTTPS. The public WordPress API returned `status=publish` for both pages. The rendered privacy page identifies MATRIX2 and Actable Development Solutions, describes account, location, telemetry, cloud, mapping, retention and deletion practices, and links to the deletion page. The deletion page names the in-app deletion path and a public email request path through Social@actable.org that does not require the app. Its email-request path is a WordPress alternative to the prepared local self-service HTML/JavaScript page, which was not uploaded to WordPress.

**Operational requirement:** Actable must monitor Social@actable.org, verify account ownership, fulfill deletion requests in Supabase, and confirm completion. The WordPress page does not automatically delete accounts. Test the email request path and the in-app deletion path with a disposable account before Play submission. Never ask users to send passwords, codes or ride locations by email.

The Android privacy URL is configured as `EXPO_PUBLIC_PRIVACY_POLICY_URL` in local `.env` and the EAS Preview/production profiles. The [code-8 builds](WIFI_LOCATION_FIX_2026-11-04.md) include this link; it was opened from the earlier installed code-6 Preview. The code-5 archives reused a stale JavaScript bundle and must not be uploaded. No Play Console form or app release was submitted as part of the page publication.
