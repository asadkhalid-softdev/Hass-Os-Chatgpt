# Alexa voice bridge

The custom HTTPS skill endpoint runs inside ChatGPT Assist. No Lambda, cloud bridge,
separate add-on, or HA bearer token is required. It is disabled until an administrator
enables it and pairs the originating Alexa account and each Echo.

## Behavior

Alexa recognizes the utterance and sends the question slot, locale, account and device
identifiers in a signed request. The integration verifies it, persists a deduplication
record, schedules work in Home Assistant, and immediately closes the skill with
“Let me check.” Generation does not wait inside the skill request.

Alexa and the sidebar share the configured HA user/assistant's conversation session
and saved model context. New voice questions can refer to earlier sidebar or voice turns.
The current voice turn receives additional voice-specific instructions, which are removed
from the active session afterward so normal chat retains its usual response style.
Alexa answers directly without follow-up or clarification questions.
The prompt includes Home Assistant's current local timestamp and configured timezone.
Unspecified periods use the current calendar period (for example, an unspecified month
means the current month); a named month without a year uses the current year. Explicit
dates and relative periods such as last month take priority. Latest/last-event questions
use actual available readings/history, never invented timestamps. Ambiguous informational
requests use reasonable assumptions; unresolved action targets are declined without a
follow-up question. These are model instructions, not a guarantee of model compliance.

The user question and answer are appended to the selected HA user's existing sidebar
transcript, labelled Alexa. Voice user messages begin with `via-Alexa: ` in both the
transcript and new model context. The prefix identifies the source and grants no extra
authority. The sidebar refreshes external messages automatically without changing its
composer. Ordinary chat turns can refer to new Alexa turns, too.

History remains scoped to the configured HA user and assistant. All paired Echos using
that configuration share this context, including that user's earlier private sidebar
messages. Clearing sidebar history resets the shared conversation. Requests are serialized
with sidebar sends so simultaneous turns cannot overwrite each other.

Normal sidebar messages retain their existing conversation behavior and never trigger
Alexa notification delivery.

Only the originating device's explicitly paired `alexa_media` entity receives the reply,
through `notify.alexa_media` with `type: tts`. No “last called” lookup or broadcast fallback
is used. The notification does not reopen the microphone. Ask the skill again for another
question; it will use the shared conversation history.

## Home Assistant setup

1. Update the integration and restart Home Assistant.
2. Ensure Alexa Media Player is installed, authenticated, and provides the
   `notify.alexa_media` service. Test its TTS action on the intended Echo.
3. Open **ChatGPT Assist → Settings**, choose the service that should answer and select **Alexa**. For a service with existing pairings, first try **Test speaker**. A fixed test sentence should play on that Echo. No model request or chat entry is created.
4. For a new connection, open [Alexa Developer Console](https://developer.amazon.com/alexa/console/ask) and follow [the skill instructions](#alexa-developer-console) below. Copy the HTTPS endpoint shown in Settings. If only the path appears, prepend the public HTTPS address of your Home Assistant instance. The endpoint must be reachable by Amazon.
5. On the console's skills list, copy your custom skill ID. It starts with `amzn1.ask.skill.`. Paste it into ChatGPT Assist, choose a dedicated non-administrator voice user and select **Enable & continue**. Leave configuration access off for this service. Anyone near a paired Echo can use the selected user's permissions and shared history.
6. On one physical Echo, say “Alexa, open” followed by your invocation name. The speaker reads a six-digit code. Match it to the code that appears automatically in the panel. Select that Echo's Alexa Media Player entity and choose **Pair Echo**. The developer simulator is a separate device.
7. Select **Test speaker**, then ask a harmless question through the skill. Check **Recent activity** to see how far the request got. Repeat for other Echos.
8. To change where a reply plays, expand **Change or unpair** and choose another speaker.

## Remove an Alexa connection

Open **ChatGPT Assist → Settings**, select the service with the old connection, then open **Alexa**.

- To pause all Echos and keep the pairings, select **Disable voice access**.
- To remove one Echo, expand **Change or unpair** on its card and select **Unpair Echo**. When voice is off, expand **Remove pairing** instead.
- To start over or switch Amazon accounts, scroll to **Disconnect Alexa** and confirm the service name. This clears the saved skill, voice user, Amazon account link and all Echo pairings for that service, even when voice is off. Your assistant sign-in, chats, other services, Amazon developer skill and Alexa Media Player setup stay in place.

To reconnect, select **Enable & continue** after entering the skill ID and choosing the voice user. Once voice is enabled, open the skill on each Echo to get a new code.

These settings are stored separately from normal model/chat options; saving them does
not reset the stable sidebar configuration or reload the conversation agent.

## Alexa Developer Console

For skill **House Helper**, invocation **house helper**:

1. Use a **Custom** interaction model and a self-hosted **HTTPS** endpoint.
2. Under **Interaction Model → JSON Editor**, import [en-US.json](alexa/en-US.json), save
   and build. Keep your preferred invocation name when importing. The supplied name is
   `house helper`. It uses `QuestionIntent` with an `AMAZON.SearchQuery` slot named
   `question`, a dialog model with manual delegation, and a bare `{question}` **slot sample**.
   Import the whole model, including `dialog` and `prompts`; these are required by the
   integration's `Dialog.ElicitSlot` response. The bare sample is not an intent sample.
   The supplied model is English (US), matching the current skill. Other Echo locales
   require their own translated model.
3. Under **Endpoint**, choose HTTPS and set Default Region to:

   ```text
   https://ha.example.com/api/chatgpt_assist/alexa
   ```

   Replace `ha.example.com` with your own public Home Assistant domain.
   Select the trusted certificate-authority option for your publicly trusted TLS certificate
   (for example, a Let's Encrypt certificate). Save. Do not enter an HA token in this URL.
4. Enable **Development** under **Test**. In the Alexa app, use **Your Skills → Dev** and
   enable the skill with the same Amazon account as the Echo. Public publication and
   OAuth account linking are not needed for this paired private installation.
5. Open the skill and pair devices as above. Then try:

   - “Alexa, ask house helper what's the bedroom temperature.”
   - “Alexa, ask house helper to tell me the average bedroom temperature last night.”

### Natural questions

Build the interaction model in the Alexa Developer Console before testing.
After “Alexa, open house helper”, the short “What would you like to know?” prompt
explicitly elicits the entire question slot. Ask naturally, for example:

- “When was the last time office heater turned on?”
- “How long was the office heater on yesterday?”
- “Compare the bedroom and kitchen temperatures.”
- “Is the bedroom warmer than yesterday?”

Help, fallback, and empty questions re-enter question collection. Stop and cancel
still end the session. A valid question immediately closes the session with
“Let me check”, followed by the asynchronous reply as before.

One-shot requests (e.g. “Alexa, ask house helper when was the last time the office heater
turned on”) have broader carrier patterns, but remain dependent on Alexa intent
recognition. Carrier words may be omitted from their question slot. The open-then-ask
flow is preferred for capturing the complete question. This is still Alexa speech
recognition, not a raw audio or guaranteed verbatim transcript feed; misrecognition,
Alexa built-in commands, and session timeouts can still interrupt collection.

References: [Dialog directives](https://developer.amazon.com/en-US/docs/alexa/custom-skills/dialog-interface-reference.html),
[SearchQuery slot rules](https://developer.amazon.com/en-US/docs/alexa/custom-skills/slot-type-reference.html).
Verify recognition on the actual Echo after updating both sides.

NGINX Home Assistant SSL proxy should already forward this `/api/` path to HA. No new
port or service route is needed. Verify public port 443, a valid full certificate chain,
and that NGINX preserves `SignatureCertChainUrl` and `Signature-256`. An ordinary browser
GET to the endpoint is not a valid test: the endpoint accepts only signed POSTs.

## Spoken length

**450 characters is our default conservative budget, not a verified Amazon API maximum.**
It is configurable between 200 and 1,000 characters. The model is instructed to provide
a short plain-text spoken answer within this budget. The delivery code additionally
removes Markdown, links and markup, escapes XML, and caps the final payload. Oversized
answers get a shortened spoken version with a chat reference; the full generated answer
remains in the sidebar, subject to its existing 16,000-character storage bound.

Amazon documents a 10,000-character limit for a custom skill's normal `outputSpeech`;
that is a **different delivery API** from Alexa Media Player notifications. We found no
authoritative published maximum for Alexa Media Player's unofficial TTS notification
path. Do not claim the skill limit applies to notifications. Validate the configured
budget on the target devices/region and lower it if necessary.

- [Amazon skill speech limits](https://developer.amazon.com/en-US/docs/alexa/custom-skills/guidelines-ux-amazon-polly-skills.html)
- [Alexa Media Player notification implementation](https://github.com/alandtse/alexa_media_player/blob/dev/custom_components/alexa_media/notify.py)
- [AlexaPy documentation and unofficial API caveat](https://alexapy.readthedocs.io/en/stable/index.html)

## When Alexa says there was a problem

If **Enable & continue** leaves the page showing **Voice off**, check that you selected the right service. After an integration update, restart Home Assistant Core and refresh the page. If you see **Voice status unavailable**, select **Check again**. If your Echo is already listed as paired, try **Test speaker** before removing it.

Leave **ChatGPT Assist → Settings → Alexa** open while you try a harmless question. Say “Alexa, open” followed by your skill's invocation name. After the prompt, ask “What is two plus two?” The skill should say “Let me check.” The final answer arrives separately through Alexa Media Player.

| What you see in Recent activity | What to check |
| --- | --- |
| Nothing new | Check the selected service, skill ID, HTTPS endpoint, development mode and Amazon account. Unsigned or unauthorized requests do not appear. |
| Skill opened, then nothing | Check the Alexa Developer Console test request for `QuestionIntent` and the `question` slot. Import the entire interaction model for the correct language, keep your invocation name and rebuild. |
| Alexa rejected the response or timed out | Check the interaction model, external HTTPS access and proxy delays. Look for an error in the skill's test console. |
| Voice access blocked | Check that the selected user is active and is not an administrator. A service with configuration access enabled is restricted to administrators. Use a separate service if you need both. |
| Question accepted, then assistant error | Open the voice user's sidebar history for the provider error. Check model availability and the provider connection. |
| Reply sent but nothing played | Use **Test speaker**. Check the pairing, Alexa Media Player sign-in, volume and Do Not Disturb. Notification submission does not confirm playback. |

Recent activity shows up to six timestamped events in memory per service. It clears when the service unloads. It excludes questions, replies, skill IDs, Amazon identifiers and raw Amazon errors. If sharing diagnostics, send only the relevant status text.

## Security and failure handling

- SHA-256 request signatures over the original HTTP body, trusted certificate chains,
  `echo-api.amazon.com` certificate identity/expiry, timestamps within 150 seconds, and
  exact skill/account/device authorization. Signing certificates can only be fetched
  from HTTPS `s3.amazonaws.com/echo.api/…pem`, without redirects, bounded to 32 KB.
- Four concurrent intake requests, two certificate verifications, 32 discovered pairing
  candidates, four background jobs, and one job per Echo at a time. Question length is
  capped at 4,000 characters. Requests are capped at 32 KB and intake at six seconds.
- Accepted request IDs are hashed and persisted for 24 hours (up to 1,024 daily jobs).
  Alexa retries do not repeat generation, device actions or notifications. Pending jobs
  are not rerun after HA restart. Background work is cancelled when its entry unloads.
- Delivery rechecks the selected HA user, configuration snapshot and Echo mapping.
  Chat delivery metadata reports notification submission or failure. Submission does
  not prove that a physical speaker played it: Amazon, offline devices, DND or expired
  Alexa Media Player authentication can prevent playback. No automatic TTS retry is made.
- A failed model request can follow successful tool actions. Check device state before
  submitting the same question again. This endpoint does not bypass existing tool grants.

The handler uses `requires_auth=False` only for this one route because Alexa does not
send HA's normal authorization header. Amazon signature verification and explicit
pairing replace that middleware on this route; existing HTTP/WebSocket routes stay
authenticated. Certificate validation runs off HA's event loop. No signing headers,
questions, provider tokens or certificate bodies are logged by the bridge.

## Live verification checklist

- Enable and pair one real Echo; confirm an unpaired Echo cannot trigger inference.
- Ask for a known sensor reading; check that only the requesting Echo speaks it and
  the same user/answer appear in the selected user's open sidebar.
- Put a harmless fact in sidebar chat, ask Alexa about it, then ask a sidebar follow-up
  about the voice reply. Confirm shared context and the `via-Alexa:` prefix.
- Clear sidebar history and confirm Alexa no longer receives that context.
- Send a normal sidebar message; confirm it stays silent on every Echo and normal chat
  context continues to work.
- Try a slow historical question; confirm the skill closes promptly and the eventual
  answer arrives by TTS.
- Test a long answer, notification failure and bridge disablement during generation.

Automated tests cover signed HTTP requests using a local test CA, tampering, timestamps,
SSRF rejection, account/device pairing, replay/reload, history isolation, voice-only
instructions, transcript visibility, length budgets and delivery failure. Live Amazon
signature/certificate compatibility and physical Echo playback need the installed update.
