# Release notes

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
