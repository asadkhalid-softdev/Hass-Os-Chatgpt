# ChatGPT Assist for Home Assistant

Use a ChatGPT account or an OpenRouter API key in the Home Assistant sidebar or as an Assist conversation agent. Start with a simple chat, then optionally ask about sensor history, control exposed devices or review automation changes.

[![Open ChatGPT Assist in Marketplace](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=asadkhalid-softdev&repository=hass-os-chatgpt&category=integration)

[Detailed setup and troubleshooting](docs/INSTALLATION.md) · [Privacy and security](SECURITY.md) · [Release notes](CHANGELOG.md) · [MIT license](LICENSE)

Choose one provider per service. On Home Assistant OS, you can [sign in on your phone](#chatgpt-from-your-phone) with a device code and use the Codex allowance on your ChatGPT plan. The desktop route uses [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source). No OpenAI API key is required. Your plan, workspace policy and usage limits determine whether you can authorize requests and which models appear. Messages and requested tool results go to OpenAI. Your existing ChatGPT conversations stay separate. OpenRouter uses its own billing and forwards requests to model providers. You can connect both by adding separate services.

## Before you start

- Home Assistant administrator access, a recent backup and **HTTPS** access to your instance, for example through Home Assistant Cloud. No new public port is needed for sign-in.
- Either an OpenRouter API key or a ChatGPT account eligible to share plan usage with a locally hosted app.
- For phone sign-in, Home Assistant OS on amd64 or aarch64, the companion app below and a personal ChatGPT Plus or Pro plan.
- For desktop sign-in, a Windows, macOS or Linux computer with a browser. The source option requires [uv](https://docs.astral.sh/uv/getting-started/installation/). On Windows, use a local NTFS profile. Both the computer and Home Assistant need internet access.

## 1. Install on Home Assistant

Choose one method. Then add a service in step 2.

### Marketplace on Core 2026.11 and later

1. Use the Marketplace button above and select your Home Assistant instance. Alternatively, open **Settings → Marketplace → Add from link** and paste this URL.

   ```text
   https://github.com/asadkhalid-softdev/hass-os-chatgpt
   ```

2. Connect GitHub if prompted. Confirm adding the custom repository and choose **Integration** if asked.
3. Install **ChatGPT Assist** from its Marketplace page. Restart Home Assistant if prompted and refresh your browser. Updates appear under **Settings → Updates**.

[Marketplace took over HACS in Core 2026.11](https://contributors.home-assistant.io/marketplace/how-it-works/). You can install by link without waiting for a catalog listing.

### Manual installation on Core 2026.3.4 or later

1. Download the [source ZIP](https://github.com/asadkhalid-softdev/hass-os-chatgpt/archive/refs/heads/main.zip) to your computer and extract it. Keep the folder for step 2.
2. Using your Home Assistant configuration share or file manager, copy the entire `custom_components/chatgpt_assist` folder into your Home Assistant configuration's `custom_components` directory. Create that directory if missing.
3. On Home Assistant OS, verify that `/config/custom_components/chatgpt_assist/manifest.json` exists. Restart Home Assistant. No YAML changes are needed.

On older installations with HACS, you can instead add the same repository URL under **HACS → Custom repositories** as an **Integration**, download **ChatGPT Assist**, then restart.

## 2. Add a service and connect a provider

1. In Home Assistant over HTTPS, go to **Settings → Devices & services → Add integration → ChatGPT Assist**. If already installed, open the integration and add another entry.
2. Enter a service name such as “Kitchen assistant” and submit. The new service appears before it has credentials. It becomes a conversation agent after you save the connection.
3. Under **Services**, select the gear next to the new entry, then **Open settings**. You can also use **Settings** inside the ChatGPT Assist sidebar or open `/chatgpt-assist/settings`. Choose the service at the top.
4. Choose one of the connection methods below. The model picker requires advertised text and image input. OpenRouter models must also offer text output. Models without tool support are marked **Chat only**.

### ChatGPT from your phone

1. On Home Assistant OS, [add this repository to Apps](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fasadkhalid-softdev%2FHass-Os-Chatgpt). To add it manually, open **Settings → Apps → Install app → ⋮ → Repositories** and enter the GitHub URL from step 1. This is separate from installing the integration in Marketplace.
2. Install **ChatGPT Assist Device Login**, turn on **Start on boot** and start the app. Leave it running for chat. The first install builds a container and can take several minutes.
3. Enable **Device code authorization** in ChatGPT security settings if needed. On your phone, open the new service's **Connection → ChatGPT → Sign in with device code** in a browser. Keep this tab open.
4. Tap **Copy code → Open ChatGPT**, check that you are on [OpenAI's device page](https://auth.openai.com/codex/device), enter the code and approve. Only enter codes you requested yourself. Return to the Home Assistant tab. It checks automatically for approval.
5. Choose a model and tap **Save connection** within nine minutes. Send a test message. You can now configure **Model & access**. If you already have a service using desktop sign-in, create a separate entry for device login. Its history and permissions start fresh.

This mode runs the [Codex app server](https://developers.openai.com/codex/app-server/) on Home Assistant OS. It uses the Codex portion of your personal ChatGPT Plus or Pro plan. It never uses an API key or switches to another provider. Before each model turn, it checks that included usage is allowed and blocks requests if credit status is unknown or credits are available. This is a preflight check. OpenAI controls final metering and limits can change during a request. See [Codex pricing](https://developers.openai.com/codex/pricing/).

Device mode supports text, images, text attachments and enabled Home Assistant tools. Web search and PDF input are unavailable in this mode. See [app security and troubleshooting](codex_assist/DOCS.md).

### OpenRouter

1. Select **OpenRouter**. [Create a dedicated API key](https://openrouter.ai/settings/keys) with a spending limit. Check your routing and privacy preferences before granting access to home data.
2. Paste the key and select **Continue**. This checks the key and loads the models available through your OpenRouter account.
3. Choose a model and select **Save connection**. Open chat. You can replace the key later under **Connection**. Revoke the old key in OpenRouter after replacement. Hosted ChatGPT web search is unavailable on this route.

### Connect your ChatGPT account

1. Open Home Assistant over HTTPS on a desktop browser and select **ChatGPT → Use a desktop helper**. Keep the settings tab open. Run the helper on the same computer as your browser.

2. Choose a launch method.

   **Windows x64** — [Download the v0.14.0 helper](https://github.com/asadkhalid-softdev/hass-os-chatgpt/releases/download/v0.14.0/ChatGPT-Assist-Login.exe). Run it once and choose **Yes** to register the sign-in link for your Windows user. The executable is unsigned. Select **Sign in with ChatGPT** in the settings tab and allow the browser to open the helper.

   **macOS, Linux or portable Windows** — [Install uv](https://docs.astral.sh/uv/getting-started/installation/), extract the [source ZIP](https://github.com/asadkhalid-softdev/hass-os-chatgpt/archive/refs/tags/v0.14.0.zip), and run this command from the directory containing both `scripts` and `custom_components`. Leave the terminal open and select **Use a running helper**.

   ```sh
   uv run --python 3.12 --script scripts/chatgpt_login.py --listen
   ```

3. Allow local network access for your trusted Home Assistant site if prompted. Verify the full address shown by the helper, including any port. Cancel if the address differs or you did not initiate sign-in. Select **Continue to ChatGPT**, sign in and approve access.
4. Return to the original settings tab within five minutes. It automatically verifies the result and loads compatible models. Choose a model and select **Save connection**.

If browser policy blocks loopback access, use [Advanced · Import credential JSON](docs/INSTALLATION.md#manual-json-fallback). Never share credentials or sign-in links.

### Choose reasoning effort

All three connection methods show **Reasoning effort** below the model during setup and under **ChatGPT Assist → Settings → Model & access**. Choose **Model default** to let the provider decide, or try **Low** for faster voice replies if available. Available levels vary by model. **Ultra** appears only when the model explicitly lists it. Save changes to apply the choice to sidebar chat, Assist and Alexa.

For phone sign-in, update **ChatGPT Assist Device Login** to **0.14.1** or newer under **Settings → Apps** and start it. Version 0.14.0 of the app only supports the default. You can keep your existing connection. [See how available levels are selected](docs/REASONING.md).

## 3. Test the sidebar

Refresh the browser and open **ChatGPT Assist** in the sidebar. Ask “What is 12 times 7?” and then “What is half of that?” Expect 84 followed by 42. This checks chat and follow-up context without controlling anything.

If the integration is missing, restart Home Assistant and check the installation path. If authorization expires, run the helper again and import the new JSON promptly. See [troubleshooting](docs/INSTALLATION.md#usage-removal-and-troubleshooting) for other errors.

## 4. Use Assist and optionally control devices

1. Under **Settings → Voice assistants**, add or edit an assistant, select the new **ChatGPT Assist** conversation agent, and save. Choose that assistant in the Assist dialog. Speech recognition and text-to-speech require separate providers.
2. To try device control, open **Settings → Voice assistants → Expose**. Review all entities already exposed to Assist. Start with one noncritical light. Exposed scenes and scripts can affect other devices.
3. In the ChatGPT Assist sidebar, open **Settings → Model & access**. Enable **Device control** and select **Save changes**.
4. Ask the sidebar for the light's state, then ask it to turn the light on and off. Verify the physical light. If Assist handles commands locally, review **Prefer handling commands locally** in the assistant settings.

## Updating an existing installation

Install the update in **Settings → Updates** or replace the integration directory for a manual installation. Restart Home Assistant Core to load the updated integration, then refresh your browser. A full host reboot is unnecessary. Existing connections keep their credentials. Device login users update the companion app separately under **Settings → Apps**. The desktop helper is only needed for desktop sign-in or reauthentication. Changing just the desktop helper needs no Home Assistant restart.

## Change the chat theme

Open **ChatGPT Assist → ⋯ → Appearance** and choose **Automatic**, **ChatGPT Light** or **ChatGPT Dark**. Automatic follows Home Assistant's light or dark mode. Chat and settings use their own white and charcoal palettes, independent of the Home Assistant background. Your choice is saved in this browser.

## Connect an Echo

Open **ChatGPT Assist → Settings → Alexa**. Connect your custom skill, choose a dedicated non-administrator voice user and select **Enable & continue**. Open the skill on the Echo. Match its spoken code to the speaker in Alexa Media Player and select **Pair Echo**. If already paired, choose **Test speaker** and check **Recent activity** while asking a question. [Alexa setup and troubleshooting](docs/ALEXA.md#when-alexa-says-there-was-a-problem).

To remove an old connection, select the service in **Settings → Alexa**, then choose **Disconnect Alexa** and confirm. This keeps your chats and assistant sign-in. [Pause voice or unpair one Echo](docs/ALEXA.md#remove-an-alexa-connection).

## Optional features

Device control, web search, sensor history, administrator logs, configuration administration, direct automation changes and Alexa start **off** on new installations. Existing explicit grants are preserved. Review them after upgrading.

| I want to… | Where to start |
| --- | --- |
| Remember preferences across chats | [Enable and manage memory](docs/SIDEBAR_CHAT.md#memory) |
| Upload a document or download a generated file | [Work with files](docs/SIDEBAR_CHAT.md#files) |
| Read or clear conversations | [Sidebar chat](docs/SIDEBAR_CHAT.md) |
| Tune response time and reasoning | [Model settings](docs/REASONING.md) |
| Compare yesterday's temperatures | [Sensor history and statistics](docs/HISTORY.md) |
| Search the web with citations | [Internet search](docs/WEB_SEARCH.md) |
| Review automation or dashboard changes | [Configuration permissions and backups](docs/ADMINISTRATION.md) |
| Investigate Home Assistant errors | [Administrator logs and redaction limits](docs/LOGS.md) |
| Ask questions through a paired Echo | [Alexa setup with a dedicated non-admin user](docs/ALEXA.md) |

Keep direct automation changes off for manual review. Logs may contain private information even after redaction. Anyone within speaking distance of a paired Echo can use the selected user's shared history and permissions. Read the [security model](SECURITY.md) before granting access.

## Reporting problems

Include the integration version, Core version, installation method, steps to reproduce and a sanitized error code. Use sample entity names. Keep credentials, household data, logs and screenshots of private settings out of issues. See [security reporting](SECURITY.md#reporting) for sensitive findings.