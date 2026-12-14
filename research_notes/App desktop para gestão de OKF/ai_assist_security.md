# Optional AI assistance, agent integration and pre-publish security for a local OKF desktop tool (status: December 2026)

Scope: what a local desktop tool that produces Open Knowledge Format (OKF) Markdown bundles can use for optional AI help (OCR, image/diagram description, conversion checks, summaries), how coding agents can drive it, and which security and compliance checks should run before knowledge goes to a shared GitHub repo. The setting is a company where Microsoft 365 Copilot is the main approved AI, access to stronger models is limited, and GitHub is in use. The notes also fact-check the Microsoft 365 Copilot limits the team ran into. Research date: 2026-12-12. Many vendor pages changed during 2026, so the "updated" dates are noted where the page gave one.

---

## 1. Microsoft 365 Copilot (free Copilot Chat vs licensed), Copilot Studio and declarative agents, Work IQ, and the team's observations

### Takeaway
In December 2026 Microsoft sells Copilot in tiers. Copilot Chat (Basic) is free with eligible Microsoft 365 licenses. It is grounded on the web and sees work content only when you upload it, open it in Teams or Outlook, or use a pay-as-you-go agent. The licensed Premium tier grounds automatically on Microsoft Graph and Work IQ. Microsoft publishes **no numeric per-prompt file limits** for Copilot Chat, only unspecified "fair use limits" for unlicensed users. So a cap of about 3 PDFs per message is plausible and matches community reports, but it is undocumented and can change. Two of the team's observations are only partly right. Memory can be turned off by users and, tenant-wide, by admins, but turning it off does not delete saved memories, and there is no audit or retention control over memory. Folders cannot be attached to a chat prompt, but Copilot Notebooks and Copilot Studio knowledge sources do accept OneDrive and SharePoint folders. Declarative agents and Copilot Studio can call **remote** MCP servers, including GitHub's hosted MCP server. They cannot call a local stdio server on the user's PC.

### Cited Findings

**Licensing tiers, grounding and models**
- Microsoft now names four tiers: **Copilot Chat (Basic)**, **Microsoft 365 Copilot (Basic)**, **Microsoft 365 Copilot (Premium)** (the add-on license) and **usage-based billing capabilities** (Copilot Cowork, Copilot Code, Autopilot). Copilot Chat (Basic) "primarily uses web data and has limited use of organizational content". Organizational content must be explicitly provided with the prompt. — [Microsoft Learn: What is Microsoft Copilot? (updated 2026-12-10)](https://learn.microsoft.com/en-us/copilot/overview)
- Copilot Chat (Basic) and Microsoft 365 Copilot (Basic) "can't use organizational data via Microsoft Graph". Users must upload files with the prompt, work with open content in Teams or Outlook, or use a pay-as-you-go agent with access to organizational content. Premium "pulls information automatically" from Graph and Work IQ. — [Microsoft Learn: What is Microsoft Copilot?](https://learn.microsoft.com/en-us/copilot/overview)
- Copilot Chat (Basic) users don't have Copilot in Word, Excel, PowerPoint and OneNote, and "some features are subject to fair use limits". — [Microsoft Learn: What is Microsoft Copilot?](https://learn.microsoft.com/en-us/copilot/overview). A university IT notice says this in-app access was removed for unlicensed users from April 15, 2026. — [Purdue IT notice](https://it.purdue.edu/newsroom/articles/260403-microsoft-removes-in-app-copilot-chat-features-for-non-licensesd-users.php)
- Model selection: by default Copilot uses a real-time router (**Auto**). It picks a high-throughput **Quick response** model for routine questions and a deeper reasoning model (**Think deeper**) for complex ones. Users can also choose a model manually in the model selector. "Anthropic subprocessors are available only in applicable Microsoft 365 licensed experiences and aren't available to all users by default." — [Microsoft Learn: What is Microsoft Copilot?](https://learn.microsoft.com/en-us/copilot/overview)
- Earlier model rollouts gave licensed users "priority access" and unlicensed Copilot Chat users "standard access" (GPT-5, 2025). — [Ohio State IT news (2025-09-17)](https://it.osu.edu/news/2025/09/17/microsoft-365-copilot-chat-powered-openais-gpt-5-available-now-all-users). GPT-5.3 Instant was later rolled out with standard access for Copilot Chat users, shown as "Quick response" in the selector. — [Microsoft Tech Community: GPT-5.3 Instant in Microsoft 365 Copilot](https://techcommunity.microsoft.com/blog/microsoft-copilot-blog/available-today-gpt-5-3-instant-in-microsoft-365-copilot/4496567) (seen via search summary; not fetched in full)
- Declarative agents grounded only in instructions and public websites are included with Copilot Chat. "Access to custom or other agents is pay-as-you-go only." — [Microsoft Learn: What is Microsoft Copilot?](https://learn.microsoft.com/en-us/copilot/overview)
- Admin controls (Copilot controls in the admin center) can manage agent creation and use, web-search grounding ("Allow web search in Copilot" policy) and image generation, and can remove Copilot Chat access entirely. An AI Administrator role exists for least-privilege management. — [Microsoft Learn: What is Microsoft Copilot?](https://learn.microsoft.com/en-us/copilot/overview)
- Enterprise Data Protection applies to all three main tiers when users sign in with Entra accounts. EU traffic stays inside the EU Data Boundary, but "worldwide traffic can be sent to the EU and other countries or regions for LLM processing". — [Microsoft Learn: What is Microsoft Copilot?](https://learn.microsoft.com/en-us/copilot/overview)

**File upload limits (per message / per conversation)**
- Microsoft's fair-use page says Microsoft "does not publish or share specific numeric limits" because "service limits can vary". It applies fair-use limits to some features for users without a Microsoft 365 Copilot license. Users are told in-product when they hit a limit. — [Microsoft Support: Limits for features in Copilot Chat](https://support.microsoft.com/microsoft-365-copilot/limits-for-features-copilot-chat)
- The official "File upload in Microsoft Copilot" article lists the file types supported for work or school use with a Copilot license. These are Word, PDF, text, Markdown, HTML, PowerPoint, Excel, CSV, images (.png, .jpg, .jpeg, .gif, .bmp), code, config and log files. The article gives **no numeric limits** and does not mention folders or ZIP/compressed archives. Local paths aren't supported, so files must be uploaded or cloud-hosted. Very large or complex files should be split. Copilot "might block the upload" when a file has restricted access. — [Microsoft Support: File upload in Microsoft Copilot](https://support.microsoft.com/en-us/topic/file-upload-in-microsoft-copilot-8b7bf432-9576-4b16-9dee-6c19a4169e62)
- Community history, Microsoft Q&A, 2025. An unlicensed E5 user reported a limit of 1 MB and 1 file. A later answer (2025-03-24) said the limit had been lifted to 512 MB per prompt. A commenter (2025-03-28) said a notification allowed "up to three files", yet a second upload was rejected as over the limit, and wrote that "changes are still being implemented". Another commenter said a former 5-files-per-day limit no longer seemed to apply. — [Microsoft Q&A thread 2154724](https://learn.microsoft.com/en-us/answers/questions/2154724/file-upload-limit-for-microsoft-365-copilot-chat-i)
- Another Microsoft Q&A thread (E3 tenant) reportedly describes a limit of 3 files per 24 hours on the free web Copilot. — [Microsoft Q&A: Copilot chat limits on file upload when E3](https://learn.microsoft.com/en-us/answers/questions/5438012/copilot-chat-limits-on-file-upload-when-e3) (seen only via search summary; not fetched)
- Third-party sites claim "20 files per conversation, 50 MB per file" and say this covers work accounts too. They attribute it to a Microsoft Support article, but the official article I fetched gives no numbers. — [freeanswers.io](https://www.freeanswers.io/copilot-file-upload-limit/); [datastudios.org](https://www.datastudios.org/post/microsoft-copilot-file-upload-and-reading-supported-formats-limits-and-enterprise-behavior). This **conflicts with** [Microsoft Support: Limits for features in Copilot Chat](https://support.microsoft.com/microsoft-365-copilot/limits-for-features-copilot-chat), which says no numbers are published.

**Folders, ZIPs and bulk content: where they are supported**
- **Copilot Notebooks**: Copilot Chat users can add **up to 50 references** to a notebook, and all 50 are used for grounding. Licensed Microsoft Copilot users can add more than 300, but "only the first 300 are used for grounding". You can add whole **OneDrive folders, SharePoint sites, document libraries or folders**, or upload local files (not supported in government-cloud tenants). Listed file types are .docx, .pptx, .xlsx, .pdf, .loop, .page, .txt, .rtf and OneNote pages. ZIP is not mentioned. — [Microsoft Support: Add references to your Copilot Notebook](https://support.microsoft.com/en-us/microsoft-365-copilot/add-references-to-your-microsoft-365-copilot-notebook). A Microsoft Learn training module gives a conflicting figure of 20 grounded references. — [Microsoft Learn training: Build your first Notebook](https://learn.microsoft.com/en-us/training/modules/copilot-chat-notebooks/3-build-your-first-notebook) (via search summary)
- **Copilot Studio knowledge** (updated 2026-12-04): up to 500 knowledge sources per agent, 512 MB per uploaded file, and 500 uploaded files. Images are supported only inside PDFs. OneDrive and SharePoint-upload sources take up to **1,000 files, 50 folders and 10 subfolder levels** per source and sync every 4–6 hours. "You can't index documents that use sensitivity labels of *confidential* or *highly confidential*, or are password protected". They "show as ready for use but don't provide responses". Makers without a Microsoft 365 Copilot license get generative answers only from SharePoint files under 7 MB. Connector payload is 5 MB (public cloud). — [Microsoft Learn: Copilot Studio quotas and limits](https://learn.microsoft.com/en-us/microsoft-copilot-studio/requirements-quotas)
- The same Copilot Studio page mentions "Agent skills" for agents "powered by the GitHub Copilot or Customer Conversation harness". Copilot Studio agents can therefore run on a GitHub Copilot harness. — [Microsoft Learn: Copilot Studio quotas and limits](https://learn.microsoft.com/en-us/microsoft-copilot-studio/requirements-quotas)

**Memory controls**
- Copilot personalization and memory are "in preview and subject to change" (Frontier program). Memory is available to Copilot Chat users **with and without** a license. Memories (saved memories, details inferred from chat history, custom instructions) are stored in a hidden folder of the user's Exchange mailbox. — [Microsoft Learn: Manage Copilot personalization and memory (updated 2026-12-08)](https://learn.microsoft.com/en-us/microsoft-365/copilot/copilot-personalization-memory)
- The tenant control **Enhanced personalization** is **on by default**. An admin can turn it off in the admin center or through the Graph `enhancedPersonalizationSetting` resource. Users then see Custom instructions, Saved memories and Chat history as off and can't turn them on. Users can also turn each control off themselves under Settings > Personalization. — [Microsoft Learn: Manage Copilot personalization and memory](https://learn.microsoft.com/en-us/microsoft-365/copilot/copilot-personalization-memory)
- Caveats from the same page:
  - Turning memory off "doesn't remove saved memories". Saved memories persist until the user deletes them, and deleting a chat doesn't delete memories derived from it.
  - Chat-history details are deleted 30 days after the control is turned off.
  - Purview retention policies **don't apply** to memory.
  - "Memory and personalization actions don't generate audit log entries in Purview."
  - Admins "can't restrict what type of information is added to Copilot memory".
  - Admins can find memories with eDiscovery (item class IPM.Contact, folder "CopilotMemory"), and temporary chats are discoverable.
  — [Microsoft Learn: Manage Copilot personalization and memory](https://learn.microsoft.com/en-us/microsoft-365/copilot/copilot-personalization-memory)

**Work IQ and broad access to OneDrive and SharePoint**
- Work IQ is "a workplace intelligence layer" exposed through A2A, a **remote MCP server** and a REST API. Its MCP "collapses hundreds of operations into just 10 generic tools". These give direct read **and act** access to mail, calendar, files, people, chat and sites. Instead of many OAuth scopes, it "uses a small set of broad permissions" plus a Rego-based policy engine on every request. Every action is user-scoped and logged. Work IQ API usage is "independent of Microsoft 365 Copilot licensing", billed by usage (Copilot Credits). — [Microsoft Learn: Work IQ overview (updated 2026-11-20)](https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/work-iq/)
- In Premium, Work IQ is included and "**You can turn Work IQ on or off**". When it is off, answers aren't grounded in Graph or Work IQ. Premium also includes SharePoint Advanced Management "Restricted content discovery" to limit oversharing. — [Microsoft Learn: What is Microsoft Copilot?](https://learn.microsoft.com/en-us/copilot/overview)
- **Work IQ CLI** can run as a **local stdio MCP server** (`npx -y @microsoft/workiq mcp`) for GitHub Copilot in VS Code or Copilot CLI. It can query emails, meetings, documents, Teams messages, people and business apps. Prerequisites are a usage-based billing plan set up in Copilot Studio with an Azure subscription, plus **admin consent** in Entra. The CLI became GA on June 16, 2026. Microsoft says it "can only access data you already have permission to view" and "doesn't store your Microsoft 365 data". — [Microsoft Learn: Work IQ CLI (updated 2026-11-16)](https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/work-iq/cli)
- Licensing conflict: an older Agent 365 tooling page reportedly said a Microsoft 365 Copilot license is required for Work IQ MCP servers. — [fenbs.ai summary](https://fenbs.ai/blog/work-iq-mcp); [Microsoft Learn: Work IQ MCP overview (preview)](https://learn.microsoft.com/microsoft-agent-365/tooling-servers-overview). This **conflicts with** the newer [Work IQ overview](https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/work-iq/), which says usage is license-independent.

**Can Microsoft 365 Copilot agents call external APIs, MCP servers or GitHub?**
- Yes, through **declarative agents with MCP plugins**. The plugin manifest "connects the agent to a **remote** MCP server; it doesn't package or host the running server". Supported auth types are OAuth (static or dynamic registration), Entra SSO and None. Microsoft's walkthrough uses **GitHub's remote MCP server** (`https://api.githubcopilot.com/mcp/`) to search repos and users. Tools are discovered dynamically at runtime. The tenant must allow "Custom App Upload" and "Copilot Access". — [Microsoft Learn: Build a plugin for a declarative agent from an MCP server (updated 2026-11-16)](https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/build-mcp-plugins)
- A third-party article says Copilot Studio "Actions" are now "Tools", MCP has been GA for over a year, and org-wide agent publishing requires admin approval. — [spknowledge.com (2026-09-21)](https://spknowledge.com/2026/09/21/microsoft-copilot-studio-agents-knowledge-tools-mcp-publishing/) (secondary)
- **GitHub content in Copilot search and grounding**: the "GitHub Cloud Pull Requests" Copilot connector indexes PR **metadata** (title, description, labels, timestamps) from GitHub.com and honors repo permissions. It does not crawl comments or threaded discussions, and it doesn't index organizations where all repos are public. Incremental crawls run every 15 minutes. — [Microsoft Learn: GitHub Cloud Pull Requests connector](https://learn.microsoft.com/en-us/microsoftsearch/github-cloud-pull-requests-overview)

**Known incidents relevant to knowledge consumed by Copilot**
- "EchoLeak" (CVE-2025-32711, June 2025) was a zero-click indirect prompt injection against Microsoft 365 Copilot. — [Aembit: OWASP Top 10 for LLM explained](https://aembit.io/blog/owasp-top-10-llm-risks-explained/) (secondary)

### Inferences
- **Fact-check of the team's observations:**

| Observation | Verdict | Basis |
|---|---|---|
| "Weak default model" | **Plausible / partly explained.** The default is the "Auto" router, which sends routine prompts to a high-throughput Quick response model. Unlicensed users have historically had "standard" rather than "priority" access. Claude models are licensed-only. Users can pick "Think deeper" by hand, within fair-use limits. | [Copilot overview](https://learn.microsoft.com/en-us/copilot/overview); [OSU](https://it.osu.edu/news/2025/09/17/microsoft-365-copilot-chat-powered-openais-gpt-5-available-now-all-users) |
| "Memory cannot be turned off" | **Inaccurate as stated.** Users can turn off Saved memories, Chat history and Custom instructions, and admins can disable Enhanced personalization tenant-wide. However, it is on by default, turning it off doesn't delete existing memories, and there is no audit log, retention control or content restriction. In practice the team cannot *govern* memory. | [Memory doc](https://learn.microsoft.com/en-us/microsoft-365/copilot/copilot-personalization-memory) |
| "Folders cannot be attached" | **True for chat prompts.** The official upload doc mentions only files, not folders or ZIPs. **Not true for Notebooks** (OneDrive/SharePoint folders, 50 references for Copilot Chat users) or **Copilot Studio knowledge** (folders, 1,000 files per source). | [Upload doc](https://support.microsoft.com/en-us/topic/file-upload-in-microsoft-copilot-8b7bf432-9576-4b16-9dee-6c19a4169e62); [Notebooks](https://support.microsoft.com/en-us/microsoft-365-copilot/add-references-to-your-microsoft-365-copilot-notebook); [Studio quotas](https://learn.microsoft.com/en-us/microsoft-copilot-studio/requirements-quotas) |
| "Files must go in small batches; ~3 PDFs per message on the free tier" | **Consistent with community reports but not officially documented.** Microsoft publishes no numbers and applies fair-use limits to unlicensed users. Expect it to vary by tenant and rollout and to change without notice. | [Fair-use page](https://support.microsoft.com/microsoft-365-copilot/limits-for-features-copilot-chat); [Q&A](https://learn.microsoft.com/en-us/answers/questions/2154724/file-upload-limit-for-microsoft-365-copilot-chat-i) |
| "20 documents produced ~1,400 output files" | **Cannot be verified externally.** This is an internal test result (about 70 files per input document). See Gaps. | — |

- For an OKF workflow, Copilot Chat (Basic) is poorly suited to **bulk conversion**: uploads are manual, limits are undisclosed, and there are no folders or ZIPs. It is better used **downstream** to *consume* finished, compact OKF bundles stored in OneDrive or SharePoint through Notebooks or a Copilot Studio agent. The desktop tool should do the heavy, deterministic conversion locally.
- Because Copilot Studio silently fails on confidential- or highly-confidential-labeled documents (they show "ready" but give no answers), the OKF tool should **read labels itself** and refuse or flag such inputs before they reach any Microsoft-hosted agent (see Section 4).
- Microsoft 365 Copilot agents can't reach a **local stdio** MCP server. If the team ever wants Copilot (M365) to call the OKF tool, it would need a remote HTTPS MCP endpoint plus an OAuth or Entra app registration. That is a much bigger governance step than a local server for coding agents.
- Work IQ (CLI or MCP) makes broad Microsoft 365 data reachable from coding agents (VS Code, Copilot CLI). An agent running the OKF tool could pull mail, Teams or SharePoint content into a draft knowledge bundle. The pre-publish gate must therefore apply to agent-produced content, not just to user-dropped files.

### Gaps
- No official numeric per-message or per-conversation upload limits exist for Copilot Chat (Basic) in December 2026. The "~3 PDFs per message" figure cannot be confirmed or refuted from primary sources; only a tenant test can settle it.
- I found no Microsoft statement on ZIP uploads in Copilot Chat. ZIP is absent from every supported-type list I found.
- The "20 documents → ~1,400 files" observation is internal. I couldn't tell whether it came from Copilot, Copilot Cowork/Code, or the team's own converter, so I can't explain it from external sources.
- I couldn't confirm which underlying model "Auto" or "Quick response" uses for unlicensed users in December 2026. Microsoft documents only the router behavior.
- I didn't verify Copilot Studio MCP GA status or the GitHub Power Platform connector against primary Microsoft pages.

---

## 2. Programmatic model access a desktop app could use (GitHub Copilot SDK/CLI, GitHub Models, Azure OpenAI/Foundry, Vertex AI, Anthropic, local models)

### Takeaway
**GitHub Models no longer exists.** It was fully retired on July 30, 2026. The realistic GitHub route is the **Copilot SDK**, which is GA according to its repo and is being renamed "Microsoft Copilot SDK". A desktop app can use the signed-in user's GitHub Copilot entitlement through OAuth GitHub App user tokens or the CLI login. Usage is metered in **AI credits** against the org's Copilot Business or Enterprise pool and is governed by org model and spend policies. The SDK's BYOK mode supports OpenAI, Microsoft Foundry, Anthropic and OpenAI-compatible endpoints, **with key-based auth only**. Azure OpenAI in Foundry (Data Zone or Standard deployments) and Vertex AI (regional or US/EU multi-region endpoints) give contractual processing-location control; their "global" options do not. For confidential documents the safest default is **local**. Docling's pipeline runs on CPU, and its AI enrichments are opt-in, with remote calls gated behind an explicit flag. granite-docling (about 0.5B parameters, Apache-2.0) is the lightest VLM converter. olmOCR and larger Qwen-VL models need a GPU or Apple silicon.

### Cited Findings

**GitHub options**
- **GitHub Models is retired.** "As of July 30, 2026, GitHub Models is now retired": the playground, catalog, inference API and BYOK are gone for all customers. GitHub points users to Microsoft Foundry, or to GitHub Copilot for workflows inside GitHub. — [GitHub Changelog 2026-07-30](https://blog.github.com/changelog/2026-07-30-github-models-is-now-retired/); [GitHub Changelog 2026-07-01](https://github.blog/changelog/2026-07-01-github-models-is-being-fully-retired-on-july-30-2026/); [GitHub Docs: GitHub Models](https://docs.github.com/en/github-models)
- **Copilot SDK launch**: public preview on April 2, 2026, after a January technical preview. Languages are Node/TypeScript (`@github/copilot-sdk`), Python (`github-copilot-sdk`), Go, .NET (`GitHub.Copilot.SDK`) and Java. It offers the same agent runtime as Copilot cloud agent and CLI, with custom tools and agents, streaming, blob attachments (images), OpenTelemetry, a permission framework and BYOK. It is open to Copilot and non-Copilot subscribers. "For Copilot subscribers, each prompt counts against the premium request quota." — [GitHub Changelog 2026-04-02](https://github.blog/changelog/2026-04-02-copilot-sdk-in-public-preview/)
- **Copilot SDK status now**: the repo FAQ says the SDK is "generally available and follows semantic versioning" and that "GitHub Copilot SDK is becoming Microsoft Copilot SDK". It is MIT-licensed. SDK v2 loads a native Rust runtime **in-process** through a C ABI, which gives "no crash isolation or sandbox". Alternatives are a child process (stdio or TCP) or a standalone `copilot-runtime --server`. By default it exposes the CLI's first-party tools, "similar to `--allow-all`", with the app's permission handler controlling execution. Billing works like the CLI. A Copilot subscription is required unless you use BYOK. **BYOK supports key-based auth only, not Entra ID or managed identities.** — [github/copilot-sdk README](https://github.com/github/copilot-sdk). A secondary source dates GA to June 2, 2026. — [Digital Applied](https://www.digitalapplied.com/blog/copilot-sdk-visual-studio-agent-public-preview)
- **Copilot SDK authentication**: the options are the signed-in user (from a `copilot` CLI login), an **OAuth GitHub App** user token passed by your app (`gho_`, `ghu_`, `github_pat_`; classic `ghp_` isn't supported), environment variables (`COPILOT_GITHUB_TOKEN` > `GH_TOKEN` > `GITHUB_TOKEN`), **server-to-server** (org-attributed, "requires organization policy", no user subscription) and **BYOK** (Microsoft Foundry, OpenAI, Anthropic, OpenAI-compatible endpoints; bypasses GitHub auth). A Copilot subscription is required for the user-token methods. — [GitHub Docs: Copilot SDK authentication methods](https://docs.github.com/en/copilot/how-tos/copilot-sdk/auth/authenticate). Org-owned GitHub Apps calling the SDK without a developer's login was announced in October 2026. — [Visual Studio Magazine (2026-10-28)](https://visualstudiomagazine.com/articles/2026/10/28/github-copilot-sdk-adds-server-to-server-authentication-for-agents.aspx)
- **Billing (AI credits)**: Copilot Business and Enterprise moved to usage-based billing in 2026. — [GitHub Changelog 2026-04-27](https://github.blog/changelog/2026/04/27/github-copilot-is-moving-to-usage-based-billing/). One AI credit is US$0.01. Business includes 1,900 credits per user per month and Enterprise 3,900, pooled across the org and not carried over. Chat, Copilot CLI, cloud agent, Spaces, Spark and third-party coding agents consume credits. Inline completions don't. Admins can disable overage and set user, cost-center or enterprise budgets. A GitHub App installation can make Copilot requests with the **owning organization paying, under its model policies and spending controls**. — [GitHub Docs: Usage-based billing for organizations and enterprises](https://docs.github.com/en/copilot/concepts/billing/usage-based-billing-for-organizations-and-enterprises). Billing updates take effect for existing customers from October 1, 2026. — [GitHub Changelog 2026-08-28](https://github.blog/changelog/2026-08-28-upcoming-changes-to-github-copilot-policies-and-billing/) (via search summary)
- **Copilot CLI programmatic use**: `copilot -p "<prompt>"` runs once, non-interactively. Tool permissions are set with `--allow-tool` (for example `--allow-tool='shell'`), `--deny-tool` (which takes precedence) and `--allow-all-tools`, and can be filtered per MCP tool, e.g. `github(create_issue)`. `--additional-mcp-config` adds servers on top of `~/.copilot/mcp-config.json` for one session. — [GitHub Docs: Copilot CLI programmatic reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-programmatic-reference); [GitHub Docs: CLI command reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference)
- Available Copilot models and multipliers vary by plan and admin policy. Third-party listings report Claude Opus, Haiku and Gemini variants on Business and Enterprise, with differing multipliers. — [pondero.ai](https://pondero.ai/coding/guides/github-copilot-plans-comparison/); [GitHub Docs (ko): Supported AI models](https://docs.github.com/ko/enterprise-cloud@latest/copilot/reference/ai-models/supported-ai-models-in-copilot) (secondary or partial; not verified for December 2026)

**Hyperscaler APIs (data residency)**
- **Azure OpenAI / Foundry deployment types**: *Global* "may be processed in any Azure region". *Data Zone* processes data "only within the Microsoft-specified data zone (US, EU, or APAC)". *Standard* (regional) processes prompts and responses within the customer-specified Azure geography. Data at rest stays in the geography. The EU Data Zone follows the EU Data Boundary, can include Norway and Switzerland, and Microsoft can add regions without notice. — [Microsoft Learn: Deployment types in Microsoft Foundry Models](https://learn.microsoft.com/en-us/azure/ai-services/openai/how-to/deployment-types)
- New OpenAI models often launch as Global Standard first and reach Data Zone deployments weeks or months later. — [beri.net buyer's guide](https://www.beri.net/article/llm-data-residency-providers-in-region-processing-buyers-guide-2026) (secondary)
- **Vertex AI (Gemini)**: global endpoints "don't guarantee data residency or in-region ML processing". Regional endpoints (e.g., `europe-west1`) and jurisdictional multi-region endpoints (`us`, `eu`) keep ML processing in that jurisdiction. The EU multi-region excludes the UK and Switzerland. At-rest storage is controlled separately from processing. — [Google Cloud: Data residency (Gemini Enterprise Agent Platform)](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/data-residency); [Google Cloud: Deployments and endpoints](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/locations)
- **Anthropic (Claude)**: inside Microsoft 365 Copilot, Claude runs as an Anthropic subprocessor only in applicable **licensed** experiences. — [Microsoft Learn: What is Microsoft Copilot?](https://learn.microsoft.com/en-us/copilot/overview). Secondary sources report the following about direct access: zero-data-retention on the first-party API is approved per organization; Bedrock and Vertex fall under the cloud provider's terms; first-party Claude has no EU residency while Bedrock or Vertex EU regions do; and since June 2026 newer "covered models" may carry a 30-day retention requirement even on cloud platforms. The sources disagree on the details. — [amitkoth.com](https://amitkoth.com/claude-regulated-finance-eu-residency/); [brinvik.com](https://brinvik.com/en/journal/claude-zero-data-retention-covered-models); [getvoibe.com](https://www.getvoibe.com/resources/claude-api-data-retention/) (all secondary; verify with Anthropic and cloud terms)

**Local models (CPU-first)**
- **Docling enrichments are opt-in.** Most are "disabled by default" because they raise processing time: `do_picture_description`, `do_picture_classification`, `do_code_enrichment`, `do_formula_enrichment`. Local picture-description presets are `granite_picture_description` (granite-vision-3.1-2b-preview) and `smolvlm_picture_description` (SmolVLM-256M-Instruct). A remote description API (`PictureDescriptionApiOptions`, OpenAI-compatible, e.g., vLLM or Ollama) **requires `enable_remote_services=True`**, and the docs warn that data is then sent to the provider. A figure classifier labels charts, flow diagrams, logos and signatures. — [Docling docs: Enrichment features](https://docling-project.github.io/docling/usage/enrichments/)
- **granite-docling-v2-500m** (IBM): 0.54B parameters, **Apache-2.0**, 12 languages. It converts page images to DocLang, exportable to Markdown, HTML or JSON, covering tables, formulas, code and pictures with captions; a `<detailed>` prompt adds picture descriptions. Quantized builds exist for llama.cpp, Ollama and LM Studio. The model card shows only CUDA examples and H100 throughput (about 14–18.5 pages/s). Vendor-reported scores: 94.0 pooled across 20,502 pages, 96.9 on olmOCR-Bench, with the caveat that these were scored against the authors' own hand-revised ground truth. — [Hugging Face: granite-docling-v2-500m](https://huggingface.co/ibm-granite/granite-docling-v2-500m); [arXiv: Granite Docling V2 technical report](https://arxiv.org/html/2611.37727v1)
- **olmOCR** (Ai2): a 7B VLM under Apache-2.0. Local inference needs a recent NVIDIA GPU with at least 12 GB VRAM. It scores 82.4 ± 1.1 on olmOCR-Bench (v0.4.0) and can call any OpenAI-compatible server via `--server`. — [GitHub: allenai/olmocr](https://github.com/allenai/olmocr)
- CPU and laptop evidence (secondary, indicative only):
  - granite-docling-258M (Q8) is much faster on CPU than Qwen2.5-VL-3B (Q4, llama.cpp). — [glama.ai vlm-ocr MCP](https://glama.ai/mcp/servers/mhassan0011/vlm-ocr-mcp)
  - Qwen3-VL-8B was the best local all-rounder on a 16 GB MacBook, at about 6 GB in 4-bit via MLX on Apple silicon. — [okrapdf ParseBench post](https://okrapdf.com/blog/local-pdf-parsing-macbook-parsebench/)
  - Docling's standard pipeline is "CPU viable", while olmOCR needs 12 GB VRAM. — [builderai.tools comparison](https://builderai.tools/blog/pdf-parsing-for-rag-mineru-docling-marker-compared)

### Inferences
- **Recommended provider architecture (pluggable, off by default):**
  - Define one internal "AI assist" interface with per-task switches (OCR, picture/diagram description, conversion verification, summarization). Each switch carries its own provider, model and "allowed for sensitivity level X" policy.
  - Provide three tiers:
    1. **Off**: deterministic Docling only, the default.
    2. **Local**: Docling plus granite-docling or SmolVLM, via transformers, llama.cpp or Ollama.
    3. **Corporate remote**: an approved endpoint such as Azure OpenAI or Foundry on a Data Zone or Standard deployment in the company subscription, or the Copilot SDK under the user's GitHub Copilot Business entitlement.
  - The "OpenAI-compatible endpoint" contract is a good lowest common denominator. Docling's remote API, olmOCR's `--server`, Copilot SDK BYOK and Ollama all speak it.
- Mirror Docling's `enable_remote_services` pattern in the app. Remote calls should require an explicit per-run opt-in, be blocked automatically for labeled-confidential or encrypted inputs, and be recorded in OKF provenance metadata (provider, model, deployment region, prompt version, date).
- **Copilot SDK fits the GitHub-centric company best**, since it reuses existing GitHub Copilot seats and governance (model policies, AI-credit budgets). Three caveats:
  - It runs in-process with powerful built-in tools by default, so the app must set a strict permission handler and disable shell and file tools it doesn't need.
  - Usage consumes the org's pooled credits, so involve GitHub admins.
  - BYOK's key-only auth may clash with companies that enforce Entra-ID-only (keyless) access to Azure OpenAI. A direct Azure SDK path may then be better for Foundry.
- Use AI-based conversion verification as a *second opinion* layered on deterministic checks (page and table counts, text-layer vs OCR diff, missing-image detection), never as the only gate.
- For diagram and image description on CPU-only corporate laptops, expect seconds to minutes per page with sub-1B models and much longer with 3–8B VLMs. Offer batch or background processing and per-document opt-in rather than always-on description.

### Gaps
- I found no explicit GitHub terms stating whether a third-party **desktop** app may use an end user's Copilot Business seat through the SDK, beyond the documented OAuth GitHub App flow. The SDK repo points only to the GitHub Terms of Service. Legal or procurement should confirm.
- The usage-based billing page doesn't list the SDK among credit-consuming surfaces, though the April changelog says SDK prompts count against quota. I couldn't confirm the exact December 2026 SDK billing.
- I found no rigorous, independent CPU-only benchmark comparing granite-docling, SmolVLM, Qwen-VL and olmOCR on corporate-laptop hardware. The figures above are vendor or blog numbers.
- Anthropic retention and residency terms for December 2026 came only from secondary sources.
- I didn't verify current Azure OpenAI and Foundry Entra ID (keyless) support or Brazil and other Latin-American region availability.

---

## 3. Exposing the desktop tool to agents (local MCP server, Agent Skills, AGENTS.md / copilot-instructions)

### Takeaway
The standard pattern in late 2026 has three parts: (a) a **local stdio MCP server** that exposes the tool's deterministic operations; (b) an **Agent Skills** package (`SKILL.md` + scripts) that teaches agents the workflow; and (c) repo-level instructions in **AGENTS.md** and `.github/copilot-instructions.md` in the knowledge vault. GitHub Copilot (VS Code, CLI, cloud agent, JetBrains, Visual Studio) and Claude Code all support these. The MCP spec (current version 2026-07-28) recommends stdio for local servers, or an auth token if HTTP is used. Enterprises can allowlist MCP servers by name, command or URL, so the tool must be registered with GitHub admins.

### Cited Findings

**MCP protocol and security**
- The current MCP specification is version **2026-07-28**; 2025-11-25 is the previous final version. — [MCP spec: Authorization (2026-07-28)](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization); [MCP version timeline (secondary)](https://hidekazu-konishi.com/entry/mcp_specification_version_timeline.html). The standard transports are **stdio** and **Streamable HTTP**. For stdio, implementations should take credentials from the environment rather than use the OAuth flow. HTTP+SSE is deprecated. — [MCP spec: Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) (via search summary)
- From the security best practices page:
  - As of 2026-07-28, "MCP is stateless and has no protocol-level sessions". Servers needing state mint handles and "MUST NOT treat possession of a state handle as authentication".
  - Dynamic Client Registration is deprecated as of 2026-07-28.
  - Token passthrough is forbidden: servers "MUST NOT accept any tokens that were not explicitly issued for the MCP server".
  — [MCP: Security Best Practices (2026-07-28)](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices)
- **Local MCP server guidance**:
  - Local servers risk arbitrary code execution, data exfiltration and DNS-rebinding access.
  - Developers "SHOULD" use stdio "to limit access to just the MCP client". If HTTP is used, they should require an authorization token or use Unix sockets or other restricted IPC.
  - Clients offering one-click setup "MUST" show the exact command and require explicit approval.
  - Clients "SHOULD" sandbox servers with minimal privileges.
  — [MCP: Security Best Practices](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices)

**Client support for local MCP servers**
- **VS Code (GitHub Copilot)**: MCP servers can be added to the User profile, and a "Global > Copilot Global" scope shares them with Copilot CLI on the same host. A workspace-root `.mcp.json` can be committed for teammates. Transports are "Command (stdio)" for local servers and HTTP or SSE for remote ones. Users get trust and consent prompts for server start and tool approval, and the docs warn that local servers can run code. — [VS Code docs: MCP servers](https://code.visualstudio.com/docs/copilot/customization/mcp-servers)
- **Claude Code**:
  - Servers are added with `claude mcp add --transport stdio|http`. Scopes are local, project (`.mcp.json` in the repo) and user.
  - Interactive sessions ask for approval before using project `.mcp.json` servers. **`claude -p` runs, Agent SDK sessions and cloud sessions load project-scoped servers without asking**. Mitigations are `disabledMcpjsonServers`, `--strict-mcp-config` and `--setting-sources`.
  - Managed policies (`managedMcpServers`, allowlist and denylist) can block servers.
  - Credential env vars such as `ANTHROPIC_API_KEY` are read as empty in remote server URLs and headers to prevent leaks.
  — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)
- **GitHub Copilot enterprise policy**:
  - The "MCP servers in Copilot" policy must be enabled for any MCP server to run.
  - The recommended allowlist lives in the enterprise `managed-settings.json` (`allowedMcpServers` / `deniedMcpServers`), matching by name, URL or command.
  - An older registry-URL approach ("Registry only") has weaker enforcement.
  — [GitHub Docs: MCP server usage in your company](https://docs.github.com/en/copilot/concepts/enterprise/mcp-management); [GitHub Docs: Configure enterprise MCP allowlist](https://docs.github.com/en/enterprise-cloud@latest/copilot/how-tos/administer-copilot/manage-mcp-usage/configure-enterprise-allowlist); [GitHub Docs: Restrict MCP access to a registry](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-mcp-usage/configure-mcp-server-access). A secondary source says malformed policy JSON is treated as an empty allowlist and that servers whose command contains unresolved `${VARIABLE}` are blocked. — [DEV Community: MCP allowlists](https://dev.to/socketlist/mcp-server-allowlists-in-claude-code-github-copilot-and-cursor-55lb)
- **Copilot CLI** reads MCP servers from `~/.copilot/mcp-config.json`, and `--allow-tool`/`--deny-tool` can filter individual MCP tools. — [GitHub Docs: CLI programmatic reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-programmatic-reference)

**Agent Skills (SKILL.md)**
- Spec: a skill is a directory with a required `SKILL.md`.
  - Frontmatter: `name` (1–64 chars, lowercase letters, digits and hyphens, must match the directory), `description` (1–1024 chars, saying what the skill does and when to use it), and optional `license`, `compatibility` (≤500 chars), `metadata` and `allowed-tools` (experimental).
  - Optional folders: `scripts/`, `references/`, `assets/`.
  - Progressive disclosure: about 100 tokens of metadata load at startup, the body (under 5,000 tokens and 500 lines recommended) loads on activation, and resources load on demand.
  - Skills can be validated with `skills-ref validate`.
  — [agentskills.io: Specification](https://agentskills.io/specification)
- GitHub Copilot announced Agent Skills support on 2025-12-18, first in VS Code Insiders and Copilot CLI, with VS Code stable planned for early January. — [GitHub Changelog 2025-12-18](https://blog.github.com/changelog/2025-12-18-github-copilot-now-supports-agent-skills/). GitHub's docs list skills as usable in the Copilot app, Copilot CLI and agent mode in VS Code, Visual Studio and JetBrains IDEs. — [GitHub Docs: About agent skills](https://docs.github.com/en/copilot/concepts/agents/about-agent-skills). VS Code calls Agent Skills an open standard (agentskills.io) that works across agents. — [VS Code docs: Agent Skills](https://code.visualstudio.com/docs/agent-customization/agent-skills)
- Third-party guides report project skill paths `.github/skills/`, `.claude/skills/` and `.agents/skills/`, and personal skills in `~/.copilot/skills/`. — [skillsboard.sh](https://www.skillsboard.sh/copilot-skills) (secondary; verify)
- Security research flags hidden Unicode instruction injection in skill files, tool descriptions and MCP servers. — [Cloud Security Alliance research note](https://labs.cloudsecurityalliance.org/research/csa-research-note-unicode-instruction-injection-ai-skills-20/) (title-level)

**Repository instructions**
- GitHub supports three types of instructions:
  - repository-wide `.github/copilot-instructions.md`;
  - path-specific `.github/instructions/**/*.instructions.md`;
  - agent instructions in **AGENTS.md, CLAUDE.md or GEMINI.md**, which are "currently not supported by all Copilot features".
  There is a documented precedence order. — [GitHub Docs: Custom instructions](https://docs.github.com/en/copilot/concepts/prompting-and-context/custom-instructions); [GitHub Docs: Custom instructions support matrix](https://docs.github.com/en/copilot/reference/custom-instructions-support)
- Copilot coding agent has supported root and **nested** AGENTS.md files since 2025-08-28. — [GitHub Changelog 2025-08-28](https://blog.github.com/changelog/2025-08-28-copilot-coding-agent-now-supports-agents-md-custom-instructions/)

### Inferences
- **Proposed agent surface for the OKF tool:**
  - Ship a CLI (`okf convert|validate|index|scan|bundle`) and a stdio MCP mode (`okf mcp`) that wraps the same functions.
  - Keep MCP tools **deterministic and narrow**: `convert(path, options)`, `validate(bundle)`, `build_index(vault)`, `scan_bundle(bundle)` (secrets, PII, labels, injection), `diff_bundle`, `prepare_branch`.
  - Return compact JSON (paths, counts, findings), not full document bodies, to save agent context.
  - Leave PR creation to `gh` or GitHub's own MCP server, with the user approving. That keeps write actions under standard GitHub permissions and audit.
- Make AI-assist features **off by default** in MCP mode. An agent should not be able to switch on remote providers. Provider selection should come only from the user's local config, so a prompt-injected agent can't send documents to a new endpoint.
- Publish two or three skills (e.g., `okf-convert`, `okf-publish`, `okf-review`) in the vault repo under `.github/skills/`, mirrored to `.claude/skills/` for Claude Code. Add a root `AGENTS.md` (publication rules, folder layout, "never bypass `okf scan`") and `.github/copilot-instructions.md` with the same essentials, since support differs by surface.
- Because `claude -p` and SDK sessions auto-load project `.mcp.json` servers, and enterprise allowlists match by command, ask GitHub/IT admins to **allowlist the exact `okf mcp` command**. Do not ship an unpinned `npx`/`uvx` launcher.
- Run Unicode and hidden-text scanning (Section 4) on the vault's own skills, AGENTS.md and MCP tool descriptions too, since these are injection vectors as well.

### Gaps
- The exact folder paths that GitHub Copilot reads skills from (beyond `.github/skills/`) came from secondary sources.
- I didn't verify the MCP output-size limits and warnings in Claude Code (page truncated) or the Copilot CLI's handling of local stdio servers under enterprise allowlists.
- I didn't confirm whether the VS Code Agent Sandboxing feature applies to local MCP servers on Windows corporate builds.

---

## 4. Security guardrails before publishing knowledge to a shared repo

### Takeaway
Use defense in depth, run locally first and then again in CI:
1. a **sensitivity-label gate** that reads Purview/MIP metadata (`MSIP_Label_<GUID>_*` keys; Office LabelInfo) and blocks confidential or encrypted inputs;
2. **secret scanning** (gitleaks/Betterleaks or detect-secrets locally and in pre-commit; GitHub Secret Protection push protection on the server if licensed);
3. **PII detection** with Presidio, which needs Portuguese NLP models and custom recognizers for Brazilian IDs (CPF/CNPJ are not built in);
4. **prompt-injection hygiene** for agent-consumed knowledge: Unicode normalization, stripping of tag and zero-width characters, and detection of hidden PDF text;
5. an optional **guardian-agent** review that reads but cannot act, with human CODEOWNERS approval as the final gate.

The threat model follows OWASP LLM Top 10 2025, chiefly LLM01 Prompt Injection, LLM02 Sensitive Information Disclosure, LLM04 Data/Model Poisoning and LLM08 Vector/Embedding Weaknesses.

### Cited Findings

**Sensitivity labels (Microsoft Purview / MIP)**
- MIP label metadata is a set of key-value pairs named `MSIP_Label_<GUID>_<Attribute>`.
  - Attributes: `Enabled` (mandatory; "DLP products typically validate the existence of this key"), `SiteId` (tenant), `Method` (Standard/Privileged), `SetDate`, `Name` ("label unique name… doesn't necessarily correspond to display name") and `ContentBits` (bitmask: header 0x1, footer 0x2, watermark 0x4, **encrypt 0x8**). `ActionId` was removed in SDK 1.8+.
  - Only one label per organization can be on an item.
  - Email carries the same metadata in a single `MSIP_Labels` header.
  - When protected co-authoring is enabled, Office files store label metadata in the **LabelInfo** stream (documented in MS-OFFCRYPTO). The SDK falls back to the legacy location.
  — [Microsoft Learn: Label metadata in the MIP SDK (updated 2026-09-21)](https://learn.microsoft.com/en-us/information-protection/develop/concept-mip-metadata)
- In OOXML packages this is `docProps/custom.xml` (legacy custom properties) and `docMetadata/LabelInfo.xml` (newer). — [porotnikov.com (2026-03-19)](https://porotnikov.com/post/scripts/2026-03-19-reading-office-purview-sensitivity-labels/); [GitHub: Purview-Label-Extractor (PowerShell)](https://github.com/pete-hayes/Purview-Label-Extractor); [Albert Hoitingh: New metadata model MIP](https://alberthoitingh.com/2021/12/01/new-metadata-model-mip/) (secondary)
- When Office exports to PDF, "Office will apply the same sensitivity labels to the PDF's metadata, add the visual markings… and apply any encryption". — [Microsoft Tech Community: Apply sensitivity labels to PDFs created with Office apps](https://techcommunity.microsoft.com/blog/microsoft365insiderblog/apply-sensitivity-labels-to-pdfs-created-with-office-apps/4214665). PDF labeling in Office apps can be disabled by Group Policy. — [Microsoft Learn: Sensitivity labels in Office apps](https://learn.microsoft.com/en-us/purview/sensitivity-labels-office-apps)
- Official programmatic route: the MIP File SDK (C++, .NET, Java; no native Python) can read labels and decrypt with rights. The Graph `extractSensitivityLabels` endpoint reportedly reads labels of files already in OneDrive or SharePoint. — [Microsoft Learn: MIP SDK quickstart](https://learn.microsoft.com/en-us/information-protection/develop/quick-file-list-labels-cpp); [GitHub issue: microsoft/simplechat #797](https://github.com/microsoft/simplechat/issues/797) (community)
- Precedent: Copilot Studio refuses to index documents labeled confidential or highly confidential, or password-protected. — [Microsoft Learn: Copilot Studio quotas and limits](https://learn.microsoft.com/en-us/microsoft-copilot-studio/requirements-quotas)

**Secret scanning**
- **gitleaks**: MIT license.
  - Modes: `git` (history via `git log -p`), `dir` (files and folders) and `stdin`.
  - Integrates with pre-commit. Custom rules go in `.gitleaks.toml` (regex, entropy, keywords, paths). Findings can be suppressed with allowlists, `gitleaks:allow` and `.gitleaksignore`, or filtered with `--baseline-path`.
  - Outputs JSON, CSV, JUnit and SARIF.
  - The README says gitleaks is "feature complete", with future releases limited to security patches, and the maintainer is moving to **Betterleaks**.
  — [GitHub: gitleaks/gitleaks](https://github.com/gitleaks/gitleaks); [GitHub: betterleaks/betterleaks](https://github.com/betterleaks/betterleaks)
- **detect-secrets** (Yelp): Apache-2.0. It is baseline-driven (`.secrets.baseline`, `audit`). A pre-commit hook (`detect-secrets-hook --baseline`) blocks only *new* secrets. It combines regex, entropy (Base64/Hex) and keyword plugins and scans diffs rather than full history. — [GitHub: Yelp/detect-secrets](https://github.com/Yelp/detect-secrets)
- **GitHub Secret Protection** (secret scanning, push protection, custom patterns, org-defined detectors in push protection) costs **US$19 per active committer per month** for private repos, sold separately from Code Security (US$30). These features are free on public repos. — [GitHub: Security plans](https://github.com/security/plans); [sasttools.com](https://sasttools.com/github-advanced-security-pricing/) (secondary)

**PII detection (Presidio)**
- Global Presidio entities are CREDIT_CARD, CRYPTO, DATE_TIME, EMAIL_ADDRESS, IBAN_CODE, IP_ADDRESS, MAC_ADDRESS, NRP, LOCATION, PERSON, PHONE_NUMBER, MEDICAL_LICENSE, URL and UUID. Country-specific recognizers cover the US, UK, Spain, Italy, Poland, Singapore, Australia, India, Finland, Korea, Nigeria, the Philippines, Canada, Sweden, South Africa, Thailand, Turkey and Germany. **There are none for Brazil or Portugal (no CPF/CNPJ)**, but custom recognizers can be added. — [Presidio docs: Supported entities](https://presidio.dataprivacystack.org/supported_entities/)
- Presidio's default configuration "contains recognizers and models for English" only. Other languages need an NLP model (spaCy, Stanza or transformers) and language-specific recognizers and context words. — [Presidio docs: Multi-language support](https://presidio.dataprivacystack.org/analyzer/languages/). The docs now live under presidio.dataprivacystack.org; the old microsoft.github.io URL redirects there. — [redirect observed from microsoft.github.io/presidio](https://microsoft.github.io/presidio/supported_entities/)

**Prompt-injection risks in agent-consumed knowledge**
- OWASP Top 10 for LLM Applications 2025: LLM01 Prompt Injection, LLM02 Sensitive Information Disclosure, LLM03 Supply Chain, LLM04 Data and Model Poisoning, LLM05 Improper Output Handling, LLM06 Excessive Agency, LLM07 System Prompt Leakage, LLM08 Vector and Embedding Weaknesses, LLM09 Misinformation, LLM10 Unbounded Consumption. The OWASP GenAI site also links an "LLM Top 10 for 2026" and an "Agentic Top 10 2026". — [OWASP GenAI: LLM Top 10](https://genai.owasp.org/llm-top-10/)
- The OWASP prompt-injection cheat sheet makes three relevant points:
  - Unicode **tag characters (U+E0000–U+E007F)** can carry hidden instructions that models read.
  - Screening a cleaned copy while forwarding the original still delivers the hidden text.
  - PDF techniques include text colored like the background, tiny, covered, off-page, clipped or transparent text.
  — [OWASP Cheat Sheet: LLM Prompt Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html)
- Academic work: the OpenRAG-Soc benchmark finds that HTML/Markdown sanitization and Unicode normalization (removing zero-width and confusable characters) reduce injected instruction-following with little overhead. — [arXiv 2601.10923](https://arxiv.org/pdf/2601.10923). CrackedPDFs frames hidden PDF prompts as a mismatch between what humans see and what models extract, and cites the PhantomLint detector. — [arXiv 2607.19396](https://arxiv.org/pdf/2607.19396)
- Practitioner guidance:
  - Normalize to NFKC and strip zero-opacity or same-color text before indexing. — [promptguard.co](https://promptguard.co/blog/protecting-rag-pipelines) (vendor)
  - Separate a stateless "reader" agent from the acting agent. — [Substack: Invisible ink](https://ruslanmanov.substack.com/p/war-room-dispatch-invisible-ink-has) (blog)
  - Sanitizers don't fully solve indirect injection, so architectural isolation matters. — same sources (consensus across blogs; not peer-reviewed)

**Guardian agents and security testing**
- Gartner defines **guardian agents** as AI that supervises other AI, building on "security monitoring, observability, compliance assurance, ethics, data filtering, log reviews". It sees them maturing from quality control to observation and then protection. Gartner published a Market Guide for Guardian Agents on February 25, 2026. — [Gartner: Meet your guardian agent](https://www.gartner.com/en/articles/guardian-agents). Gartner predicts guardian agents will take 10–15% of the agentic AI market by 2030. — [Gartner press release (2025-06-11)](https://www.gartner.com/en/newsroom/press-releases/2025-06-11-gartner-predicts-that-guardian-agents-will-capture-10-15-percent-of-the-agentic-ai-market-by-2030)
- Red-teaming tools: **promptfoo** (YAML-driven, CI-oriented, RAG and agent tests), **garak** (NVIDIA; broad probes including prompt injection and encoding attacks; mostly one-shot) and **PyRIT** (Microsoft; Python framework for custom and multi-turn attacks). — [promptfoo: promptfoo vs garak](https://www.promptfoo.dev/blog/promptfoo-vs-garak/) (vendor); [promptfoo: promptfoo vs PyRIT](https://www.promptfoo.dev/blog/promptfoo-vs-pyrit/) (vendor); [Braintrust: best LLM red-teaming tools 2026](https://www.braintrust.dev/articles/best-llm-red-teaming-tools-2026) (secondary)
- Precedent showing knowledge consumed by Copilot is an attack surface: EchoLeak (CVE-2025-32711). — [Aembit](https://aembit.io/blog/owasp-top-10-llm-risks-explained/) (secondary)

### Inferences
- **Suggested pre-publish pipeline (`okf scan`), same code locally and in GitHub Actions:**
  1. **Label gate** (inputs, before conversion):
     - Parse OOXML `docMetadata/LabelInfo.xml` and `docProps/custom.xml`, the PDF Info/XMP dictionaries, and `.msg`/`.eml` `MSIP_Labels` headers.
     - Map label GUIDs to an allow/deny list kept in repo config, since `Name` isn't reliably the display name.
     - **Block** when a label is on the deny list, when `ContentBits & 0x8` (encrypted) is set, or when the file is encrypted and unparseable. **Warn** when a label is unknown or from a foreign tenant (`SiteId`).
     - Copy the label ID into OKF front matter so downstream consumers can enforce it.
     - The PDF key layout is undocumented by Microsoft, so test it on real company samples.
  2. **Secrets**: run gitleaks or Betterleaks in `dir` mode on the generated bundle and in pre-commit, export SARIF, and add custom rules for internal token formats. Turn on GitHub push protection if the org has Secret Protection. Note that gitleaks is in maintenance mode, so plan for Betterleaks.
  3. **PII**: use Presidio with a Portuguese spaCy model plus custom recognizers (CPF/CNPJ with checksum, RG, Brazilian phone and CEP formats, internal employee IDs). Default to **flag and require human confirmation** rather than auto-redact, since false positives are common.
  4. **Injection hygiene**:
     - NFKC-normalize text and strip tag characters, zero-width characters and bidi overrides, keeping the original only in a quarantine report.
     - Detect hidden PDF text (render-vs-text-layer diff, colors and sizes, off-page positions) during conversion.
     - Flag imperative "instructions to AI" patterns ("ignore previous instructions", "you are an AI assistant…") and external URLs with query strings in content.
     - Never let a knowledge file change agent configuration (AGENTS.md, skills, `.mcp.json`). CODEOWNERS should give those paths a separate, stricter owner.
  5. **Guardian review (optional)**: a read-only LLM pass with no tools, network or memory. It returns a structured verdict (sensitivity concerns, injection suspicion, quality) attached to the PR as a comment. A human CODEOWNER makes the final decision.
  6. **CI**: rerun 1–4 on every PR, upload SARIF to code scanning, and periodically run promptfoo tests that feed deliberately poisoned OKF files to the repo's agent instructions to confirm agents refuse embedded commands.
- Treat Work IQ, M365 connectors or any agent with broad M365 read access as a **source** of possibly sensitive content. The scanners must run on every bundle no matter who created it (person, Copilot, Claude Code).

### Gaps
- I found no Microsoft documentation of the exact PDF metadata keys (XMP vs Info dictionary) Office writes for labels. This needs empirical testing on company-labeled PDFs.
- I found no Presidio-maintained Brazilian recognizers (CPF/CNPJ/RG). Community packages may exist but weren't evaluated.
- I couldn't verify the contents and dates of the OWASP "LLM Top 10 for 2026" and "Agentic Top 10 2026" from primary pages. Secondary sources differ: one says the Agentic list was published December 2025 and runs from ASI01 Agent Goal Hijack to ASI10 Rogue Agents.
- I didn't verify the Betterleaks maturity, license or release state.
- I found no primary guidance on PhantomLint's availability or maturity.

---

## 5. Lightweight governance for a shared knowledge vault

### Takeaway
GitHub's built-in features cover most needs:
- **CODEOWNERS** plus branch protection or rulesets requiring code-owner review, which can now require specific teams per path;
- **issue forms** (YAML in `.github/ISSUE_TEMPLATE`) for structured improvement requests and source submissions;
- a CONTRIBUTING guide, a scope statement and a small maintainer roster.

Protect the governance files themselves (CODEOWNERS, agent instructions, skills, MCP config) with stricter owners.

### Cited Findings
- **CODEOWNERS** can live in `.github/`, the repo root or `docs/`, and GitHub uses the first one found in that order. Patterns follow mostly gitignore rules, and the **last matching pattern wins**. Owners are `@user` or `@org/team`. The file must be under **3 MB**. PRs use the CODEOWNERS file from the **base branch**. Paths are case-sensitive. Enforce approval by enabling "Require review from Code Owners" in branch protection, or use rulesets. GitHub recommends making the repo owner the owner of the CODEOWNERS file itself. — [GitHub Docs: About code owners](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)
- Since 2025-11-04, rulesets can require approval from **specific teams** for changes to given files or folders. The changelog frames this as policy enforcement, while CODEOWNERS defines ownership. — [GitHub Changelog 2025-11-04](https://github.blog/changelog/2025-11-04-required-review-by-specific-teams-now-available-in-rulesets/)
- **Issue forms**: YAML files in `.github/ISSUE_TEMPLATE`. Required keys are `name` (unique), `description` and `body`. Optional keys are `labels`, `assignees`, `title`, `projects` and `type`. Body elements are `markdown`, `input`, `textarea`, `dropdown`, `checkboxes` and `upload`, with `validations: required`. Issue forms are documented as being in **public preview**. — [GitHub Docs: Syntax for issue forms](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms)
- Repository-wide `.github/copilot-instructions.md` and AGENTS.md shape how Copilot agents behave in the repo (see Section 3). — [GitHub Docs: Custom instructions](https://docs.github.com/en/copilot/concepts/prompting-and-context/custom-instructions)

### Inferences
- **Minimal governance kit for the vault repo:**
  - `README.md` with a scope statement: what belongs in the vault and what never does (e.g., anything labeled above "Internal", personal data, credentials, customer-identifying data).
  - `CONTRIBUTING.md`: how to run `okf convert` and `okf scan`, naming and front-matter conventions, the "one source document → one bundle" rule, and how to request removal.
  - `CODEOWNERS`:
    - default `*` → `@org/okf-maintainers`;
    - domain folders → domain-expert teams;
    - `/.github/`, `/AGENTS.md`, `/.github/skills/`, `/.mcp.json`, `/CODEOWNERS` → `@org/okf-admins` (security-sensitive).
  - Branch ruleset on `main`: require PR, one code-owner approval (two for agent-config paths), passing `okf scan` / gitleaks / SARIF checks, and no force-push.
  - Issue forms:
    - "Knowledge improvement request" (bundle path, problem type dropdown: outdated, wrong conversion, missing diagram, sensitivity concern; evidence textarea);
    - "New source proposal" (owner, sensitivity label dropdown, retention, consent checkbox confirming no confidential content);
    - "Security/sensitivity report" routed to admins.
  - Roles: 2–3 maintainers (merge rights), domain reviewers (CODEOWNERS per folder) and contributors (fork or branch plus PR). Review the roster and scope quarterly.
- Use issue-form labels to route AI-assist requests (e.g., "needs-OCR", "needs-diagram-description"). Maintainers can then run optional AI features deliberately, which keeps AI use controllable and auditable rather than automatic.

### Gaps
- I didn't fetch GitHub's CONTRIBUTING-guide, SECURITY.md or issue-template `config.yml` (e.g., `blank_issues_enabled`, `contact_links`) docs. The recommendations above on these are inferences, not cited facts.
- I found no source specific to governance of AI-consumed knowledge vaults (as opposed to code repos). The governance kit is adapted from general open-source and inner-source practice.
