# Git and GitHub integration for a desktop knowledge-publishing app (non-developer users, corporate proxy, GitHub Enterprise), as of December 2026

Context for the report writer: the target repository is effectively production (no staging; a bad publication currently requires a formal cancellation request). Users previously struggled with (1) installing Git, (2) configuring a corporate proxy with TLS inspection, (3) authenticating to GitHub, and (4) confusing an old and a new branch when cloning. The team has already decided that nothing goes directly to `main`: every change is a branch plus a pull request. The proposed integration stack is written up in the Inferences of Q1–Q3, and the safe-publishing workflow design in the Inferences of Q4.

---

## Q1. Which Git engine should an Electron app embed (dugite, isomorphic-git, simple-git, nodegit/libgit2, bundled MinGit)? Pros and cons on Windows, proxy, LFS, performance, and 2026 maintenance status

### Takeaway
If the app needs a local working copy, bundle Git rather than relying on a system install. **dugite** (the engine inside GitHub Desktop) is the most proven choice in late 2026. Its latest release ships Git 2.56.x, Git LFS 3.8.x and Git Credential Manager 2.9.1 for Windows x64/arm64/x86. On Windows it uses SChannel, which trusts the Windows certificate store, and GitHub Desktop's published design shows how to feed the system/PAC proxy into Git. **isomorphic-git** is unexpectedly active (several releases a week in December 2026) but has no built-in LFS and has known memory and performance limits. **simple-git** needs Git already installed, which brings back the installation problem the users had. **nodegit** shows signs of stagnation.

### Cited Findings

**dugite (GitHub Desktop's bundled Git)**
- dugite gives Node applications bindings to Git "using the same command-line interface core Git offers". Calls look like `exec(['status'], pathToRepository)` and return `exitCode`, `stdout` and `stderr`. Its development is driven mainly by GitHub Desktop. The README's roadmap still lists "authentication support in-the-box" as an idea, so authentication is not built in. — [dugite README](https://github.com/desktop/dugite)
- Latest release in late 2026: **v3.3.3** (marked "Latest", dated 10 Nov). It updates dugite-native to v2.56.1 and undici to 6.29.1 for two security alerts. **v3.3.0** (21 Oct) bundles Git 2.56.0, Git for Windows 2.56.0.windows.2, Git LFS 3.8.0 and Git Credential Manager 2.9.1. In v3.3.0, Windows x64 moves from `mingw64` to `ucrt64`, which breaks hard-coded bundle paths, and Git LFS 3.8.0 requires macOS 13 or later. The releases page shows days and months but no years; the dugite-native v2.56.1 assets are timestamped 2026. — [dugite releases](https://github.com/desktop/dugite/releases); [dugite-native releases](https://github.com/desktop/dugite-native/releases)
- Breaking changes in dugite **v3.0.0**: Node 14 and 16 dropped; it "uses the system Git config"; on macOS/Linux it overrides the system-level gitconfig with its own, which inherits the system config; the static `GitProcess` class was replaced by `exec`/`spawn` functions that accept an `AbortSignal`; errors are `ExecError` objects carrying raw stdout and stderr. — [dugite releases](https://github.com/desktop/dugite/releases)
- dugite-native bundles Git LFS and Git Credential Manager as customizations and has "no dependency on OpenSSL". It also ships a certificate bundle for Linux consumers. — [dugite-native README](https://github.com/desktop/dugite-native)
- dugite-native **v2.56.1** (10 Nov): Git 2.56.1, Git for Windows 2.56.1.windows.1, Git LFS 3.8.1, GCM 2.9.1. Assets cover macOS arm64/x64, Ubuntu arm/arm64/x64/x86 and Windows arm64/x64/x86, each with a `.sha256` file. — [dugite-native releases](https://github.com/desktop/dugite-native/releases)

**Proxy and TLS-inspection handling (GitHub Desktop's design, reusable with dugite)**
- GitHub Desktop has two network stacks. GitHub API calls (sign-in, repository lists, issues) go through **Chromium's network stack, which uses the system proxy automatically**. Git operations go through libcurl, which needs the proxy set explicitly. — [GitHub Desktop proxies design doc](https://github.com/desktop/desktop/blob/development/docs/technical/proxies.md)
- For each Git network operation, Desktop: (1) works out the remote endpoint, (2) stops if the user already set a proxy environment variable (it never overrides one), (3) calls Electron's `resolveProxy`, (4) parses the PAC result, and (5) sets `http_proxy`/`https_proxy`. It uses environment variables rather than `git -c http.proxy` because `-c` settings are not inherited by subcommands such as **Git LFS** and would override the user's config. — [same doc](https://github.com/desktop/desktop/blob/development/docs/technical/proxies.md)
- Known limitations: **proxies that require authentication are not supported**; HTTPS proxies (TLS connection to the proxy itself) are not supported by the bundled Windows Git/libcurl build; Git accepts only one proxy URL per protocol, so Desktop has to guess when LFS servers or submodules live on other hosts; and `resolveProxy` could add latency (suggested mitigation: a `Promise.race` timeout). — [same doc](https://github.com/desktop/desktop/blob/development/docs/technical/proxies.md)
- GitHub Desktop 2.4 (March 2020) introduced proxy support that "gets you set up to work behind a proxy without having to configure anything manually". — [GitHub blog](https://github.blog/2020-03-25-github-desktop-2-4-introduces-proxy-support-and-issue-creation/)
- TLS-intercepting proxies often issue certificates without CRL distribution points. Git on Windows uses the `schannel` backend, which errors when revocation cannot be checked. Desktop detects this error and only then shows an Options toggle to disable the check (`http.schannelCheckRevoke`). — [proxies design doc](https://github.com/desktop/desktop/blob/development/docs/technical/proxies.md)
- Desktop known issues: schannel error `0x80092012` ("unable to check revocation"). The workaround `git config --global http.schannelCheckRevoke false` is "not recommend[ed] ... for normal Git usage" and is described as an escape hatch. Desktop "doesn't need custom certificates because it uses SChannel and the Windows Certificate Store". An inherited `http.sslCAInfo` in `C:\ProgramData\Git\config` from an existing Git for Windows install can break Desktop. — [GitHub Desktop known issues](https://github.com/desktop/desktop/blob/development/docs/known-issues.md)
- Git for Windows added a third value, `best-effort`, to `http.schannelCheckRevoke`; it was reported as the default (PR #2535, merged March 4, 2020). It mirrors curl's `--ssl-revoke-best-effort`, added in curl 7.70.0. — [Git for Windows PR #2535](https://github.com/git-for-windows/git/pull/2535); [curl PR #4981](https://github.com/curl/curl/pull/4981); [gnurl mirror noting curl 7.70.0](https://lists.gnu.org/archive/html/gnunet-svn/2020-04/msg01007.html). libgit2 does not support this option. — [libgit2 issue #6724](https://www.github.com/libgit2/libgit2/issues/6724)
- Git LFS uses the same CA configuration as Git, supports **only proxies with Basic or no authentication**, and does not support PKCS#12 files (a Git for Windows extension). — [git-lfs FAQ (Debian copy of upstream docs)](https://sources.debian.org/src/git-lfs/3.7.1-1/docs/man/git-lfs-faq.adoc). A Bitbucket report describes LFS failing with "tls: handshake failure" while plain Git worked. — [Atlassian BSERV-9524](https://jira.atlassian.com/browse/BSERV-9524)
- Git Credential Manager's network guidance: prefer `http.proxy` / `remote.<name>.proxy`; the `GCM_HTTP_PROXY` and `credential.httpProxy` settings are deprecated; proxy credentials go in the URL user-info; and, rather than disabling verification, add the corporate or self-signed CA to the OS trust store ("disabling verification removes protection against a man-in-the-middle"). — [GCM netconfig.md](https://github.com/git-ecosystem/git-credential-manager/blob/main/docs/netconfig.md)

**isomorphic-git (pure JS)**
- A pure-JavaScript reimplementation of Git for Node and browsers, with about 90 commands (clone, fetch, push, merge, stash, cherryPick, ...). You supply the file system and HTTP client (`isomorphic-git/http/node` in Node). In browsers, GitHub does not support CORS, so a proxy is needed. The README says the original author left and the project is "still maintained by two volunteers" who mostly review code. — [isomorphic-git README](https://github.com/isomorphic-git/isomorphic-git)
- Very active in December 2026: v1.45.8 (12 Dec 2026); v1.45.7 (9 Dec 2026) makes `statusMatrix` about 40% faster; v1.45.0 (2 Dec 2026) adds `noHooks`/`noConfig` options to `init`/`clone`; plus several correctness fixes (symlinks, autocrlf, cherry-pick). — [isomorphic-git releases](https://github.com/isomorphic-git/isomorphic-git/releases)
- **No official Git LFS support.** The community helper `riboseinc/isogit-lfs` reads pointers and downloads objects, but its maintainers say it is "not likely to receive new features" (last push Dec 2024). `@fetsorn/isogit-lfs` v0.5.3 is a similar variant. — [isogit-lfs](https://awesome.ecosyste.ms/projects/github.com%2Friboseinc%2Fisogit-lfs); [@fetsorn/isogit-lfs](https://www.pkgstats.com/pkg:@fetsorn/isogit-lfs)
- Real-world signal from the Obsidian Git plugin, which uses system Git on desktop and isomorphic-git on mobile. The mobile (isomorphic-git) mode has no SSH, limited repository size because of memory limits, no rebase and no submodules, and can "crash on clone/pull" or "run indefinitely". The author "would not recommend using this plugin on mobile". — [obsidian-git README](https://github.com/Vinzent03/obsidian-git)

**simple-git (wrapper around system Git)**
- "Requires git to be installed and that it can be called using the command `git`" (or a `customBinary`/`binary` path). It spawns child processes and offers abort/timeout plugins and progress events. Safety options `strict` and `unsafe.recommended` are off by default in v4; `unsafe.recommended` becomes the default in v5. — [simple-git README](https://github.com/steveukx/git-js)

**nodegit (libgit2 bindings)**
- v0.28.0-alpha.29 (2025-02-11) added building on Electron 34+. An Electron 35 build failure with alpha.32 was reported (since closed). There is an open issue asking "Is this project actively maintained?". — [ecosyste.ms nodegit issues](https://issues.ecosyste.ms/hosts/GitHub/repositories/nodegit%2Fnodegit/issues). Snyk rates maintenance as INACTIVE (no npm release in 12 months); a separate fork, `@figma/nodegit`, is rated healthy. — [Snyk nodegit](https://snyk.io/advisor/npm-package/nodegit); [Snyk @figma/nodegit](https://snyk.io/advisor/npm-package/@figma/nodegit)

**MinGit (bundle Git for Windows yourself)**
- MinGit is an "intentionally minimal, non-interactive distribution of Git for Windows" aimed at third-party applications. It drops Perl and Tcl/Tk, has limited support for aliases and hooks, and is available for x64, ARM64 and x86. It is also on NuGet as `Git-Windows-Minimal` (2.56.1 listed). — [MinGit page](https://gitforwindows.org/mingit); [Git for Windows wiki: MinGit](https://github.com/git-for-windows/git/wiki/MinGit); [NuGet](https://feed.nuget.org/packages/Git-Windows-Minimal)

**Octokit and proxies (relevant whichever engine is chosen)**
- Octokit.js "does not make use of the standard proxy server environment variables". To use a proxy you pass a custom `request.fetch` with an undici `ProxyAgent` dispatcher. Octokit requires Node 18 or later. — [octokit.js README](https://github.com/octokit/octokit.js)

### Inferences

**Engine comparison (synthesized from the findings above)**

| Option | Install burden for users | Windows TLS inspection | Proxy | LFS | Maintenance (Dec 2026) | Verdict |
|---|---|---|---|---|---|---|
| dugite (bundled Git + LFS + GCM) | None (ships inside the app installer) | SChannel + Windows cert store (as in GitHub Desktop) | Via env vars from Electron `resolveProxy` (Desktop pattern); no authenticated proxies | Yes (3.8.x) | Active, tracks Git releases | **Recommended for any local-clone mode** |
| MinGit hand-bundled | None | Same Git for Windows/SChannel behavior | Same as above | Must add git-lfs yourself | Git for Windows ships MinGit per release | Only if you need control dugite doesn't give; dugite already packages this work |
| isomorphic-git | None | Depends on your Node HTTP client, not the OS stack | Bring your own HTTP client/agent | No (community helpers only) | Very active, but 2 volunteer maintainers | Fallback or lightweight reads; risky for large repos and PDFs |
| simple-git | **Requires system Git**, the failure mode the users already hit | Depends on the installed Git | Depends on the installed Git config | Depends on the installed git-lfs | Maintained (v4) | Not recommended for this audience |
| nodegit / libgit2 | Native module rebuilt per Electron version | libgit2 lacks Git for Windows options such as `schannelCheckRevoke` | libgit2-specific | No native LFS | Stagnant signals | Avoid |

**Proposed integration stack (synthesis, Q1–Q3)**
1. **API-first core.** For the main "propose a change" path, use only the GitHub REST/GraphQL API (Octokit), so most users never need a local Git, a Git proxy configuration or a clone (see Q3).
2. **Run API traffic through Electron's Chromium network stack** (Electron's `net` module / `net.fetch` plugged into Octokit's `request.fetch`). GitHub Desktop documents that this stack picks up the system proxy automatically. That it also handles PAC and the OS certificate trust used by TLS inspection is an inference that should be tested on a corporate machine. Use the undici `ProxyAgent` route only as a fallback.
3. **Optional local-clone mode** (for power users, offline work or large batches) on **dugite**. Copy GitHub Desktop's `resolveProxy` → env-var pattern. Keep SChannel on Windows and rely on the corporate root CA already present in the Windows store. If revocation errors appear, show the `schannelCheckRevoke` toggle only after the error, as Desktop does. Never ship `http.sslVerify=false`.
4. Pin the dugite version and re-test on each upgrade (e.g., the `mingw64` → `ucrt64` path change in v3.3.0). Because dugite v3 "uses the system Git config", detect and neutralize harmful inherited settings such as a stale `http.sslCAInfo` in `C:\ProgramData\Git\config`.
5. Do not use simple-git, nodegit or isomorphic-git as the primary engine for this audience.

### Gaps
- The dugite README does not document how GitHub Desktop injects credentials into Git (askpass vs credential helper). This was not researched further.
- Whether `best-effort` is still the default `http.schannelCheckRevoke` value in Git for Windows 2.56 was not verified.
- Proxy authentication schemes (NTLM/Kerberos/Negotiate) for libcurl (`http.proxyAuthMethod`) and for Chromium were not researched. GitHub Desktop explicitly does not support authenticated proxies, and Git LFS supports only Basic/no auth. **If the corporate proxy requires NTLM/Kerberos, this is a material risk for the local-clone mode** and a further argument for API-only through the Chromium stack. That Chromium handles integrated proxy authentication is unverified here.
- No 2026 performance benchmarks comparing isomorphic-git with native Git were found.
- Whether Node's built-in fetch/undici in Electron's main process trusts the OS certificate store by default was not verified.

---

## Q2. Authentication: OAuth device flow vs GitHub App user-to-server tokens vs fine-grained PATs vs Git Credential Manager; secure token storage; SAML SSO; GHES and GHE.com custom hostnames

### Takeaway
Register a **GitHub App** on every host the app must support (github.com, each GHES instance, and inside the GHE.com tenant). Have users sign in with the **device flow** to get **user access tokens**. GitHub's docs say desktop applications "should use the device flow"; it needs no client secret, and the tokens expire (8 h access, 6-month refresh). New github.com apps registered from 5 January 2027 will only support expiring tokens. Store the tokens with Electron's **async `safeStorage`** API (the sync API is deprecated and removed in Electron 46). Avoid PATs for non-developers: they are created by hand, may need org approval, and need explicit SSO authorization. Use GCM only as a fallback for the local-Git path.

### Cited Findings

**GitHub App user access tokens and the device flow**
- The device flow must be enabled in the app settings. The docs state that "CLI tools, simple Raspberry Pis, and desktop applications should use the device flow". The flow is `POST https://github.com/login/device/code` with `client_id`, which returns a `device_code`, an 8-character `user_code` (e.g., `WDJB-MJHT`), `verification_uri` `https://github.com/login/device`, `expires_in` (default 900 s) and `interval` (default 5 s). The app then polls `POST /login/oauth/access_token` with `grant_type=urn:ietf:params:oauth:grant-type:device_code`; a `slow_down` error adds 5 s. Polling **does not use `client_secret`**. Errors include `authorization_pending`, `slow_down`, `expired_token`, `access_denied` and `device_flow_disabled`. — [GitHub Docs: generating a user access token for a GitHub App](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)
- The web application flow supports PKCE (`S256` only), but the code exchange still lists **`client_secret` as required**. The docs say browser-based apps "should use the web application flow". — [same page](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)
- Token lifetimes: access token **8 hours** (`expires_in` 28800); refresh token **6 months** (15897600 s). `bad_refresh_token` means the flow must be restarted. "GitHub strongly encourages" expiring tokens, and "Starting January 5, 2027, newly registered apps on GitHub.com will only support expiring tokens." — [same page](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)
- "A GitHub App user access token only has permissions that both the user and the app have." Accessible repositories can be listed with `GET /user/installations` and `GET /user/installations/{id}/repositories`. If a user authorizes and still cannot see an SSO-protected organization's resources, they should "start an active SAML session for their organization before reauthorizing". If a user revokes the app, it receives a `github_app_authorization` webhook and further calls return `401`. — [same page](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)
- Octokit.js supports `authStrategy` options, including GitHub App installation auth (`createAppAuth`) and an OAuth device-flow example (`createToken` with an `onVerification` callback). For GHES, set `baseUrl` to `https://HOST/api/v3`. — [octokit.js README](https://github.com/octokit/octokit.js)

**SAML SSO and Enterprise Managed Users**
- "You must have an active SSO session each time you authorize an OAuth app or GitHub App". After SSO is enforced, previously authorized apps must be reauthorized. PATs and SSH keys need **explicit authorization** for each SSO organization. The SAML login period defaults to 24 h unless the IdP sets otherwise. EMU members use enterprise-provisioned accounts. — [GitHub Docs: about authentication with SAML SSO](https://docs.github.com/en/enterprise-cloud@latest/authentication/authenticating-with-single-sign-on/about-authentication-with-single-sign-on)

**Fine-grained PATs**
- Fine-grained PATs became generally available on **18 March 2025**. They are enabled by default for organizations, and the **PAT approval flow is enabled by default**. — [GitHub changelog](https://github.blog/changelog/2025-03-18-fine-grained-pats-are-now-generally-available/)
- Only fine-grained PATs, not classic PATs, go through org approval. Organizations can restrict classic PATs, and enterprise-level PAT policies cannot be overridden by organizations. — [GHES docs: managing PAT requests](https://docs.github.com/en/enterprise-server@3.20/organizations/managing-programmatic-access-to-your-organization/managing-requests-for-personal-access-tokens-in-your-organization); [GHES docs: enforcing PAT policies](https://docs.github.com/en/enterprise-server@3.17/admin/enforcing-policies/enforcing-policies-for-your-enterprise/enforcing-policies-for-personal-access-tokens-in-your-enterprise)

**GitHub Enterprise Server and GHE.com (Enterprise Cloud with data residency)**
- GHES device flow: it must be enabled in the app's settings; users enter the code at `http(s)://HOSTNAME/login/device` and the app polls `http(s)://HOSTNAME/login/oauth/access_token`. Older GHES docs called the device flow a public beta. — [GHES 3.17 docs: authorizing OAuth apps](https://docs.github.com/en/enterprise-server@3.17/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)
- GitHub Desktop on GHES: "Sign Into GitHub Enterprise" → enter the instance URL → "Continue With Browser"; username/password sign-in is not supported, and the token is kept in the system keychain. — [GHES 3.22 docs: authenticating in GitHub Desktop](https://docs.github.com/en/enterprise-server@3.22/desktop/installing-and-authenticating-to-github-desktop/authenticating-to-github-in-github-desktop)
- GHES release cadence: GHES 3.20 became GA on 17 March 2026 — [GitHub changelog](https://github.blog/changelog/2026-03-17-github-enterprise-server-3-20-is-now-generally-available). Docs exist up to `enterprise-server@3.23` — [GHES 3.23 GraphQL pulls reference](https://docs.github.com/en/enterprise-server@3.23/graphql/reference/pulls).
- GHE.com: each enterprise gets a dedicated `SUBDOMAIN.ghe.com`. REST and GraphQL integrators "must send requests to your enterprise's dedicated URL on GHE.com" (the docs' examples use `https://api.SUBDOMAIN.ghe.com/...`). **All API requests must be authenticated**, even endpoints that are anonymous on github.com. EMU is the only identity model. Marketplace is unavailable, and some actions hard-code `api.github.com` and break. — [GitHub Docs: GHE.com feature overview](https://docs.github.com/en/enterprise-cloud@latest/admin/data-residency/feature-overview-for-github-enterprise-cloud-with-data-residency)
- Third-party integration guides (secondary sources) report that GHE.com tenants require registering your own OAuth app **directly on the tenant**, and that a GitHub App is tied to one tenant. — [Apideck GHE.com guide](https://developers.apideck.com/apis/issue-tracking/github-enterprise-cloud/connection); [Base44 docs](https://docs.base44.com/Enterprise/github-enterprise-cloud)

**Rate-limit advantage of an Enterprise-owned GitHub App**
- User tokens get 5,000 requests/hour by default. A GitHub App owned by an Enterprise Cloud organization gets **15,000/hour** on a user's behalf. — [GitHub Docs: REST rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)

**Token storage (Electron safeStorage)**
- The **synchronous `safeStorage` API is deprecated and "will be removed in Electron 46"**. Use `encryptStringAsync` / `decryptStringAsync` (which returns `shouldReEncrypt` for key rotation) and `isAsyncEncryptionAvailable`. — [Electron safeStorage docs](https://www.electronjs.org/docs/latest/api/safe-storage)
- Protection by OS: on **Windows (DPAPI)**, data is protected from other users but **not from other apps running as the same user**. On **macOS**, the Keychain prevents other apps from loading the keys without user override (code signing recommended). On **Linux**, if no secret store is present, the backend is `basic_text`, meaning data is "encrypted via hardcoded plaintext password". — [Electron safeStorage docs](https://www.electronjs.org/docs/latest/api/safe-storage)

**Git Credential Manager**
- dugite-native bundles GCM 2.9.1 (Nov 2026 release). — [dugite-native releases](https://github.com/desktop/dugite-native/releases). GCM's network configuration follows Git's (`http.proxy`, env vars, OS trust store). — [GCM netconfig.md](https://github.com/git-ecosystem/git-credential-manager/blob/main/docs/netconfig.md)

### Inferences
- **Recommended authentication design**:
  - **Registration and permissions.** Register one GitHub App per host (github.com, each GHES instance, and inside the GHE.com tenant) and enable the device flow. Request only the permissions the workflow needs (roughly: Contents read/write, Pull requests read/write, Issues read/write, Checks read, Metadata read). Have org admins install it **only on the knowledge repository**.
  - **Effective access.** Because user-token permissions are the intersection of the app's and the user's, a user can never do more through the app than they could on github.com. Every commit and PR stays attributed to the person, not a bot.
  - **Sign-in UX.** Show the 8-character code, copy it to the clipboard, and open `verification_uri` in the user's default browser. That browser normally already has the corporate SSO session, which satisfies the "active SAML session" requirement.
- **Why not a web flow + PKCE?** The token exchange still requires `client_secret`, which cannot be kept secret inside a distributed desktop binary. The device flow avoids this.
- **Why not PATs?** A fine-grained PAT requires users to pick a repository, permissions and an expiry. It may then wait for org approval and needs SSO authorization. These are exactly the friction points the users struggled with. Keep PAT entry only as an admin or diagnostic fallback.
- **Token handling.** Keep tokens in the main process only, encrypted with async `safeStorage`; never expose them to the renderer. Refresh silently with the refresh token. On `bad_refresh_token` or a 401, restart the device flow. On Linux, warn if the backend is `basic_text`. Document that DPAPI does not isolate same-user processes.
- **Multi-host configuration.** Store a host profile: github.com → `api.github.com`; GHES → `https://HOST/api/v3`; GHE.com → `api.SUBDOMAIN.ghe.com`. Store the app `client_id` per host. Enterprise admins can pre-provision this through managed configuration so users never type a hostname.

### Gaps
- No official GitHub doc was found on GitHub App vs OAuth app registration on GHE.com; the "register on the tenant" claim comes from secondary sources.
- Organization "OAuth app access restrictions" and how they compare with GitHub App installation approval were not researched.
- Whether every GHES version in use supports GitHub App device flow plus expiring user tokens was not verified. Older GHES docs labeled the device flow "public beta".
- The GraphQL endpoint path on GHES (commonly `/api/graphql`) was not verified in this session.
- How to pass a GitHub App user token to Git over HTTPS (username convention, credential helper vs askpass) was not verified.

---

## Q3. GitHub API via Octokit: branches, multi-file commits without a local clone, PRs with templates, check runs, labels, CODEOWNERS review requests, rate limits. When is an API-only approach better, and what are its limits?

### Takeaway
The whole contribution loop can run through the API with no clone:
- read the default branch's head;
- create a branch ref;
- commit many files atomically with GraphQL **`createCommitOnBranch`**, which is signed and "Verified" by GitHub and uses `expectedHeadOid` for optimistic concurrency;
- open a PR, with the body built by the app from the repository's PR template (the API does not apply templates);
- let **CODEOWNERS** auto-request reviewers;
- read **check runs** to show validation status;
- revert a merged PR with **`revertPullRequest`**.

API-only is the better default for non-developers making text changes: no Git install, no Git proxy configuration, no clone, and no chance of starting from the wrong branch. Its limits are large binaries and LFS, the secondary rate limits on content creation, offline work, and resolving complex conflicts.

### Cited Findings
- `createCommitOnBranch` "appends a commit to the given branch as the authenticated user". Inputs: `branch` (a `CommittableBranch`, either a node ID or `repositoryNameWithOwner` + `branchName`; it "must be a branch"), **`expectedHeadOid` (required)**, `message` (headline and optional body) and `fileChanges` (additions and deletions). It **cannot set the author or committer**; for that, "use the Git Database REST API instead". Commits are "automatically signed by GitHub if supported" and shown as verified. — [GitHub GraphQL reference: commits](https://docs.github.com/en/graphql/reference/commits)
- A GitHub-staff example shows `fileChanges.additions[].contents` base64-encoded. A stale `expectedHeadOid` returns a **`STALE_DATA` error inside an HTTP 200** response ("Expected branch to point to ... Pull and try again"). — [createCommitOnBranch demo gist](https://gist.github.com/brasic/964dfc371d524a09d602745ae3b238ff)
- Git Database REST API flow: get the commit → get its tree → create blob(s) → create a new tree pointing to the new blobs → create a commit with the old commit as parent → update the branch ref. The API returns **409** for empty repositories; initialize them with the contents endpoint first. — [GitHub Docs: using the REST API to interact with your Git database](https://docs.github.com/en/rest/guides/using-the-rest-api-to-interact-with-your-git-database)
- **Test merge commits** for PRs are created when a PR is viewed in the UI or fetched, created or edited through REST. To get an up-to-date one, call `GET /repos/{owner}/{repo}/pulls/{n}` and poll until `mergeable` is `true` or `false`. `merge` refs "become outdated without warning". — [same guide](https://docs.github.com/en/rest/guides/using-the-rest-api-to-interact-with-your-git-database)
- **PR templates are not applied** when PRs are created programmatically. The UI or CLI fills the template before submission; several tools that create PRs directly (Codex Cloud, Harness) skip the template, and `gh pr create` passes it explicitly. — [openai/codex issue #6750](https://github.com/openai/codex/issues/6750); [Harness feature request](https://ideas.harness.io/feature-request/p/honor-github-pull-request-templates-when-creating-prs-from-harness). This is an inference from third-party reports; no GitHub doc stating it was found.
- **CODEOWNERS**: owners are "automatically requested for review when someone opens a pull request that modifies code that they own", but **not for draft PRs** until they are marked ready. Owners need write permission. The file lives in `.github/`, the root or `docs/` (first found wins), must be **on the base branch**, and must be under 3 MB. With "Require review from Code Owners", approval from any one listed owner is enough. — [GitHub Docs: about code owners](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)
- **Check runs**: `List check runs for a Git reference` takes a SHA, branch or tag, supports `check_name`, `status` and `filter=latest|all`, and returns only the 1,000 most recent check suites. OAuth apps and classic PATs need `repo` scope for private repos. **Creating check runs is "only available to GitHub Apps"**; OAuth apps and users can only read them. — [GitHub Docs: check runs REST API](https://docs.github.com/en/rest/checks/runs)
- **Revert via API**: the GraphQL `revertPullRequest` mutation creates a new PR that reverts a merged PR (announced 27 Jan 2023). — [GitHub changelog](https://github.blog/changelog/2023-01-27-api-for-reverting-a-pull-request/); [GraphQL pulls reference](https://docs.github.com/en/graphql/reference/pulls)
- **Rate limits** — all from [GitHub Docs: REST rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api):
  - **Primary:** 5,000/h per user token (15,000/h for an app owned by an Enterprise Cloud org); installation tokens from 5,000 up to 12,500/h (15,000 on GHEC); `GITHUB_TOKEN` 1,000/h per repo (15,000 on GHEC).
  - **Secondary:** at most 100 concurrent requests; 900 points/min for REST and 2,000 for GraphQL; a mutation costs 5 points.
  - **Content creation:** "generally no more than **80 content-generating requests per minute and 500 per hour**".
  - **Handling:** honor `retry-after` and `x-ratelimit-reset`; otherwise wait at least 60 s and back off exponentially.
- Octokit's throttling plugin retries once by default on primary or secondary rate limits, and a retry plugin is included. GraphQL returns at most 100 items per page (`octokit.graphql.paginate`). — [octokit.js README](https://github.com/octokit/octokit.js)
- File size thresholds: Git warns at 50 MiB, **GitHub blocks files over 100 MiB**, browser uploads are capped at **25 MiB**, and repositories should ideally stay under 1 GB (under 5 GB strongly recommended). — [GitHub Docs: about large files](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github)
- Issue forms' `labels` only apply labels that already exist in the repository. — [GitHub Docs: issue forms syntax](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms)

### Inferences
- **Recommended API call sequence for a "proposal"**:
  1. Read the repository's `default_branch` and its head SHA, so the app never trusts a user-chosen or old branch. This directly removes the "old vs new branch" confusion.
  2. Create the branch ref `proposals/<user>/<slug>` from that SHA (REST git refs).
  3. Commit all changed Markdown files in **one** `createCommitOnBranch` call. On `STALE_DATA`, re-read the head, rebase the edits in memory, and retry.
  4. Open the PR **as a draft**, with the body pre-filled from `.github/pull_request_template.md` (read through the contents API) plus app-generated metadata (changed entries, validator summary).
  5. Add labels.
  6. On "Submit for review", mark the PR ready; this triggers CODEOWNERS requests.
  7. Poll check runs on the head SHA, or listen for webhooks if there is a backend. Show the validator results in plain language.
  8. Expose "Undo publication" through `revertPullRequest`.
- **Choose API-only when**: changes are text or Markdown (plus small attachments), users are non-developers on locked-down Windows machines, the proxy is hard to configure for Git, and you want signed commits attributed to the user.
- **Choose a local clone (dugite) when**: offline editing, very large batches (hundreds of files, or many commits near the 80/min secondary limit), large binaries or LFS, or complex conflict resolution are needed.
- **Hybrid.** API by default, plus an "advanced: work locally" mode on dugite for maintainers. Both modes must run the same validator.
- **Conflicts in API mode.** Most conflicts go away if contributors never touch shared generated files (Q4). For a real conflict on the same Markdown entry, the app can show both versions and let the user pick, then commit the result on top of the current base, which is easy because the app holds full file contents.
- Base64 encoding inflates payloads by about 33%, so even modest PDFs make heavy GraphQL requests. Another reason to keep PDFs out of the API commit path (Q6).

### Gaps
- No documented size or file-count limits for `createCommitOnBranch` or Git Database blobs were found. Payload limits should be tested empirically on the target host (github.com, GHES, GHE.com).
- Whether `createCommitOnBranch` can write Git LFS objects (uploading through the LFS batch API, then committing pointer files) was not verified.
- The REST "create a reference" endpoint and GraphQL `statusCheckRollup` were not fetched in this session. Both are standard, but the details are not cited here.
- Whether `createCommitOnBranch` commits are signed and verified on GHES and GHE.com in the same way as on github.com was not verified.

---

## Q4. Safe-publishing patterns when `main` is production (rulesets, required checks, previews, merge queues, revert PRs, tags/releases, staging branches/forks, previewing the merged state) and handling auto-generated files that constantly conflict

### Takeaway
Build defense in depth around `main`:
- a **branch ruleset** requiring PRs, approvals (including code owners and last-push approval), dismissal of stale approvals, resolved conversations, squash/linear history and no force-push or deletion;
- a **strict required status check** that runs the same validator as the desktop app (pinned to the GitHub Actions app as its source);
- a **merge queue** where available, so the combined state is tested against the latest `main`;
- **push rulesets** that block wrong paths, extensions and oversized files;
- a **preview built from the PR's merge commit**;
- **immutable releases/tags** as publication records;
- **revert PRs** as the standard, auditable "cancellation".

Contributors should never edit generated files. Generate the index and changelog in CI, or after merge by a single bot writer, and collect changelog entries as **one fragment file per contribution**. Custom merge drivers do not help, because hosting platforms' server-side merges do not run them.

### Cited Findings

**Rulesets (branch/tag and push)** — all from [GitHub Docs: available rules for rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets) unless noted:
- **Branch restrictions:** restrict creations, updates and deletions (deletion restriction is on by default); block force pushes (on by default); require linear history (squash or rebase only); require deployments to succeed.
- **Signed commits:** "Require signed commits", with the caveat that **unsigned commits on a head branch can block the merge even if the final squash commit would be signed**.
- **Pull request rules:** require a PR; number of approvals; dismiss stale approvals on new pushes; require code owner review; **last-push approval** (approval must come from someone other than the last pusher); conversation resolution; allowed merge methods.
- **Required reviewer teams:** up to 15 teams with 0–10 approvals each, each scoped to file patterns (not available on user-owned repos).
- **Status checks:** **strict** mode (branch must be up to date, the default) or loose. A check can be pinned to a **specific GitHub App source** instead of "any source".
- **Push rulesets** (private/internal repos and their forks): **restrict file paths** (fnmatch, 200 entries), restrict file path length, **restrict file extensions**, **restrict file size**. Bypass applies across the fork network.
- **Bypass list:** roles, teams or GitHub Apps.
- Further optional gates: secret scanning, code scanning, code quality, license and coverage rules (some in public preview).

**Merge queue**
- FIFO. Each queued PR is tested on a temporary branch (`gh-readonly-queue/{base}`) that combines the latest base with the PRs ahead of it. **Actions workflows must trigger on `merge_group`** or the required check never reports.
- Settings: merge method; build concurrency 1–100; "only merge non-failing PRs"; status-check timeout; min/max group size.
- PRs are removed from the queue on check failure, conflict or timeout, and the queue rebuilds. It cannot be combined with wildcard (`*`) branch-protection patterns.
- — [GitHub Docs: managing a merge queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue)
- **Availability:** public org-owned repositories, and **private repositories owned by organizations on GitHub Enterprise Cloud** — [GHEC docs: merging with a merge queue](https://docs.github.com/en/enterprise-cloud@latest/pull-requests/how-tos/merge-and-close-pull-requests/merging-a-pull-request-with-a-merge-queue). Any organization-owned repository on GHES (docs for 3.14 through 3.19 say so) — [GHES 3.19 docs](https://docs.github.com/en/enterprise-server@3.19/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue). GA changelog: [2023-07-12](https://github.blog/changelog/2023-07-12-pull-request-merge-queue-is-now-generally-available/).

**Previewing the merged result**
- The REST API creates a **test merge commit** when a PR is fetched, created or edited. Poll `mergeable`; merge refs go stale silently. — [GitHub Docs: Git database guide](https://docs.github.com/en/rest/guides/using-the-rest-api-to-interact-with-your-git-database)
- `pull_request` workflows run on `refs/pull/N/merge`, and `GITHUB_SHA` is the **merge commit** of the PR head into the base. Use `github.event.pull_request.head.sha` for the PR's own head commit. — [GitHub community discussion #26325](https://www.GitHub.com/orgs/community/discussions/26325); [Baeldung](https://www.baeldung.com/ops/github-actions-commit-sha) (community and secondary sources)
- Example of a preview pattern in another product: GitBook adds a status with a unique **preview URL** to PRs against a Git Sync branch; previews are not available for sites behind authenticated access. — [GitBook: GitHub pull request preview](https://gitbook.com/docs/getting-started/git-sync/github-pull-request-preview)
- **Git LFS cannot be used with GitHub Pages sites**, which matters if previews are published on Pages. — [GitHub Docs: about Git LFS](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage)

**Rollback: revert PRs, tags and immutable releases**
- The "Revert" button on a merged PR "creates a new pull request that reverts the original merge commit". It requires write permission; if the revert conflicts, you may need to revert individual commits. — [GitHub Docs: reverting a pull request](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/incorporating-changes-from-a-pull-request/reverting-a-pull-request). An API equivalent exists: `revertPullRequest`. — [changelog](https://github.blog/changelog/2023-01-27-api-for-reverting-a-pull-request/)
- **Immutable releases** became GA on **28 Oct 2025**. The assets and Git tag "cannot be changed after publication"; tags can't be deleted or moved; releases get **signed attestations**; tags stay reserved even if the repository is recreated. Create the release as a draft, attach the assets, then publish. — [GitHub changelog](https://github.blog/changelog/2025-10-28-immutable-releases-are-now-generally-available/); [GitHub Docs: immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases). Release attestations are not yet supported on GHES, per search-result summaries of the same docs.

**Bot commits after merge**
- Events triggered by `GITHUB_TOKEN` (other than `workflow_dispatch`/`repository_dispatch`) **do not start new workflow runs**. Use a GitHub App installation token or a PAT when downstream workflows must fire. — [GitHub Docs: GITHUB_TOKEN](https://docs.github.com/en/actions/concepts/security/github_token)
- Community reports conflict on whether a GitHub App in the ruleset bypass list can push directly to a branch that requires PRs; at least one report says an App in `bypass_actors` still failed. — [GitHub community discussion #136531](https://github.com/orgs/community/discussions/136531) (unofficial)

**Generated files and merge strategies**
- **Changelog fragments**: towncrier-style projects keep "independent files for each pull request -- called news fragments -- instead of one monolithic changelog file" and compile them at release time to avoid conflicts. Used by Twisted, pytest and pip, among others. — [PyInstaller docs: changelog entries](https://pyinstaller.org/en/stable/development/changelog-entries.html); [pytest-dev proposal (2017)](https://www.python.org/pipermail/pytest-dev/2017-March/004043.html)
- **Custom merge drivers** are "invoked only in the case of a non-trivial merge conflict", so they are not a reliable way to keep files out of merges — [Praqma git-merge-driver](https://github.com/Praqma/git-merge-driver). Server-side merges generally ignore them: GitLab says "custom merge drivers are not supported on GitLab.com" — [GitLab docs: git attributes](https://docs.gitlab.com/user/project/repository/files/git_attributes). Bitbucket Server computes PR conflicts without applying the driver — [Atlassian BSERV-4566](https://jira.atlassian.com/browse/BSERV-4566). No GitHub-specific statement was found.

### Inferences

**Proposed safe-publishing workflow (synthesis)**
1. **Single source of truth for validation.** Package the validator (schema/front-matter checks, link checks, index-consistency checks, PDF hash/existence checks) as a versioned library. The desktop app runs it before submitting, and a GitHub Actions workflow runs the identical version on `pull_request` **and** `merge_group`. Make that job a **required status check pinned to the GitHub Actions app as source**, in **strict** mode.
2. **Ruleset on `main`** (also target the default branch symbolically):
   - require a PR with ≥1 approval;
   - require code-owner review, with CODEOWNERS listing the curators per area;
   - dismiss stale approvals and require last-push approval, so nobody approves their own final edit;
   - require conversation resolution;
   - squash merge only plus linear history;
   - block force pushes and deletions.
   Consider "require signed commits" **only if** all commits come from `createCommitOnBranch` or another signing path; local dugite commits would be unsigned and block merges.
3. **Branch hygiene, to fix the old/new branch confusion:**
   - a ruleset on `refs/heads/*` (excluding `main` and `proposals/**`) that **restricts creations**, so the app's naming convention is the only path;
   - a tag/branch ruleset that protects or archives the legacy branch;
   - in the app, always base work on `default_branch` from the API and never show raw branch lists.
   - Also enable the repository setting that deletes head branches automatically after merge (setting not verified in this session).
4. **Push rulesets** (private/internal repos):
   - restrict the generated files' paths, so only the bot (bypass) can change the index and changelog;
   - restrict extensions in content folders (e.g., no `.pdf` outside a designated folder);
   - set a max file size below GitHub's 100 MiB hard block.
5. **Preview before merge.** The CI job builds the publication artifact from the **merge commit** (`refs/pull/N/merge`, i.e., the PR applied on top of the current `main`). It posts a human-readable "what will change after publication" summary (entries added, changed and removed, plus the regenerated index diff) as a check-run summary or PR comment, and optionally a rendered preview. The desktop app shows the same summary. This is the substitute for the missing staging environment.
6. **Merge queue** (if the repository is an org repo on GHEC or GHES):
   - re-validates each PR against `main` plus the PRs queued ahead of it, which removes "green PR, red main" races when several proposals are approved together;
   - build concurrency can be small, since validation is cheap.
   - Without a merge queue, strict "up to date" checks give a similar guarantee at the cost of manual "update branch" clicks; the app can call the update-branch API (not verified here).
7. **Publication record.** After each merge, or as a batch (e.g., daily), a workflow creates an **immutable release/tag** (e.g., `pub-2026-12-12.1`). The release notes come from the aggregated changelog fragments, and the release can carry the publication's PDF assets (Q6). This gives auditable, unmovable rollback points.
8. **Cancellation = revert PR.** "Undo publication" in the app calls `revertPullRequest`. The revert goes through the same checks and approvals and is linked to the original PR and release. It is a fast, auditable technical mechanism that can be referenced by, or replace (if governance agrees), the current formal cancellation request.
9. **Forks or a staging branch?**
   - A long-lived `staging` branch adds a second merge step and its own drift and conflicts. For a single knowledge repository, merge-commit previews plus a merge queue give the main benefit (testing the combined state) without it.
   - Forks (Decap "open authoring"-style, Q5) are only worth it if some contributors must not have write access. Note that push rulesets and CODEOWNERS behave differently for forks.

**Generated index and changelog: strategies, best first**
1. **Don't commit them.** Generate the index at build time or read time from front matter; CI validates that it can be generated. No conflicts are possible.
2. **If they must be in the repository, have a single writer after merge.** A post-merge workflow running as a GitHub App (installation token, so downstream workflows still trigger) regenerates the index and changelog on `main`. It either pushes directly using a ruleset bypass (test this; community reports conflict) or opens a bot PR with auto-merge. Contributors are blocked from touching those paths by a push ruleset.
3. **Changelog as fragments.** Each proposal adds `changes/<proposal-id>.md` (unique name, so it never conflicts). The bot compiles the fragments into the changelog and release notes at publication time, in towncrier style.
4. **`merge=union` / custom merge drivers: not recommended.** Custom drivers are not run by server-side PR merges on hosting platforms, and GitHub's handling of the built-in `union` driver is unverified. Union merges of an index can also silently produce duplicates or misordering.
5. **Do not try to regenerate inside the merge queue.** The queue tests a temporary branch but does not merge new changes into it (inference from how the queue works).

### Gaps
- No source was found on whether GitHub's server-side PR merge honors `.gitattributes` `merge=union`.
- Which ruleset features (push rulesets, required reviewer teams, merge queue) are available on the specific GHES version or plan in use was not verified. Push rulesets apply to private/internal repos only.
- How reliably a GitHub App bypass works on a "require pull request" ruleset is unclear (conflicting community reports). It must be tested.
- Private preview hosting (e.g., GitHub Pages access control on GHEC, or an internal static host) was not researched.
- The REST "update a pull request branch" endpoint was not verified in this session.

---

## Q5. How do existing tools hide Git from documentation writers, and which UX patterns work?

### Takeaway
Tools that work well for writers model **content workflow states**, not Git objects:
- Decap CMS: cards in **Draft → In review → Ready**, each backed by a branch and PR; "Publish" merges.
- GitBook: **change requests** with merge rules; if `main` is protected, Git Sync falls back to opening a PR.
- TinaCMS: an editorial workflow that creates branches and PRs without the editor touching GitHub.
- Keystatic: a branch dropdown restricted by a `branchPrefix`.
- Mintlify: creates a PR when review is required.
- Document360 (not Git-based): custom review statuses that can be **read-only**.

Obsidian Git shows the opposite pattern: blind auto commit-and-sync is risky for non-technical users.

### Cited Findings
- **Decap CMS editorial workflow** (`publish_mode: editorial_workflow`): entries carry Draft / In review / Ready badges. Saving a draft commits to a branch `cms/collectionName/entrySlug` and **opens a PR**; further edits add commits; **"approving and publishing merges the pull request and deletes the branch"**. An optional `squash_merges: true` setting is available on GitHub. Supported backends: GitHub, GitLab, Bitbucket, Azure, Forgejo, Git Gateway. — [Decap CMS: editorial workflows](https://decapcms.org/docs/editorial-workflows/)
- **Decap Open Authoring** (users without write access): the CMS forks the repository for the user. Their card has two columns, "Draft" and "Ready to Review"; moving it to Ready opens a PR, and a maintainer merges it on GitHub. These users "cannot publish entries through the CMS". Private repos need `auth_scope: repo` and read access. — [Decap CMS: open authoring](https://decapcms.org/docs/open-authoring/)
- **GitBook**:
  - Git Sync is bi-directional with GitHub and GitLab; spaces up to 7,500 pages can be imported; Enterprise customers can allowlist 5 outbound IPs; credentials are tied to the member who connected them. — [GitBook: Git Sync](https://gitbook.com/docs/getting-started/git-sync)
  - A **change request** is a branch-like copy that is edited, reviewed and merged under optional merge rules. A merge "can't be undone"; to revert, you open a new change request. — [GitBook: change requests](https://gitbook.com/docs/collaborate/change-requests)
  - A merged change request is exported as a commit `GITBOOK-<num>: subject`. If the synced branch moved or **branch protection blocks the push, GitBook opens a PR** and tries to merge it automatically. — [GitBook: Git Sync commits](https://gitbook.com/docs/getting-started/git-sync/commits)
  - Sources conflict on whether GitHub PRs sync back as change requests: the help-center FAQ says PRs are *not* synced — [GitBook FAQ](https://gitbook.com/docs/help-center/integrations/existing-integrations/git-sync/does-git-sync-also-sync-pull-requests) — while a best-practices guide implies a branch is created on each side — [GitBook guide](https://gitbook.com/docs/guides/docs-best-practices/make-your-documentation-process-more-collaborative-with-change-requests).
- **TinaCMS editorial workflow**: content is saved on a branch and merged into the protected branch through a GitHub PR. A **draft PR must be marked ready for review** before merge, and media changes on a protected branch also go through branch + PR. — [TinaCMS docs: editorial workflow](https://tina.io/docs/drafts/editorial-workflow/). Editors create branches and PRs "without logging into GitHub", and the workflow continues in the background if the tab is closed. — [Tina blog](https://tina.io/blog/Introducing-Editorial-Workflow-Features-for-your-Team). Plan availability conflicts: the docs say "select paid plans", while marketing and a 2023 post say Business/Enterprise.
- **Keystatic (GitHub mode)**: editors need GitHub accounts with write access. The admin UI shows a branch dropdown, and **`branchPrefix`** limits listed and created branches to a prefix. Setup creates a GitHub App. — [Keystatic docs: GitHub mode (mirror)](https://keystatic.pages.dev/docs/github-mode)
- **Mintlify** web editor: it creates a PR when the repository requires review before merging to the deployment branch, and otherwise commits directly. — [Mintlify docs: publish](https://www.mintlify.com/docs/editor/publish.md)
- **Obsidian Git**: automatic commit-and-sync on a schedule and pull on startup; by default the command "commits all changes, pulls, and pushes". The README warns that conflict resolution and "Discard all changes" can affect notes. — [obsidian-git README](https://github.com/Vinzent03/obsidian-git)
- **Document360** (not Git-based):
  - The workflow designer has the built-in statuses Draft and Published plus custom stages such as Peer review or SME review. **Read-only** is a per-status setting that blocks editing and publishing during that stage. "Quick publish" can bypass the workflow, and marking a review "done" doesn't move the status automatically. — [Document360: workflow designer](https://docs.document360.com/docs/workflow-designer); [Document360: managing workflow status](https://docs.document360.com/docs/managing-workflow-status)
  - No native GitHub sync is documented; a customer request complains that API-doc revision history requires going to the GitHub repository. — [Document360 feedback](https://feedback.document360.com/feature-request/p/api-docs-workflow-improvements)
- **GitHub Desktop** uses browser-based sign-in (including for GHES) — [GHES docs](https://docs.github.com/en/enterprise-server@3.22/desktop/installing-and-authenticating-to-github-desktop/authenticating-to-github-in-github-desktop). It configures proxies automatically — [GitHub blog](https://github.blog/2020-03-25-github-desktop-2-4-introduces-proxy-support-and-issue-creation/). Git LFS "works with GitHub Desktop" — [GitHub Docs: about Git LFS](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage).

### Inferences
- **Vocabulary to use in the app**:
  - "Proposal" (or "change request") instead of branch/PR, with statuses Draft → Submitted for review → Changes requested → Approved → Published (or Withdrawn / Reverted).
  - Mapping to Git:
    - Draft = branch + draft PR;
    - Submitted = PR ready for review, which triggers CODEOWNERS requests;
    - Approved = required reviews satisfied and checks green;
    - Published = merged (through the merge queue);
    - Withdrawn = PR closed and branch deleted;
    - Reverted = revert PR merged.
- **Hide branch names entirely.** Generate them (`proposals/<user>/<id>`), keep them inside a prefix (Keystatic's `branchPrefix` idea, enforced server-side by a creation-restricting ruleset), and always base new proposals on the current `default_branch`.
- **Make publication a reviewer action, never an author action** (the Decap/Tina pattern). Authors "submit"; curators with merge rights "publish". This matches "nothing directly to main".
- **Lock editing during review** (Document360's read-only stage). Once a proposal is submitted, edits create a new revision that dismisses stale approvals, so reviewers always approve what will be published.
- **Show validation in plain language**, and show the same validator result locally and in CI, so "Checks" are understandable rather than a red X.
- **Prefer small, single-topic proposals** and auto-refresh drafts from `main` when the user opens them. This, plus keeping generated files out of contributors' hands (Q4), minimizes conflicts.
- **Avoid Obsidian-Git-style background auto-sync for a production repository.** Every publish should be an explicit, reviewed PR.

### Gaps
- No usability studies or metrics comparing these UX patterns for non-developers were found; the evidence is product documentation.
- TinaCMS plan tiers and GitBook's CR↔PR sync behavior are inconsistent across the vendors' own pages.
- Decap's deploy-preview integration docs were not fetched.
- Document360's GitHub integration capabilities (if any) were not found.

---

## Q6. Storing large binaries (source PDFs) alongside the Markdown: Git LFS vs separate repository vs release assets vs external storage with hash references

### Takeaway
Git LFS works technically with dugite and GitHub Desktop, but it adds:
- **metered billing**: 10 GiB storage + 10 GiB bandwidth on Free/Pro; 250 GiB each on Team/GHEC; data packs removed; Actions downloads count;
- per-file caps of 2–5 GB;
- **proxy restrictions** (Basic or no auth only);
- no support in isomorphic-git or the API-only commit path;
- incompatibility with GitHub Pages.

For immutable source PDFs, **release assets** (≤2 GiB each, up to 1,000 per release, no total size or bandwidth limit, immutable releases GA since Oct 2025) or **external storage referenced by SHA-256 hash** fit an API-first, non-developer workflow better. Plain Git is acceptable only for a small, slowly growing PDF set (each file well under 50 MiB, total repository under ~1 GB).

### Cited Findings
- **LFS billing**: included quota is 10 GiB bandwidth / 10 GiB storage on Free, Pro and Free orgs, and **250 GiB / 250 GiB on Team and Enterprise Cloud**. "Data packs ... have been removed and replaced with metered billing." Downloads count against the repository owner, **including GitHub Actions and archive downloads**. Pushing a changed LFS file adds its full size to storage. Forks count against the parent. With a $0 budget, LFS is blocked until next month; without a payment method, clones receive pointer files only. — [GitHub Docs: about billing for Git LFS](https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-git-large-file-storage/about-billing-for-git-large-file-storage)
- **LFS per-file maximum**: Free/Pro 2 GB, Team 4 GB, Enterprise Cloud 5 GB. Pointer files hold `version`, `oid` and `size`. LFS objects can optionally be included in source archives. **LFS cannot be used with GitHub Pages sites or template repositories.** It works with GitHub Desktop. — [GitHub Docs: about Git LFS](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage)
- **Without LFS**: 50 MiB warning, **100 MiB hard block**, 25 MiB browser upload cap; repositories ideally < 1 GB, strongly recommended < 5 GB. — [GitHub Docs: about large files](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github)
- **Release assets**: each file "must be under 2 GiB"; "Up to 1000 release assets"; "no limit on the total size of a release, nor bandwidth usage"; managing releases requires write permission. — [GitHub Docs: about releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)
- **Immutable releases** (GA 2025-10-28): assets and tag can't be changed after publication, and releases get signed attestations. — [GitHub changelog](https://github.blog/changelog/2025-10-28-immutable-releases-are-now-generally-available/); [GitHub Docs](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases)
- **LFS client and network**: Git LFS supports only proxies with Basic or no authentication and uses Git's CA settings — [git-lfs FAQ](https://sources.debian.org/src/git-lfs/3.7.1-1/docs/man/git-lfs-faq.adoc). GitHub Desktop sets proxy environment variables precisely so that LFS subprocesses inherit them — [Desktop proxies doc](https://github.com/desktop/desktop/blob/development/docs/technical/proxies.md). LFS has its own API rate limit of 3,000 requests/min when authenticated — [REST rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).
- **Engine support**: dugite bundles Git LFS 3.8.x — [dugite releases](https://github.com/desktop/dugite/releases). isomorphic-git has no official LFS support (community helpers only) — [isogit-lfs](https://awesome.ecosyste.ms/projects/github.com%2Friboseinc%2Fisogit-lfs).
- **Push rulesets** can block file extensions, paths and sizes, e.g., to keep PDFs out of the content repository or confined to one folder. — [GitHub Docs: rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)

### Inferences
- **Recommended: keep PDFs out of Git history, and reference them by hash from Markdown.** Store each source PDF as a **release asset** in the same repository or a dedicated "sources" repository (or in approved corporate storage). In the entry's front matter, record `sha256`, `size`, original filename and the asset URL. The CI validator checks that every referenced hash exists and matches; the app downloads, hashes and caches PDFs locally. This works with API-only operation: release-asset upload is a plain HTTPS API call through the Chromium network stack, with no LFS client, no LFS proxy limits and no LFS bandwidth metering.
- Make the PDF release for a publication immutable, so the cited source cannot be silently swapped. This complements the content release/tag from Q4.
- **If LFS is chosen anyway** (e.g., users want PDFs in the clone), require the dugite local mode for anyone handling PDFs. Budget storage and bandwidth: every CI checkout that fetches LFS objects costs bandwidth, so validation jobs should skip LFS smudging (inference). Confirm that the proxy uses Basic or no auth.
- **A separate repository for PDFs** isolates growth and permissions, but adds a second repository to sync and a cross-repository consistency check. It is still simpler than LFS for non-developers if handled entirely through the API.
- **Plain Git for PDFs** is acceptable only if the PDF set stays small: well below 50 MiB per file, and total repository growth compatible with the < 1 GB guidance. Every version of every PDF stays in history forever.

### Gaps
- DVC, git-annex and similar hash-addressed storage tools were not researched.
- LFS storage and quota behavior on **GHES** (self-hosted storage) and **GHE.com** were not researched.
- Whether release-asset uploads (`uploads.github.com` on github.com; host-specific on GHES/GHE.com) pass cleanly through the corporate TLS-inspecting proxy needs a field test.
- Whether release attestations are now supported on GHES as of December 2026 was not verified (search summaries said "not yet").

---

## Q7. In-app feedback: creating GitHub issues from the app with issue forms/templates for improvement requests

### Takeaway
Define the improvement-request **issue form** (YAML in `.github/ISSUE_TEMPLATE/`; issue forms are still labeled "public preview"). The app can then either:
- (a) open the browser at `/issues/new?template=<form>.yml&title=...&<field-id>=...` so GitHub renders the real form, pre-filled (no API write needed, and the user sees what is sent); or
- (b) create the issue through REST/GraphQL with the user's GitHub App token, composing a body that mirrors the form's sections. Labels must already exist, and the user needs permission for any labels or assignees set.

Option (a) is simplest and most transparent. Option (b) allows a fully native, offline-queued experience.

### Cited Findings
- **Issue forms**:
  - Required top-level keys are `name`, `description` and `body`; optional ones are `title`, `labels`, `assignees`, `type` and `projects`. `labels` **only applies labels that already exist**. `projects` uses `OWNER/NUMBER` and requires write permission on the project.
  - Input types include `markdown`, `input`, `textarea`, `dropdown`, `checkboxes` and `upload`, with `validations.required`. Every input has an `id`.
  - Each response "is converted to markdown and added to the issue body". Forms are not supported for PRs.
  - "Issue forms are currently in **public preview** and subject to change."
  - — [GitHub Docs: syntax for issue forms](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms)
- **URL prefill**:
  - `https://github.com/OWNER/REPO/issues/new?` accepts `title`, `body`, `labels` (comma-separated), `milestone`, `assignees`, `projects` (`ORG/NUMBER`) and `template`.
  - **Custom issue-form fields can be pre-filled** by their ids.
  - "You must have the proper permissions for any action to use the equivalent query parameter."
  - An over-long URL returns `414 URI Too Long`; an invalid URL or missing permissions returns `404`.
  - — [GitHub Docs: creating an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/creating-an-issue)
- **GitHub CLI**: `gh issue create` supports `--title`, `--body`, `--label`, `--assignee`, `--project`, `--milestone`, `--type`, `--parent`, `--blocked-by` and `--blocking`, reflecting issue types and sub-issues/dependencies on the platform. — [GitHub Docs: creating an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/creating-an-issue)
- **Precedent**: GitHub Desktop 2.4 introduced issue creation from the app (alongside proxy support). — [GitHub blog](https://github.blog/2020-03-25-github-desktop-2-4-introduces-proxy-support-and-issue-creation/)
- **Rate limits** for creating content: generally ≤ 80 content-generating requests/min and ≤ 500/h. — [GitHub Docs: REST rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)
- GHE.com requires every API request to be authenticated, and API calls must target the enterprise's dedicated host. — [GHE.com feature overview](https://docs.github.com/en/enterprise-cloud@latest/admin/data-residency/feature-overview-for-github-enterprise-cloud-with-data-residency)

### Inferences
- **Single source of truth for the form.** The app reads the issue-form YAML from the repository through the contents API and renders it natively. On submit it either builds the prefill URL (option a) or calls the issues API (option b) with a body that mirrors the form's sections, so issues look identical whichever path is used. Pre-create the labels the form references (e.g., `improvement`, `from-desktop-app`).
- **Context to include automatically**, with user consent: app version, validator version, the proposal/PR link, the entry being viewed and the host type (github.com/GHES/GHE.com). Exclude anything sensitive.
- **Permissions.** Request the Issues read/write permission in the GitHub App only if option (b) is used. For users without triage rights, label application through query parameters may be ignored or fail, so in option (b) labels may need to be applied by a workflow or bot on `issues.opened` (inference).
- **Keep the proxy path consistent.** Option (a) uses the user's browser (corporate proxy and SSO already working); option (b) uses the app's Chromium network stack.

### Gaps
- Whether the REST/GraphQL issue-creation APIs can submit an issue *as a form* (structured fields) rather than a plain body was not confirmed; the docs found describe only UI and URL prefill.
- Attachment/screenshot upload through the public API (the form's `upload` type) was not verified.
- Whether the `type` query parameter works for URL prefill was not confirmed; it is absent from the docs' table, though `gh issue create --type` exists.
- Issue-forms and issue-types support on specific GHES versions was not verified.
