# Security model

## Provider separation

Only administrators can configure a service. Each service has one provider. Add a separate service to change providers so existing sidebar histories, memories and permissions remain separate. The settings view uses Home Assistant's options API. It clears the credential input on submission, never populates it with a saved value and does not persist credentials in browser storage.

Home Assistant stores connection data, including an OpenRouter API key, in its config entry. Protect the host, backups and any HTTP debug logs. Only use HTTPS. OpenRouter requests use fixed endpoints with redirects disabled. Prompts, attachments, recalled memory and tool results can reach OpenRouter and its selected upstream providers. Use a scoped key with a spending limit. Remove or rotate keys at the provider when retiring a service. Local removal does not revoke a remote API key.

## ChatGPT device sign-in on Home Assistant OS

The companion app runs Codex under a non-root account. Its private data directory holds Codex account state and may contain local logs. Core stores a random per-service handle in the config entry. Protect both backups. Only the short-lived code reaches the settings page. The flow checks the initiating administrator session, and abandoned attempts expire after ten minutes. Code authorization permits access to the account. Never approve someone else's code.

Core and the app communicate through a root-only Unix socket in the shared folder. The app requires write access to this folder. Trust all apps and administrators with privileged share access because they could replace the socket. There is no inbound network listener or public callback. Chat content, images, tool descriptions and results go to OpenAI. Codex receives an ephemeral read-only thread with shell and web search disabled. Home Assistant validates model-requested tools against the current permissions and schemas.

Remove the service with the app running to delete its local session. If the app is unavailable, its data may remain. Revoke account access separately and protect or delete obsolete backups. See the [app guide](codex_assist/DOCS.md).

## Automatic desktop ChatGPT sign-in

For new services, Home Assistant creates a PKCE verifier, state and nonce. The verifier stays in the options flow. A five-minute attempt is bound to the initiating administrator and HA refresh-token ID. The helper listens only on IPv4 loopback, restricts the OAuth destination and callback, checks the Host and HTTPS Origin and asks the user to confirm the displayed origin. Windows launch links contain a short-lived random ticket. Portable mode binds to the first valid request and requires the same visible confirmation. A link alone cannot authorize an account.

The browser relays the single-use authorization code through the original settings flow. Home Assistant performs the token exchange and validates the signed identity and access grant before listing models. The automatic path does not write a desktop credentials file. Trust the browser, host and local programs. Never approve an unfamiliar site. Signing in grants that site access to ChatGPT plan usage. Avoid HTTP debug logging and sharing browser traces.

## Manual sign-in and trust boundaries

The local helper obtains a public-client OAuth grant using random state, OIDC nonce and S256 PKCE. Its HTTP callback binds only to 127.0.0.1, checks Host and state, rejects duplicate query fields and consumes the callback once. Access logs are disabled. ID tokens are verified using OpenAI's fixed HTTPS JWKS endpoint, with RS256, issuer, audience, expiry, required claims and nonce checks. JWT time checks allow a fixed 30-second clock-skew tolerance; larger differences remain errors. Returning sign-in must retain client ID and signed subject. No OAuth client secret or ChatGPT password is collected.

The HA admin config flow imports credentials and checks the access token's signature, resource audience, issuer, expiry, client registration, subject and scopes. Token/JWKS/API endpoints are fixed; HTTP redirects are disabled. Manual import uses the authenticated administrator form. Transfer must use a secure HA UI connection; the integration cannot enforce your reverse proxy's TLS configuration.

The model can use the enabled Assist API and the scoped tools described below. Available names and schemas are checked before dispatch. HA carries the original user's Context and controls entity exposure and supported intents. This integration provides no arbitrary service, filesystem, configuration or code execution tools. It does not add a separate per-user entity authorization layer; use HA's Assist exposure controls and treat selecting this conversation agent as granting access to the exposed home.

The helper serves a one-time transfer on the browser computer. The callback document contains a random capability. Only a same-origin POST carrying that capability can receive the verified JSON after protected storage succeeds. Responses prohibit caching and framing. The page hides JSON by default and clears it after five minutes or on navigation. This does not revoke the tokens or clear the OS clipboard, clipboard history or the protected file. Use a trusted browser and turn off clipboard sync and history before copying.

## Credential lifecycle

On Unix, helper files are atomically written with mode 0600; new directories use 0700. On Windows, the helper applies a protected DACL containing only the current account before writing any credential content, checks the resulting ACL, then atomically replaces the destination file. Failure to set or verify the ACL stops the write. This requires NTFS and the helper-only pywin32 dependency. An existing parent directory's permissions are the user's responsibility. Retained credentials allow later authorization of the same registration; the helper never refreshes the HA session.

HA config-entry storage holds the imported grant. A dedicated HA Store holds the latest rotated grant with immediate atomic writes. Runtime loads the newest matching registration at startup. One lock serializes refreshes per entry. The new rotating grant is saved before use; duplicate registrations are rejected through unique IDs. Reauthentication preserves HA's opaque host ID. Removal revokes the current refresh token if possible, deletes the rotated store and warns through a persistent notification if remote revocation was not confirmed.

HA storage and backups are not an encrypted secret vault. Restrict host access, encrypt off-host backups and protect your HA administrator account. A process crash between provider rotation and local persistence can still lose a refresh token; reauthorize if that happens. Do not run multiple HA instances from the same credentials or let another client refresh the copied session.

## Model execution

Device access defaults off. With it enabled, an LLM may trigger any supported intent for exposed entities, including exposed scripts. Exposure limits targets; it does not guarantee the model correctly understands the user's intent. Prompt instructions are secondary guidance, not a security boundary. There is no interactive approval step for each write and no mode that exposes only read tools.

Responses must finish successfully before their tool calls execute. The entire batch must have recognized names/namespaces, object arguments, valid parameter schemas and fresh call IDs. Unknown tool types, duplicate calls and more than eight calls fail closed. Each turn has a time limit and transport/input size limits. There are no automatic inference retries. A later failure can occur after earlier actions succeeded; these actions cannot be rolled back automatically.

The provider still sees request data despite `store=false`. Your HA logging/tracing settings may record conversation and tool data. Avoid broad debug/HTTP logging and never upload `.storage` or helper account files for support. Diagnostics use an explicit safe field allowlist.

## Reporting

Use **Security → Report a vulnerability** on GitHub if available. If private reporting is unavailable, ask for a private contact channel without posting details. Never include live tokens, full credentials or private home data. If credentials are exposed, disconnect the app in ChatGPT Settings and replace the local session.

## Configuration administration

Configuration access requires an active authenticated administrator and explicit automation/dashboard grants. Direct automation apply and restore tools require a separate opt-in. Manual review is the default. Direct tools accept only a sealed, validated automation proposal belonging to that administrator. They cannot apply dashboards, arbitrary replacement text or someone else's proposal. Dashboard mutations always require HA's administrator-protected review flow.

Backups and intent are persisted before live writes. Duplicates are inspectable and selected with an explicit entry index; only the selected entry is replaced. Indexed writes check the whole editor snapshot because reordering can change an index's identity. Normal unique-target writes check the target and preserve other entries. Valid ID repairs are supported, and successful renames retain the original grant and add the new ID. Restoration verifies the applied target, saved seals, grants and current administrator role. Failed/interrupted operations are not automatically replayed.

Package/custom-include sources remain read-only. Secret/include tag resolution, arbitrary file edits, unsupported editor-file structures, YAML dashboards and dashboard resource installation remain outside mutation scope. Valid blueprint inputs can be edited, but not blueprint source files. Native/external editors do not share the mutation lock; avoid concurrent writes. Automated validation cannot guarantee the intended physical effects. Automation actions can invoke powerful HA services/scripts; direct mode trusts the administrator's delegated instructions and the model's decisions within its grants. Prompt guidance is not an independent approval boundary.

Selected configurations, proposals and tool arguments can be sent to the configured provider and recorded in HA traces. Protect the bounded private proposal store and backups; private storage is not encryption. See the [administration guide](docs/ADMINISTRATION.md).

## Hosted internet search

Internet search is disabled by default and separate from device and administration permissions. When enabled, the request includes OpenAI’s hosted `web_search` tool; HA does not execute a browser, scrape pages or fetch citation URLs. Search queries leave HA. They may be based on conversation/home context already sent to OpenAI. Prompt guidance asks for generic public queries and treats webpages as untrusted data, but cannot enforce query privacy or intercept hosted searches before execution. Avoid sharing sensitive configuration in search-enabled conversations.

Completed search items are retained unchanged in native conversation history. Only completed, recognized search items are accepted when search is enabled. Duplicate IDs, unknown tool kinds, malformed citations and excessive completed tool counts reject the entire output before HA dispatch. Transport failures never return provisional actions. The eight-call limit is a client-side validation limit; it cannot prevent OpenAI from running additional hosted searches before returning output. There is no automatic search retry, silent downgrade or OAuth retry on policy failures.

Generated citation links accept HTTP(S), reject credentials and known local/private literal addresses, validate hostname/port syntax and escape Markdown/HTML URL delimiters. Citation titles are not interpolated into markup. Links do not guarantee a trustworthy website and are opened only by the user’s client. Provider citation indices are applied to display text; raw output remains untouched for subsequent requests. Existing exposure, administrator identity, target grants and the selected direct/manual mutation mode still apply.

## Sidebar chat

The sidebar serves only local static JavaScript. Its API runs through Home Assistant’s authenticated WebSocket connection. User identity and action Context come from that connection; clients cannot submit an owner, agent ID, conversation ID, archived context or approval. Registered ChatGPT Assist entries are resolved to their actual conversation entity. Existing exposed-entity permissions, administrator grants and direct/manual mutation controls remain in effect.

Messages and native model/tool context are kept separately for each HA user/account in the private `.storage/chatgpt_assist.sidebar_history` record. This is not an encrypted vault. History containing administrator context stays inaccessible after that user loses administrator privileges, even when administration is later disabled. Hosts/backups and HA administrators remain trusted. The browser uses no local/session storage for transcripts or OAuth tokens. User switches clear visible messages and drafts immediately.

Request IDs prevent repeated delivery while a message remains retained. The user message and pending reply are persisted before inference, and concurrent send/clear operations are blocked per chat. Interrupted or failed requests are never automatically replayed. Native context is restored as data without reconstructing executable ToolInput objects; only fresh provider output can dispatch actions. Context is trimmed at whole-turn boundaries and stored as plain JSON data, excluding arbitrary dict-subclass attributes.

The Clear history action removes the selected user/account’s saved messages/context and its active Core chat session. It does not delete independent HA traces, backups, configuration proposals or provider-retained data. Removing an integration entry removes its sidebar histories. Displayed history is bounded to 60 messages/128 KB; native context to 160 KB; at most 100 user/account histories are retained. Message input is bounded to 4,000 characters and displayed replies to 16,000 characters.

A pinned, locally bundled Marked lexer parses Markdown into tokens. An allowlisted DOM renderer formats tables, lists, headings and text without interpreting model output as HTML. Entity references alone are decoded, then inserted as text nodes. Renderer nesting/token limits and a plain-text fallback protect malformed responses; no message HTML, scripts or image embeds are executed. Code blocks are text. Clickable links allow only credential-free HTTP(S), open with `noopener noreferrer`, and never fetch remotely inside HA. Python permission tests and browser tests cover ownership, context reset, injection, key handling, request deduplication, identity changes and mobile layout.

## Memory and files

Opt-in memories are stored in `.storage/chatgpt_assist.memories` per entry and HA user. Administrators manage shared household notes. Recalled notes and tool results are sent to the configured provider. Automatic saving preferences guide the model by instruction. Disable memory to remove its tools and automatic recall. Clear history separately to remove conversational references. Entry removal deletes the entry's memory store records.

Uploads are sent inline through HA for the current request and its tool rounds. The transcript retains attachment metadata and may contain quoted data. Treat documents as untrusted. Prompt instructions cannot guarantee protection from indirect prompt injection. Use an assistant with minimal permissions for document review.

Generated downloads are stored with their messages in sidebar history. The authenticated WebSocket checks ownership and access on retrieval. File names never choose filesystem paths. Clearing or trimming messages removes their downloads from chat. Local downloads, traces, provider data and backups have separate lifetimes.

## Sensor history

History access defaults off and uses explicit sensor/binary-sensor grants. Queries require an active authenticated user with entity read permission, use read-only Core Recorder APIs and return state/timestamp or numeric statistic fields without arbitrary attributes. Actor and grant permissions are checked again after reads and before forwarding old tool results. Historical data is sent to the selected ChatGPT account and can remain in private sidebar history or HA traces; revoking access does not erase existing records. Time windows and output are bounded; the underlying Recorder API may still materialize many readings per hourly raw chunk. See [history limits](docs/HISTORY.md).

## Native administrator logs

Native log access defaults off for authenticated administrators. Non-administrators receive no log tools; ordinary household chat remains available when configuration administration is off. Sources are discovered from native APIs, registered logger files and log-shaped files directly in the config directory. No model-supplied URL, arbitrary path, shell command or log mutation is accepted. Supervisor calls use fixed GET endpoints and HA's existing internal credentials, without redirects. Data is bounded and credentials are redacted best-effort before provider output. Third-party log text can still contain unrecognized secrets/private data.

The live Core handler respects existing logger levels and retains at most 5,000 records/512 KB. It is detached when the last enabled account unloads. File/API output windows are bounded; native activity/trace/condensed operations may materialize more data before output trimming. Actor access is rechecked after reads and on later turns with old log context. Sidebar administrator histories remain protected after demotion. Logs can remain in private archives/HA traces after access is disabled. See [log privacy and limits](docs/LOGS.md).


## Alexa

Use a dedicated non-administrator account. Anyone near a paired Echo can access that account's shared chat history and granted tools. The bridge checks the account at setup and on voice requests. Disable the bridge to revoke voice access.
