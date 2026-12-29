# Sidebar chat

The integration adds **ChatGPT Assist** to the Home Assistant sidebar. The frontend is bundled with the integration; no separate dashboard card, external scripts or additional sign-in is needed.

## Open the chat

1. Complete [installation and account setup](../README.md) first.
2. Restart Home Assistant and refresh your browser tab.
3. Click **ChatGPT Assist** in the sidebar. Its direct path is `/chatgpt-assist`.
4. If you have multiple available account registrations, select the assistant above the messages. The most recently used assistant is offered first after a page reload.

The panel uses your existing ChatGPT conversation agent, model and permissions. The header indicates administrator log access and direct automation updates when available. Direct automation mode can apply requested changes without a separate dialog; dashboard changes still require Configure review. Assist and voice pipelines continue to work. Selecting an assistant switches to that account’s own history; it does not send a message. If no assistant is available, use **Refresh assistants** or check the integration settings. Assistants with configuration administration enabled are available only to authenticated administrators.

## Appearance

Open the **⋯** menu in the chat header. Select **Automatic**, **ChatGPT Light** or **ChatGPT Dark**. Administrators can also change the same setting from the drop-down in the settings header.

- **Automatic** follows the Home Assistant light or dark mode, falling back to the device preference if the mode is unavailable.
- **ChatGPT Light** keeps a white background and dark text.
- **ChatGPT Dark** keeps a charcoal background and soft white text.

Both palettes use their own colors throughout chat, attachments, memory, Markdown and settings. Changes apply immediately. Your draft, chat and unsaved settings stay in place.

Only the appearance preference is saved in browser local storage. It applies to all services in this browser on this Home Assistant site. Set it separately on other devices. Choosing **Automatic** removes the saved override. If storage is unavailable, the selection applies for the current page.

## Settings

Administrators can use the Settings button beside Memory to open `/chatgpt-assist/settings`. Select a service to manage its connection, model, permissions, Alexa pairing and pending changes. To connect another provider, add a separate service from the integration page. An unconnected service has no chat agent yet.

## Send messages

- **Enter** sends the message.
- **Shift+Enter** inserts a new line.
- The **Send** button also sends.
- IME composition does not send prematurely.
- A reply indicator appears while the assistant is working. You can draft the next message, but another send and history clearing are blocked until the current reply finishes.

The sidebar renders GitHub Flavored Markdown: real tables with headers and aligned columns, headings, nested numbered/bulleted lists, read-only task lists, block quotes, horizontal rules, bold/italic/strikethrough text, inline code, fenced code blocks with language labels, and source links. Wide tables scroll inside the message on mobile and can be focused for keyboard scrolling. This is a local Markdown renderer, not ChatGPT’s proprietary frontend. Mathematical notation, Mermaid diagrams and syntax highlighting are not included. Source links open in a separate tab; message HTML and images are treated as text rather than executed or fetched. Use **Copy** to copy an assistant response.

Internet search is controlled by **Allow internet search** in Configure. Direct automation mode can apply requested updates and restore their backups from chat. Dashboard proposals and manual-mode automation proposals require **Configure → Review changes**; the chat provides a settings/review link for administrators. Log access is administrator-only and can be disabled independently.

## Memory

1. Select the assistant, then open the bookmark icon in the header and turn on **Use saved memories**. Memory starts off for each Home Assistant user and integration entry.
2. Say “Remember that the study is my office.” Check the **Memory saved** indicator or open the bookmark again to verify the note.
3. In a later conversation, ask “Which room is my office?” You can also ask to list, correct or forget a preference. Use the editor to add, change or remove a note directly.

Home Assistant stores these notes independently of chat history and ChatGPT account memories. When enabled, the assistant receives up to six recalled notes and instructions for using the memory tools. It can search or list additional notes. **Automatically remember preferences** lets the model decide which durable preferences to save. With it off, the model is instructed to wait for an explicit request. This is a model instruction, not a confirmation dialog.

Administrators can add household notes in the editor. Anyone using the same assistant with memory enabled can receive those notes. The model can only change personal notes. Each personal or household collection holds up to 100 notes of 400 characters each.

**Shared speakers** use the Home Assistant identity configured for voice. Anyone within earshot can potentially hear or change that user's memories. Use a dedicated voice user and keep private information out of shared accounts.

Turning memory off keeps the notes for later. Clearing history keeps them too. Delete unwanted notes in the editor and clear history separately if the conversation also contains those facts.

## Files

Choose **+**, drop files into the chat or paste a screenshot. Review the attachment chips, remove anything unintended, then type a request and send. Sending attachments alone requests a summary. For example, attach a maintenance schedule and ask “Turn this into a weekly checklist and create a downloadable Word document.”

| Direction | Supported formats | Limits |
| --- | --- | --- |
| Upload | PNG, JPG, JPEG, WebP, PDF, DOCX, XLSX, PPTX and UTF-8 text including TXT, MD, JSON, YAML, YML, CSV, LOG, XML, ICS, PY, JS, TS, CSS, HTML, TOML and INI | Four files and 2 MiB total per message, including at most 128 KiB of text files |
| Download | TXT, MD, CSV, JSON, YAML, YML, ICS and simple text-only DOCX | Four files and 48,000 bytes of source text total per reply |

The selected model must support the input type. Attachments go to the selected provider for the current turn. The sidebar saves their metadata. Replies may quote their contents. Reattach a file if you need the original in a later message. Remove passwords, tokens and personal details before uploading. Only use trusted documents, especially when the assistant can control devices.

Select a generated file card to download it. Save important files before clearing history or before older messages expire. Review generated content before importing it into another app or using it in Home Assistant.

## Message history

History belongs to your Home Assistant user and the selected account. It is saved on HA, not in browser local storage, so refreshing the page or reopening the sidebar restores it. Native model/tool context is restored after HA’s normal chat-session expiry or a restart, preserving recent follow-ups without replaying old actions.

From 0.9.0, Alexa uses this same history for the HA user and assistant selected in the
Alexa bridge settings. New Alexa questions and answers become model context for both
entry points. Voice user messages begin with `via-Alexa: `; ordinary chat messages do not.
All paired Echos on that configuration share the selected user's context. Other HA users
and assistant entries remain isolated. The voice response style applies only to that
voice turn, and sidebar sends never trigger Echo speech. Older transcript-only Alexa
turns get the displayed prefix without being retroactively injected into model context.

Up to 60 displayed messages are retained, within a 128 KB budget; older messages are removed in user/assistant pairs. Native context is separately bounded to 160 KB and trimmed at whole-turn boundaries. Very long answers are shortened in the sidebar. Ask for a smaller section when needed. Other open tabs refresh their chat view when reopened or refreshed.

## Clear history

Open the **⋮** menu at the top right, choose **Clear message history**, and confirm **Clear history**.

This removes your saved messages and resets the model’s active conversation context for the selected assistant. The other accounts and other HA users’ chats remain intact. There is no New conversation button; clearing history is how you reset this chat. Wait for an active reply to finish before clearing.

Clearing chat history does not delete Home Assistant’s separate traces, backup copies, pending configuration proposals or data retained by OpenAI. Removing a ChatGPT Assist integration entry removes the histories associated with that entry.

## Connection and access errors

If a connection drops, the message may still finish on HA. Use **Refresh chat** and check device state before sending the instruction again. The panel does not automatically retry a message; recent request IDs prevent duplicate delivery. Interrupted replies are marked as errors rather than silently resent.

If administration is enabled, or your history contains administrator configuration data from an earlier session, an active administrator is required to access it. An account without that permission cannot read that history through the sidebar API. Settings changes that invalidate older configuration context may require clearing that chat.

## Privacy and verification

The panel communicates over HA’s authenticated WebSocket and never receives your OAuth credentials. Its private history store is `.storage/chatgpt_assist.sidebar_history`; secure your HA host and backups because private storage is not encryption. The selected agent sends conversation context to the selected provider as usual. Internet search has its own privacy considerations described in the [search guide](WEB_SEARCH.md).

Backend checks cover Core 2026.3.4, 2026.10.1 and 2026.12.3. Chromium tests cover desktop/mobile rendering, Enter/Shift+Enter, history, clear confirmation, source links, safe rendering, pending replies and identity changes. The browser tests use an isolated HA API fixture; verify the sidebar on your actual installation after updating.
