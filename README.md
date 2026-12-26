# ChatGPT Assist for Home Assistant

Use your ChatGPT account in the Home Assistant sidebar or as an Assist conversation agent. Start with a simple chat, then optionally ask about sensor history, control exposed devices or review automation changes.

[![Open ChatGPT Assist in Marketplace](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=asadkhalid-softdev&repository=hass-os-chatgpt&category=integration)

[Detailed setup and troubleshooting](docs/INSTALLATION.md) · [Privacy and security](SECURITY.md) · [Release notes](CHANGELOG.md) · [MIT license](LICENSE)

This independent community integration uses [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source). No OpenAI API key is required. Your plan, workspace policy and usage limits determine whether you can authorize requests and which models appear. Messages and requested tool results go to OpenAI. Your existing ChatGPT conversations stay separate.

## Before you start

- Home Assistant administrator access, a recent backup and **HTTPS** access to your instance, for example through Home Assistant Cloud. No new public port is needed for sign-in.
- A ChatGPT account allowed to share plan usage with a locally hosted app.
- A Windows, macOS or Linux computer with a browser. The source option requires [uv](https://docs.astral.sh/uv/getting-started/installation/). On Windows, use a local NTFS profile. Both the computer and Home Assistant need internet access.

## 1. Install on Home Assistant

Choose one method. Both require the computer sign-in in step 2.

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

## 2. Connect your ChatGPT account

1. On your computer, open Home Assistant **over HTTPS**. Go to **Settings → Devices & services → Add integration → ChatGPT Assist**. Leave the **Credential JSON** form open.
2. Run the helper on the same computer as your browser. Choose one option below. The helper uses a local browser callback, so it cannot run on a separate Home Assistant server.

   **Windows x64** — [Download ChatGPT-Assist-Login.exe](https://github.com/asadkhalid-softdev/hass-os-chatgpt/releases/download/v0.11.0/ChatGPT-Assist-Login.exe) from this project's GitHub release and launch it. No Python installation is needed. The executable is unsigned. If you prefer to run from source, follow the next option.

   **macOS, Linux or Windows** — [Install uv](https://docs.astral.sh/uv/getting-started/installation/), download and extract the [source ZIP](https://github.com/asadkhalid-softdev/hass-os-chatgpt/archive/refs/tags/v0.11.0.zip), and open a terminal in the folder containing both `scripts` and `custom_components`. Run the following command and keep the terminal open while signing in.

   ```sh
   uv run --python 3.12 --script scripts/chatgpt_login.py
   ```

3. Sign in with ChatGPT in the browser, choose your workspace if asked, and approve plan usage. The browser returns to a local page on `127.0.0.1`. Wait for **You’re signed in**.
4. Disable clipboard history and sync. Select **Copy credentials**. If your browser blocks copying, select **Show JSON**, then copy the entire selected text manually.
5. Switch back to the Home Assistant form you left open. Paste into **Credential JSON**, select **Submit**, choose an available model and submit again.
6. Clear the clipboard and close the helper page. Keep the protected file private for [reauthentication](docs/INSTALLATION.md#reauthenticate-or-change-accounts).

> **Never share the JSON.** The page clears its contents after five minutes. This does not clear your clipboard or remove the saved file. If you closed the page, use the [protected file fallback](docs/INSTALLATION.md#protected-file-fallback).

## 3. Test the sidebar

Refresh the browser and open **ChatGPT Assist** in the sidebar. Ask “What is 12 times 7?” and then “What is half of that?” Expect 84 followed by 42. This checks chat and follow-up context without controlling anything.

If the integration is missing, restart Home Assistant and check the installation path. If authorization expires, run the helper again and import the new JSON promptly. See [troubleshooting](docs/INSTALLATION.md#usage-removal-and-troubleshooting) for other errors.

## 4. Use Assist and optionally control devices

1. Under **Settings → Voice assistants**, add or edit an assistant, select the new **ChatGPT Assist** conversation agent, and save. Choose that assistant in the Assist dialog. Speech recognition and text-to-speech require separate providers.
2. To try device control, open **Settings → Voice assistants → Expose**. Review all entities already exposed to Assist. Start with one noncritical light. Exposed scenes and scripts can affect other devices.
3. Open **Settings → Devices & services → ChatGPT Assist → Configure → Model and permissions**. Enable **Allow reading and controlling exposed entities** and submit.
4. Ask the sidebar for the light's state, then ask it to turn the light on and off. Verify the physical light. If Assist handles commands locally, review **Prefer handling commands locally** in the assistant settings.

## Updating an existing installation

Install the update in **Settings → Updates** or replace the integration directory for a manual installation. Restart Home Assistant Core to load the updated integration, then refresh your browser. A full host reboot is unnecessary. Existing connections keep their credentials. Download the new helper only for a new sign-in or reauthentication. Changing just the desktop helper needs no Home Assistant restart.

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