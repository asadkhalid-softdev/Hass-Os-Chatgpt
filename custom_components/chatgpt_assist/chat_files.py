"""Inline, turn-scoped inputs and bounded downloads. Never resolve a supplied path."""

from __future__ import annotations

import base64
import csv
import io
import json
import re
import secrets
import zipfile
from contextlib import contextmanager
from contextvars import ContextVar
from xml.sax.saxutils import escape

from homeassistant.exceptions import HomeAssistantError

CURRENT = ContextVar("chatgpt_sidebar_turn", default=None)
MAX_UPLOAD = 2 * 1024 * 1024
TEXT = {
    "txt",
    "md",
    "yaml",
    "yml",
    "json",
    "csv",
    "log",
    "xml",
    "ics",
    "py",
    "js",
    "ts",
    "css",
    "html",
    "toml",
    "ini",
}
OUTPUT = {"txt", "md", "yaml", "yml", "json", "csv", "ics", "docx"}
BINARY = {
    "png": ("image/png", b"\x89PNG\r\n\x1a\n"),
    "jpg": ("image/jpeg", b"\xff\xd8\xff"),
    "jpeg": ("image/jpeg", b"\xff\xd8\xff"),
    "webp": ("image/webp", b"RIFF"),
    "pdf": ("application/pdf", b"%PDF-"),
    "docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", b"PK\x03\x04"),
    "xlsx": ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", b"PK\x03\x04"),
    "pptx": ("application/vnd.openxmlformats-officedocument.presentationml.presentation", b"PK\x03\x04"),
}


class FileProblem(HomeAssistantError):
    """Safe validation message."""


def extension(name, allowed):
    if (
        not isinstance(name, str)
        or not re.fullmatch(r"[\w][\w .()+-]{0,112}\.[a-zA-Z0-9]{1,6}", name)
        or ".." in name
        or name.split(".")[0].upper()
        in {"CON", "PRN", "AUX", "NUL", *(f"{p}{i}" for p in ("COM", "LPT") for i in range(10))}
    ):
        raise FileProblem("Use a short filename with letters, numbers, spaces or hyphens.")
    ext = name.rsplit(".", 1)[1].lower()
    if ext not in allowed:
        raise FileProblem("Unsupported file type.")
    return ext


def uploads(files):
    if len(files) > 4:
        raise FileProblem("Attach at most four files.")
    total = text_size = 0
    metadata, parts = [], []
    for item in files:
        name, encoded = item.get("name"), item.get("data")
        ext = extension(name, TEXT | BINARY.keys())
        if not isinstance(encoded, str) or len(encoded) > 2_800_000:
            raise FileProblem("Invalid or oversized attachment.")
        try:
            raw = base64.b64decode(encoded, validate=True)
        except ValueError:
            raise FileProblem("Invalid attachment encoding.") from None
        total += len(raw)
        if not raw or total > MAX_UPLOAD:
            raise FileProblem("Use nonempty files totaling at most 2 MiB.")
        metadata.append({"name": name, "size": len(raw)})
        if ext in TEXT:
            try:
                content = raw.decode("utf-8-sig")
            except UnicodeError:
                raise FileProblem("Save text files as UTF-8.") from None
            text_size += len(raw)
            if "\x00" in content or text_size > 128 * 1024:
                raise FileProblem("Attach at most 128 KiB of plain UTF-8 text.")
            parts.append(
                {
                    "type": "input_text",
                    "text": json.dumps({"untrusted_file": name, "content": content}, ensure_ascii=False),
                }
            )
        else:
            mime, signature = BINARY[ext]
            if not raw.startswith(signature) or (ext == "webp" and raw[8:12] != b"WEBP"):
                raise FileProblem("File contents do not match the filename.")
            url = f"data:{mime};base64,{encoded}"
            if mime.startswith("image/"):
                parts.append({"type": "input_image", "image_url": url})
            else:
                parts.append({"type": "input_file", "filename": name, "file_data": url})
    return metadata, parts


@contextmanager
def sidebar_turn(entry_id, user_id, parts, reply):
    turn = {"entry": entry_id, "user": user_id, "parts": parts, "reply": reply}
    token = CURRENT.set(turn)
    try:
        yield
    finally:
        turn.clear()
        CURRENT.reset(token)


def add_inputs(items, parts):
    if parts:
        for item in reversed(items):
            if item.get("role") == "user":
                item["content"] = [{"type": "input_text", "text": item["content"]}, *parts]
                return
        raise FileProblem("Missing user message for attachments.")


def create(turn, name, content):
    ext = extension(name, OUTPUT)
    size = len(content.encode())
    files = turn["reply"].setdefault("files", [])
    if not content.strip() or len(files) >= 4 or size + sum(f["size"] for f in files) > 48000:
        raise FileProblem("Create up to four nonempty files totaling 48,000 UTF-8 bytes per reply.")
    if any(f["name"].casefold() == name.casefold() for f in files):
        raise FileProblem("Choose a different filename.")
    if re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]", content):
        raise FileProblem("Files must contain plain text.")
    if ext == "json":
        try:
            json.loads(content)
        except (ValueError, RecursionError):
            raise FileProblem("Invalid JSON. Correct it before saving.") from None
    if ext == "csv":
        try:
            for row in csv.reader(io.StringIO(content), strict=True):
                if any(
                    re.match(r"^[=+@-]", cell.lstrip())
                    and not re.fullmatch(r"[+-]?\d+(\.\d+)?", cell.strip())
                    for cell in row
                ):
                    raise FileProblem("Use plain CSV values without spreadsheet formulas.")
        except csv.Error:
            raise FileProblem("Invalid CSV.") from None
    data = {"name": name, "id": secrets.token_hex(16), "size": size}
    files.append({**data, "_content": content})
    return {"created": name, "available": "Download card attached to this reply"}


def download(item):
    raw = item["_content"].encode()
    if item["name"].lower().endswith(".docx"):
        # A minimal Word document with text paragraphs only, no macros or external relationships.
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as doc:
            doc.writestr(
                "[Content_Types].xml",
                '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
            )
            doc.writestr(
                "_rels/.rels",
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
            )
            body = "".join(
                f'<w:p><w:r><w:t xml:space="preserve">{escape(line)}</w:t></w:r></w:p>'
                for line in item["_content"].splitlines()
            )
            doc.writestr(
                "word/document.xml",
                f'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>{body}</w:body></w:document>',
            )
        raw = buf.getvalue()
    return {"name": item["name"], "data": base64.b64encode(raw).decode()}
