# Reasoning effort

Choose a level under the model during setup, or open **ChatGPT Assist → Settings → Model & access → Reasoning effort**. Select **Save changes**. Each service has its own setting for sidebar chat, Assist and Alexa, including follow-up requests after tool calls.

- **Model default** lets the provider choose. No effort override is sent.
- **Low** is a useful starting point for voice commands when speed matters.
- **Medium** or **High** may help with complex automations. Higher levels can take longer and consume more usage. The request timeouts and Alexa's spoken character budget still apply.

## Available levels

The dropdown can show **None**, **Minimal**, **Low**, **Medium**, **High**, **Extra high**, **Maximum** and **Ultra**. Ultra requires integration 0.14.2 or newer and appears only if the selected model reports support. Ultra can use considerably more allowance and may exceed voice response timeouts. None explicitly requests no reasoning where supported. It is different from letting the provider decide.

| Connection | How the list is chosen |
| --- | --- |
| ChatGPT device login | The companion app reads supported levels from Codex and checks the selected level before each turn. Long-running Persistent mode is excluded. Choosing Ultra does not enable any additional Home Assistant tools. |
| ChatGPT desktop sign-in | The integration uses reported reasoning levels when present. Otherwise it offers standard settings with known model restrictions. |
| OpenRouter | The integration uses the model's reported effort list. When only general reasoning support is advertised, it offers Low, Medium and High. Actual support can vary by upstream provider. |

When switching models in the sidebar settings, compatible choices carry over. If the selected level is unavailable, the form resets to **Model default** and explains the change. Save to apply it. The native Home Assistant form can show choices for multiple models together and checks the selected combination when you submit.

## Troubleshooting

If the dropdown only shows **Model default**, the model may have no adjustable levels. For device login, check that **both** the ChatGPT Assist integration and the **ChatGPT Assist Device Login** app are on version 0.14.1 or newer. Start the updated app, restart Core after updating the integration and refresh the browser. No new sign-in is needed.

If a provider rejects a level, select **Model default** and save. Changing effort keeps your conversation history, permissions and Alexa pairings.
