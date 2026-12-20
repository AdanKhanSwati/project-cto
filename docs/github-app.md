# Repository access

The internal Worker requests short-lived installation tokens for project-cto only, with Contents read permission. Metadata is read-only. Store GITHUB_APP_ID and GITHUB_APP_INSTALLATION_ID in runtime configuration and GITHUB_APP_PRIVATE_KEY in the Worker secret store. Do not put credentials in GitHub Actions, source files or browser code. The installation token is used in memory only. Redirects are never followed.

GitHub OAuth is separate. Keep AUTH_ENABLED off. A customer-facing installation flow needs independent customer-to-installation checks before minting a token. User-selected repositories, customer uploads and webhooks are outside this release.
