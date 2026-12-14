# Info desk activity on the physical mall display

Opening the support composer or an existing support conversation marks the current anonymous mall journey as using support. The visitor walks to the open information desk on the Pi display. Closing support clears this state, preserving the previous store and product. The conversation list alone does not activate the desk.

The directory/store presence reporter is reused when available. On a platform page without such a reporter, a temporary support presence uses the same journey ID and stops when the conversation closes. Hidden pages do not send heartbeats; stale page heartbeats and departures cannot override a newer view. Existing presence expiry and retention limits apply.

Only `support_active: true` is added to the presence payload. Account IDs, conversation IDs, message contents, attachments and support categories are not sent to the display. Support messaging and email delivery are unchanged.

Deploy `202612140001_mall_support_presence.sql` before the updated `mall-presence` Edge Function, then publish the frontend after CI passes. The migration preserves the existing token-gated catalog and coarse device category. The Pi also needs its corresponding info-desk layout, simulation and snapshot sanitizer update.

Validation covers the same visitor and product before/after support, support-only sessions, idempotent cleanup, page replacement, stale requests, disallowed origins and restricted database access. The database test runs inside a rolled-back transaction. Browser tests intercept requests and do not send support messages or real analytics.
