# Release notes

## 0.15.3

- Selecting **ChatGPT Assist** in the Home Assistant sidebar while in Settings now returns to chat without a page refresh. Browser Back and Forward also switch between these views.
- Restart Home Assistant Core after updating the integration, then refresh your browser once. The Device Login app does not need an update.

## 0.15.2

- Alexa settings now check live voice status after **Enable & continue**. If the check fails, the page offers **Check again** instead of reporting success.
- Use **Disconnect Alexa** to clear the selected service’s saved skill, Amazon account link and Echo pairings. You can also unpair an individual Echo while voice access is off.
- Restart Home Assistant Core after updating the integration, then refresh your browser. The Device Login app does not need an update.

## 0.15.1

- Choose **Automatic**, **ChatGPT Light** or **ChatGPT Dark** from the chat's **⋯ → Appearance** menu or the settings header. The choice is saved locally in the browser.
- Chat and settings use independent white and charcoal backgrounds. Automatic follows the Home Assistant mode without importing its theme colors.
- Restart Home Assistant Core after updating the integration, then refresh your browser. The Device Login app does not need an update.

## 0.15.0

- Connect Alexa with guided setup, automatic pairing-code discovery and individual Echo controls. Existing pairings stay in place.
- Use **Test speaker** to check Alexa Media Player without asking the model. **Recent activity** shows verified skill, access, assistant and speaker events without recording question text in the activity view.
- Give a spoken explanation when Home Assistant blocks a paired question or cannot save it in time. Handle Alexa session-end errors and structured question slots.
- Update the integration, restart Home Assistant Core and refresh the browser. No Device Login app update is required. [Alexa troubleshooting](https://github.com/asadkhalid-softdev/Hass-Os-Chatgpt/blob/main/docs/ALEXA.md#when-alexa-says-there-was-a-problem).

## 0.14.2

- Choose **Reasoning effort** during setup and under **Model & access** for ChatGPT device login, ChatGPT desktop sign-in and OpenRouter. **Ultra** is available only on models that explicitly report it.
- After updating the integration, restart Home Assistant Core and refresh the browser. For device login, update and start the **ChatGPT Assist Device Login** app under **Settings → Apps**. Version **0.14.1** of that app already supports this release.

## 0.14.1

- Choose **Reasoning effort** during setup and in **Model & access** for ChatGPT device login, ChatGPT desktop sign-in and OpenRouter. Switching models keeps a compatible level and explains when it resets to default.
- Device login users should update **ChatGPT Assist Device Login** under **Settings → Apps** as well as the integration. Start the updated app, restart Home Assistant Core after the integration update and refresh the browser. Existing connections stay signed in.

## 0.14.0

- Sign in on a phone with an OpenAI device code. No desktop helper, credential JSON or API key is needed for this mode.
- On Home Assistant OS, [add the Apps repository](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fasadkhalid-softdev%2FHass-Os-Chatgpt), install and start **ChatGPT Assist Device Login**, then add a new ChatGPT Assist service. Choose **ChatGPT → Sign in with device code**.
- Use included Codex usage on personal ChatGPT Plus and Pro plans. Requests pause if included usage cannot be confirmed or credits are available. Supports text, images and permitted Home Assistant tools.
- Existing services keep their sign-in method. Restart Home Assistant Core after updating and refresh the browser. [Setup instructions](https://github.com/asadkhalid-softdev/Hass-Os-Chatgpt#chatgpt-from-your-phone).

## 0.13.0

- Sign in using a local callback helper and load models automatically in the initiating tab. Manual JSON import remains available under Advanced.
- Add a named service before connecting ChatGPT or an OpenRouter key.
- Choose models with both image and text input. Label OpenRouter models without tools.
- Manage the connection, permissions, Alexa and configuration reviews from one settings page.

## 0.12.0

- Redesigned the sidebar for desktop and mobile with a centered composer, starter prompts and file cards.
- Added opt-in personal memory, model tools for recall and editing, and administrator-managed household notes.
- Added inline uploads and private downloads for files created in a chat.

## 0.11.0

- Start in Devices & services and leave the setup window open. Sign in with the Windows helper or Python script, then copy credentials from the verified local page into Home Assistant.
- The page masks JSON, offers manual copying and clears its contents after five minutes. Clear your clipboard separately.
- Existing connections need no new sign-in. Restart Home Assistant after updating the integration and refresh the browser.

## 0.10.0

- Initial public distribution with Marketplace and manual setup instructions.
- Administrator logs and direct automation changes require explicit opt-in. Check existing settings after upgrading.
- Alexa requires a non-administrator account. Reconfigure any existing bridge that used an administrator.
- Log redaction now removes the whole cookie header, including additional values.
