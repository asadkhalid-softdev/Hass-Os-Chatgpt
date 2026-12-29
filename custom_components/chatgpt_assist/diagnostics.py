"""Explicit diagnostics allowlist; no credentials, prompts, or entity data."""


async def async_get_config_entry_diagnostics(hass, entry):
    return {
        "integration_version": "0.15.0",
        "model": entry.options.get("model"),
        "control_enabled": entry.options.get("control", False),
        "provider": entry.data.get("provider", "chatgpt"),
    }
