# 0.9.89 - Scenario reference validation

Fix: E04 and other supplied scenario IDs are now recognized. Unknown IDs and missing references are still blocked. Other safety checks are unchanged. Both models retain max_tokens=5000.

Install: double-click the 0.9.89 .command installer, keep Terminal open, reload the existing extension in chrome://extensions, refresh TikTok tabs and reopen the sidebar. Old cards are not retroactively unlocked. A new manual recommendation is needed. No automatic sending.

Offline tests: reference validation passed; E04 17 checks; model format 11 checks; refund stage 16 checks. No installation, restart, real API calls or live TikTok testing performed.

Rollback: stop the new service; restore the installer backup and its service index, or run the prior installer. Reload extension and refresh pages.
