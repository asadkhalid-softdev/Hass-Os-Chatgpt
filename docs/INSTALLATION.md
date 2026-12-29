# Installation and account setup

Start with the [step-by-step installation instructions](../README.md#1-install-on-home-assistant). They cover Marketplace, manual installation and older HACS installations. Back up your configuration first. Manual installs need the full folder at `/config/custom_components/chatgpt_assist/`, including frontend assets and translations.

For OpenRouter, follow [the API key setup](../README.md#openrouter). This only requires a key and outbound HTTPS to OpenRouter. For ChatGPT on your phone, follow [device sign-in](../README.md#chatgpt-from-your-phone) and [the companion app guide](../codex_assist/DOCS.md). The remaining sign-in instructions cover the desktop helper.

Both Home Assistant and the computer running the helper need HTTPS access to `auth.openai.com` and `api.openai.com`. Use a secure HTTPS connection to the Home Assistant UI. Administrator access is required.

## Automatic sign-in

Follow [Connect your ChatGPT account](../README.md#connect-your-chatgpt-account) for the standard setup. The helper listens on the browser computer at `127.0.0.1:14551` for one sign-in. Do not expose this port on your router. Close a previous helper before retrying. The browser may require permission to contact local devices. If the browser blocks it, try a desktop browser or the manual method below.

Windows installation copies the executable under `%LOCALAPPDATA%\ChatGPT Assist` and registers `chatgpt-assist://` under the current user's `Software\Classes`. It does not run at startup. Rerun a newer executable and select Yes to update the registered helper. Portable mode needs no registration.

## Manual JSON fallback

Open **Settings → Devices & services → Add integration → ChatGPT Assist** over HTTPS first. Name the service, open its gear, choose **Open settings → ChatGPT → Use a desktop helper**, and expand **Advanced · Import credential JSON**. On Windows x64, you can [download the standalone helper](https://github.com/asadkhalid-softdev/hass-os-chatgpt/releases/download/v0.14.0/ChatGPT-Assist-Login.exe) and choose **No** at the installation prompt for manual sign-in. The executable is unsigned. Compare the output of `Get-FileHash .\ChatGPT-Assist-Login.exe -Algorithm SHA256` with [SHA256SUMS.txt](https://github.com/asadkhalid-softdev/hass-os-chatgpt/releases/download/v0.14.0/SHA256SUMS.txt) to check the download.

For the Python option, keep the entire repository available on this computer, including `scripts/` and `custom_components/`. The helper shares the integration's OAuth validation code.

With `uv`, run this **single line** from the repository directory. It works in PowerShell and Bash; the script declares its own dependencies and skips project discovery:

```text
uv run --python 3.12 --script scripts/chatgpt_login.py
```

The helper supports Python 3.12 or newer. Requesting 3.12 also works with older uv releases whose Python 3.14 downloads may still be prereleases. `uv` downloads the requested Python version if needed. See [uv's script documentation](https://docs.astral.sh/uv/guides/scripts/) for inline dependency handling.

If you prefer a virtual environment, install `scripts/requirements.txt` and run `scripts/chatgpt_login.py` with that environment's Python.

A browser opens the OpenAI authorization page. Sign in, select the intended workspace if requested, and authorize the app to use your ChatGPT plan. The page redirects to `http://127.0.0.1:<port>/auth/callback`. On **You’re signed in**, select **Copy credentials**. Return to the open Home Assistant form and paste the JSON. If copying is blocked, select **Show JSON** and copy the selected text. The helper allows five minutes for sign-in. The verified page clears its contents after five more minutes. Closing the helper window after successful verification is normal.

If the browser does not open:

```bash
uv run --python 3.12 --script scripts/chatgpt_login.py --no-browser
```

Open the printed URL in a browser on the **same computer**. In WSL, Windows-to-WSL localhost forwarding must work; if it does not, use a Linux/macOS desktop browser or fix forwarding. Do not run the helper inside the HA server or a remote SSH session unless the browser and callback listener share working loopback networking.

## Protected file fallback

If the page expired or closed, use the saved file. On Windows, use a local NTFS folder in your user profile, not a shared/FAT drive. The default account file is `%USERPROFILE%\.config\chatgpt-assist\chatgpt-account.json`. After sign-in, open it in PowerShell with:

```powershell
notepad "$HOME\.config\chatgpt-assist\chatgpt-account.json"
```

On Linux/macOS/WSL, the helper saves:

```text
~/.config/chatgpt-assist/chatgpt-account.json
~/.config/chatgpt-assist/chatgpt-account.host.json
```

The account file contains access, refresh and ID tokens. The host file holds a stable opaque host ID. Neither belongs in source control. Credentials must be imported while the access token is valid; if the import says they expired, sign in again.

For another account/workspace, use a distinct output path:

```bash
uv run --python 3.12 --script scripts/chatgpt_login.py --output ~/.config/chatgpt-assist/chatgpt-account-second.json
```

Running against an existing account file reauthorizes its saved registration. To create a different registration, choose a new output path. Never run two sign-in helpers against the same file simultaneously.

## Import into Home Assistant

1. Access the HA UI over your secure HTTPS connection as an administrator.
2. Go to **Settings → Devices & services → Add integration**.
3. Search for **ChatGPT Assist**. Name the service, then select its gear and **Open settings → ChatGPT → Use a desktop helper**. If you already added the service, reopen it instead of creating another.
4. Paste the complete JSON from **Copy credentials** or the protected account file into **Advanced · Import credential JSON**. Select **Import credentials**.
5. Select one of the models returned for your ChatGPT account. Select **Save connection**.
6. Clear your clipboard, close the credential editor, and keep any retained file in a private directory. Delete temporary transferred copies and disable clipboard history/sync for this transfer.

The field is masked, but masking is not encryption. The integration revalidates the signed access token before saving. HA keeps its own stable host ID; importing a laptop file cannot overwrite it. Copied sessions currently have the host-attribution limitations described in OpenAI's self-hosted guide.

After import, **HA must be the sole process refreshing this session**. The helper performs fresh authorization rather than refreshing the imported session. Keep the registration file protected if you retain it for future reauthorization.

## Optional — enable home access and choose the assistant

1. Open **Settings → Voice assistants → Expose** and expose only the devices/entities you intend the model to access. Start with one noncritical light.
2. Open the **ChatGPT Assist** integration's **Configure** options.
3. Enable **Allow reading and controlling exposed entities** and save. This also gives Assist's exposed home context to the model.
4. Under **Settings → Voice assistants**, add or edit an assistant. Select the **ChatGPT Assist** conversation agent. If you have several accounts, identify the correct integration entry/entity.
5. For voice, choose your speech-to-text and text-to-speech providers. This integration supplies the conversation agent only.
6. Choose that assistant in the Assist dialog or on your voice device. If commands must reach the model, review **Prefer handling commands locally**; enabling it may let HA handle ordinary commands without contacting ChatGPT.

The built-in Assist API performs supported intents, such as changing lights or supported temperatures. Administrative edits are outside its scope. An exposed script or scene can run its configured actions: review it carefully.

## Verify your installation

- With home access **off**, ask a general question and then a follow-up; confirm the answer retains context. Ask for a device action and verify nothing happens through this agent.
- Expose one test light and enable access. Ask its state, turn it on and then off, and check the real device state and HA's activity/logbook.
- Ask to control an **unexposed** entity. Verify the agent cannot resolve/control it through Assist. Exposure may include areas/scenes/scripts that indirectly control devices, so check those too.
- Ask for an ambiguous action. Confirm clarification before relying on it for important devices.
- Restart HA and ask another question to verify credentials survive restart.
- After access-token renewal, restart again and verify the rotated session survives.
- Revoke the app in ChatGPT Settings, then confirm model requests fail and HA offers reauthentication.

No real device/account verification was performed during development. Complete these checks before relying on this initial release.

## Reauthenticate or change accounts

Manual sign-in saves a protected registration file. If you have it, run the manual helper with the same file and paste the new credential JSON into Home Assistant's reauthentication form. A different signed account or client ID is rejected.

Automatic sign-in for a new service does not save a desktop registration file. If the grant is revoked and you have no saved registration, add and verify a new service before retiring the old one. Service history, permissions and memories do not migrate automatically. Disconnect unused authorizations in ChatGPT settings.

## Usage, removal and troubleshooting

Review plan access and usage at [ChatGPT Settings → Usage](https://chatgpt.com/settings/usage). Plan-sharing limits can stop inference and are separate from API-key billing.

Remove the integration entry to delete local config credentials and its rotated-token store. Removal attempts session revocation; if it cannot confirm revocation, HA creates a notification asking you to disconnect the app in ChatGPT Settings. Uninstall the directory after removing entries and restart HA. Also delete any retained helper credential files when no longer needed.

| Problem | Check |
| --- | --- |
| Sign-in denied or plan permission missing | Authorize ChatGPT plan use; check account/workspace eligibility and policy. |
| Helper reports a token-verification failure | Share only the bracketed reason code (for example `audience_mismatch` or `nonce_mismatch`). Never share tokens or credential JSON. |
| Credentials rejected | Sign in again; import before access-token expiry; use the complete JSON and same registration for reauth. |
| No models available | OpenAI did not return eligible visible models for this account. Check workspace policy. |
| Usage limit or incomplete response | The integration reports a bracketed provider code. Share that code and the selected model; review ChatGPT Usage only when the code indicates a usage limit. Check device state before retrying. |
| Assistant cannot see a device | Enable home access, expose the entity, assign appropriate names/areas, and check Assist supports its intent. |
| Integration absent | Check `/config/custom_components/chatgpt_assist/manifest.json`, HA version, dependencies and restart. |
| OAuth localhost callback cannot connect | Run the helper on your browser's computer; check local firewall/WSL forwarding. |

Diagnostics include only model choice, access enabled, version and host ID. Do not share account files, `.storage` contents, HTTP traces or raw conversation logs.
