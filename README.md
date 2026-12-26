# ChatGPT Assist for Home Assistant

Use your ChatGPT account in the Home Assistant sidebar or as an Assist conversation agent. Start with a simple chat, then optionally ask about sensor history, control exposed devices or review automation changes.

[![Open ChatGPT Assist in Marketplace](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=asadkhalid-softdev&repository=hass-os-chatgpt&category=integration)

[Detailed setup and troubleshooting](docs/INSTALLATION.md) · [Privacy and security](SECURITY.md) · [Release notes](CHANGELOG.md) · [MIT license](LICENSE)

This independent community integration uses [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source). No OpenAI API key is required. Your plan, workspace policy and usage limits determine whether you can authorize requests and which models appear. Messages and requested tool results go to OpenAI. Your existing ChatGPT conversations stay separate.

## Before you start

- Home Assistant administrator access, a recent backup and **HTTPS** access to your instance, for example through Home Assistant Cloud. No new public port is needed for sign-in.
- A ChatGPT account allowed to share plan usage with a locally hosted app.
- A Windows, macOS or Linux computer with a browser and [uv](https://docs.astral.sh/uv/getting-started/installation/). On Windows, use a local NTFS profile. Both the computer and Home Assistant need internet access.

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

## 2. Sign in on the computer running your browser

Marketplace installs the integration on Home Assistant. The login helper runs on your computer because OpenAI redirects the browser back to that computer.

1. If you used Marketplace or HACS, download the [source ZIP](https://github.com/asadkhalid-softdev/hass-os-chatgpt/archive/refs/heads/main.zip) and extract it. Keep the whole folder together.
2. Open PowerShell or Terminal **in the extracted folder containing `scripts` and `custom_components`**. Check that `uv --version` works. If needed, [install uv](https://docs.astral.sh/uv/getting-started/installation/) and reopen your terminal.
3. Run this command. uv downloads Python and the required packages as needed.

   ```sh
   uv run --python 3.12 --script scripts/chatgpt_login.py
   ```

4. Sign in in the browser, choose your workspace if asked, and approve ChatGPT plan usage. Wait for **Sign-in verified** in the terminal.
5. Open the account file in a trusted local text editor. The similarly named `.host.json` file only holds a host identifier.

   | System | Credential file |
   | --- | --- |
   | Windows | `%USERPROFILE%\.config\chatgpt-assist\chatgpt-account.json` |
   | macOS or Linux | `~/.config/chatgpt-assist/chatgpt-account.json` |

> **Keep the JSON private.** It contains live credentials. Disable clipboard sync and history before copying. Never paste it into a chat, issue, online formatter or repository.

## 3. Connect your account and test the sidebar

1. Open Home Assistant **over HTTPS**. Go to **Settings → Devices & services → Add integration** and search for **ChatGPT Assist**.
2. Copy the complete account file contents into **Protected credential file JSON** and select **Submit**.
3. Choose an available model and submit. Close the editor, clear your clipboard, and keep the original file private for [reauthentication](docs/INSTALLATION.md#reauthenticate-or-change-accounts).
4. Refresh the browser and open **ChatGPT Assist** in the sidebar. Ask “What is 12 times 7?” and then “What is half of that?” Expect 84 followed by 42. This checks chat and follow-up context without controlling anything.

If the integration is missing, restart Home Assistant and check the installation path. If authorization expires, run the helper again and import the new JSON promptly. See [troubleshooting](docs/INSTALLATION.md#usage-removal-and-troubleshooting) for other errors.

## 4. Use Assist and optionally control devices

1. Under **Settings → Voice assistants**, add or edit an assistant, select the new **ChatGPT Assist** conversation agent, and save. Choose that assistant in the Assist dialog. Speech recognition and text-to-speech require separate providers.
2. To try device control, open **Settings → Voice assistants → Expose**. Review all entities already exposed to Assist. Start with one noncritical light. Exposed scenes and scripts can affect other devices.
3. Open **Settings → Devices & services → ChatGPT Assist → Configure → Model and permissions**. Enable **Allow reading and controlling exposed entities** and submit.
4. Ask the sidebar for the light's state, then ask it to turn the light on and off. Verify the physical light. If Assist handles commands locally, review **Prefer handling commands locally** in the assistant settings.

## Optional features

Device control, web search, sensor history, administrator logs, configuration administration, direct automation changes and Alexa start **off** on new installations. Existing explicit grants are preserved. Review them after upgrading.

| I want to… | Where to start |
| --- | --- |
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