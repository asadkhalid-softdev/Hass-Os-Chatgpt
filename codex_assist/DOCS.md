# ChatGPT Assist Device Login

Use this app with ChatGPT Assist on Home Assistant OS (amd64 or aarch64). Keep it running with **Start on boot** enabled. It runs Codex for sign-in and every model turn. No app options, API key, inbound network port or desktop computer are required.

## Pair from your phone

1. Install or update ChatGPT Assist through Marketplace and restart Home Assistant Core. Install and start this app under **Settings → Apps**.
2. Open **Settings → Devices & services → ChatGPT Assist**, add a new service and give it a name. Existing services keep their original authentication method.
3. Choose the gear next to this service, then **Open settings → ChatGPT → Sign in with device code**.
4. Copy the code, open [OpenAI's device page](https://auth.openai.com/codex/device) and approve your own sign-in. Return to the same Home Assistant tab, choose a model and save within nine minutes. Review permissions before enabling home control.

## Reasoning effort

With both the integration and this app on 0.14.1 or later, open **ChatGPT Assist → Settings → Model & access**. Choose a model, select **Reasoning effort** and save. You can also choose the level during setup. **Model default** leaves the choice to Codex. Changing effort does not require signing in again.

## Troubleshooting

- **App unavailable** — Check that this app is running and both the integration and app are up to date. Restart the app if the local connection was interrupted.
- **Code rejected** — Enable device code authorization in ChatGPT security settings. Check the [official instructions](https://developers.openai.com/codex/auth/#login-on-headless-devices). Start a new sign-in if the code expired.
- **Usage blocked** — This mode supports personal Plus and Pro plans. It checks the Codex allowance before each model turn and stops if the provider cannot confirm included usage, a limit has been reached or credits are available. It cannot enforce a billing cap during an in-flight turn. Check [Codex usage and pricing](https://developers.openai.com/codex/pricing/). There is no API fallback.
- **Session lost** — Create a new service and sign in again. Check it works before removing any older service. Removing a service can erase its local history.

## Privacy and removal

The app needs write access to the shared folder for a local Unix socket. Only install it alongside apps you trust with this access. Codex stores credentials and runtime data in the app's private data directory. Protect Home Assistant and app backups. Chat content, attachments and enabled tool data can be sent to OpenAI. Keep codes, logs and account files private.

Remove the service while the app is running to clean up its local session. Revoke account access separately in ChatGPT. Uninstall the app if no services use it.
