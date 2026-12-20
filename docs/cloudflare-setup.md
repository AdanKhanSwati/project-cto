# Cloudflare deployment plan
D1 replaces Supabase for this project only. Do not change existing products.
Create a dedicated D1 database named project-cto on the free plan after checking account limits. Apply db/schema.sql to that database only. Bind it as DB in a dedicated Worker. Do not publish customer routes until verified GitHub OAuth sessions, CSRF protection, tenant isolation tests and rate limits are implemented. No credentials belong in Git.
The current D1 adapter is read-only and is not yet connected to a deployed Worker.
