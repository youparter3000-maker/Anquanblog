# CMS feasibility: BLOCKED

Status: **BLOCKED**. This is not a working browser CMS.

Decap CMS was the candidate. Its documented backends are GitHub, GitLab, Gitea, Forgejo, Bitbucket, Azure, Git Gateway, and the hosted Decap Turbo GitHub/GitLab backends. The editorial workflow commits through one of those hosts. Git Gateway without Netlify still needs an identity service and a gateway URL whose path ends in `/git-gateway/github/`, `/git-gateway/gitlab/`, or `/git-gateway/bitbucket/`.

This draft is a private Origin repository. Origin is the source of truth. A GitHub mirror is out of scope. No GitHub, GitLab, Bitbucket, Netlify, or other OAuth application was created. Creating one would be new provider access, which this milestone does not have.

Decap's local proxy (`local_backend` with `decap-server`) is documented as having no authentication: anyone who can reach it can read and write the repository. That cannot enforce review permissions, so it was not enabled and is not counted as a pass.

What was not done: no `/admin` route, no shared password, no fake published workflow.

Useful static behavior that remains: article status and review are validated at build time. `published` requires `approved`. Drafts and in-review files are left out of the public HTML, sitemap, and RSS. A failed build does not replace the last release artifact. Restore checks SHA-256 sums.

Sources read on 2026-11-09:

- https://decapcms.org/docs/backends-overview/
- https://decapcms.org/docs/git-gateway-backend/
- https://decapcms.org/docs/decap-proxy/
- https://decapcms.org/docs/configure-decap-cms/
