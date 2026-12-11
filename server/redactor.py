"""Deterministic linear-time secret redactor and URL/payload sanitizer."""

from __future__ import annotations

import json
import os
import re
import subprocess
from pathlib import Path
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

CATEGORIES = (
    "jwt",
    "github_token",
    "aws_key",
    "google_api_key",
    "api_key",
    "bearer",
    "auth_header",
    "credit_card",
    "url_param",
    "sensitive_field",
    "custom_policy",
)

SENSITIVE_QUERY_KEYS = frozenset(
    {
        "token",
        "key",
        "apikey",
        "api_key",
        "secret",
        "password",
        "passwd",
        "auth",
        "access_token",
        "refresh_token",
        "id_token",
        "session",
        "sid",
        "sig",
        "signature",
        "code",
    }
)

SENSITIVE_DICT_KEYS = frozenset(
    {
        "password",
        "passwd",
        "secret",
        "client_secret",
        "private_key",
        "authorization",
        "cookie",
        "set-cookie",
        "x-api-key",
        "x-auth-token",
        "access_token",
        "refresh_token",
        "id_token",
        "credit_card",
        "card_number",
        "cvv",
        "cvc",
    }
)

_AUTH_HEADER_RE = re.compile(
    r"(?<![A-Za-z0-9_-])(Authorization|Set-Cookie|Cookie):[ \t]*([^\r\n\"']+)",
    re.IGNORECASE,
)
_BEARER_RE = re.compile(r"(?<![A-Za-z0-9_])(Bearer)[ \t]+([A-Za-z0-9_.\-+/=]{8,})", re.IGNORECASE)
_JWT_RE = re.compile(
    r"(?<![A-Za-z0-9_.])eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?![A-Za-z0-9_.])"
)
_GITHUB_RE = re.compile(
    r"(?<![A-Za-z0-9_])(?:github_pat_|ghp_|gho_|ghu_|ghs_|ghr_)[A-Za-z0-9_]{20,}(?![A-Za-z0-9_])"
)
_AWS_RE = re.compile(r"(?<![A-Za-z0-9_])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Za-z0-9_])")
_GOOGLE_RE = re.compile(r"(?<![A-Za-z0-9_-])AIza[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])")
_API_KEY_RE = re.compile(
    r"(?<![A-Za-z0-9_-])(?:sk-proj-|sk_live_|sk_test_|pk_live_|pk_test_|rk_live_|sk-)[A-Za-z0-9_-]{16,}(?![A-Za-z0-9_-])"
)
_CARD_CANDIDATE_RE = re.compile(r"(?<![A-Za-z0-9.])(\d(?:[ -]?\d){12,18})(?![A-Za-z0-9.])")

_CUSTOM_RULES: list[tuple[re.Pattern[str], str]] = []
_EXTRA_QUERY_KEYS: set[str] = set()
_EXTRA_DICT_KEYS: set[str] = set()


def load_custom_policy(policy_path: str | Path | None) -> int:
    """Load organization regex rules and sensitive keys from a Team Policy JSON file."""
    _CUSTOM_RULES.clear()
    _EXTRA_QUERY_KEYS.clear()
    _EXTRA_DICT_KEYS.clear()
    if not policy_path:
        return 0
    path = Path(policy_path)
    if not path.is_file():
        return 0
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        return 0
    for qk in data.get("sensitive_query_keys", []):
        if isinstance(qk, str) and qk.strip():
            _EXTRA_QUERY_KEYS.add(qk.strip().lower())
    for dk in data.get("sensitive_dict_keys", []):
        if isinstance(dk, str) and dk.strip():
            _EXTRA_DICT_KEYS.add(dk.strip().lower())
    for rule in data.get("rules", []):
        if not isinstance(rule, dict):
            continue
        pat = rule.get("pattern")
        repl = str(rule.get("replacement") or "[REDACTED:CUSTOM_POLICY]")
        flags = re.IGNORECASE if rule.get("ignore_case", False) else 0
        if isinstance(pat, str) and pat:
            _CUSTOM_RULES.append((re.compile(pat, flags), repl))
    return len(_CUSTOM_RULES)


if os.environ.get("TABLENS_POLICY_FILE"):
    try:
        load_custom_policy(os.environ["TABLENS_POLICY_FILE"])
    except Exception:  # noqa: BLE001
        pass


def empty_counts() -> dict[str, int]:
    return {cat: 0 for cat in CATEGORIES}


def merge_counts(target: dict[str, int], addition: dict[str, int]) -> dict[str, int]:
    for key, val in addition.items():
        if val:
            target[key] = target.get(key, 0) + int(val)
    return target


def passes_luhn(raw_digits: str) -> bool:
    digits = [int(ch) for ch in raw_digits if ch.isdigit()]
    if len(digits) < 13 or len(digits) > 19:
        return False
    if not any(d != 0 for d in digits):
        return False
    total = 0
    double_digit = False
    for d in reversed(digits):
        val = d * 2 if double_digit else d
        if val > 9:
            val -= 9
        total += val
        double_digit = not double_digit
    return (total % 10) == 0


def redact_text(text: str) -> tuple[str, dict[str, int]]:
    if not isinstance(text, str) or not text:
        return ("" if text is None else str(text)), empty_counts()

    counts = empty_counts()
    current = text

    def _sub_auth_header(match: re.Match[str]) -> str:
        header_name = match.group(1)
        val = match.group(2)
        if "[REDACTED:" in val:
            return match.group(0)
        counts["auth_header"] += 1
        return f"{header_name}: [REDACTED:AUTH_HEADER]"

    current = _AUTH_HEADER_RE.sub(_sub_auth_header, current)

    def _sub_bearer(match: re.Match[str]) -> str:
        if "[REDACTED:" in match.group(2):
            return match.group(0)
        counts["bearer"] += 1
        return f"{match.group(1)} [REDACTED:BEARER]"

    current = _BEARER_RE.sub(_sub_bearer, current)

    def _count_sub(pattern: re.Pattern[str], category: str, token: str, src: str) -> str:
        def _repl(_m: re.Match[str]) -> str:
            counts[category] += 1
            return token

        return pattern.sub(_repl, src)

    current = _count_sub(_JWT_RE, "jwt", "[REDACTED:JWT]", current)
    current = _count_sub(_GITHUB_RE, "github_token", "[REDACTED:GITHUB_TOKEN]", current)
    current = _count_sub(_AWS_RE, "aws_key", "[REDACTED:AWS_KEY]", current)
    current = _count_sub(_GOOGLE_RE, "google_api_key", "[REDACTED:GOOGLE_API_KEY]", current)
    current = _count_sub(_API_KEY_RE, "api_key", "[REDACTED:API_KEY]", current)

    def _sub_card(match: re.Match[str]) -> str:
        raw = match.group(1)
        if passes_luhn(raw):
            counts["credit_card"] += 1
            return "[REDACTED:CREDIT_CARD]"
        return raw

    current = _CARD_CANDIDATE_RE.sub(_sub_card, current)
    for custom_re, custom_repl in _CUSTOM_RULES:
        current = _count_sub(custom_re, "custom_policy", custom_repl, current)
    return current, counts


def redact_url(raw_url: str) -> tuple[str, dict[str, int]]:
    counts = empty_counts()
    if not isinstance(raw_url, str) or not raw_url.strip():
        return "", counts

    try:
        parts = urlsplit(raw_url.strip())
    except ValueError:
        cleaned, text_counts = redact_text(raw_url)
        return cleaned, merge_counts(counts, text_counts)

    query_pairs = parse_qsl(parts.query, keep_blank_values=True)
    sanitized_pairs: list[tuple[str, str]] = []
    for k, v in query_pairs:
        if k.lower() in SENSITIVE_QUERY_KEYS or k.lower() in _EXTRA_QUERY_KEYS:
            counts["url_param"] += 1
            sanitized_pairs.append((k, "[REDACTED:URL_PARAM]"))
        else:
            clean_v, v_counts = redact_text(v)
            merge_counts(counts, v_counts)
            sanitized_pairs.append((k, clean_v))

    fragment = parts.fragment
    if fragment and any(flag in fragment.lower() for flag in ("access_token=", "token=", "id_token=", "secret=")):
        counts["url_param"] += 1
        fragment = "[REDACTED:URL_FRAGMENT]"
    elif fragment:
        fragment, frag_counts = redact_text(fragment)
        merge_counts(counts, frag_counts)

    rebuilt = urlunsplit(
        (
            parts.scheme,
            parts.netloc,
            parts.path,
            urlencode(sanitized_pairs, doseq=True),
            fragment,
        )
    )
    cleaned_url, extra_counts = redact_text(rebuilt)
    merge_counts(counts, extra_counts)
    return cleaned_url, counts


def redact_payload(obj: Any) -> tuple[Any, dict[str, int]]:
    counts = empty_counts()

    def _walk(node: Any) -> Any:
        if isinstance(node, str):
            cleaned, sub_counts = redact_text(node)
            merge_counts(counts, sub_counts)
            return cleaned
        if isinstance(node, list):
            return [_walk(item) for item in node]
        if isinstance(node, dict):
            out: dict[str, Any] = {}
            for k, v in node.items():
                key_str = str(k)
                if (key_str.lower() in SENSITIVE_DICT_KEYS or key_str.lower() in _EXTRA_DICT_KEYS) and isinstance(v, str) and v:
                    counts["sensitive_field"] += 1
                    out[key_str] = "[REDACTED:SENSITIVE_FIELD]"
                else:
                    out[key_str] = _walk(v)
            return out
        return node

    return _walk(obj), counts


def run_native_redactor(text: str, exe_path: Path | None = None) -> dict[str, Any] | None:
    target = exe_path or (Path(__file__).resolve().parent.parent / "native" / "tablens_redactor.exe")
    if not target.is_file():
        return None
    proc = subprocess.run(
        [str(target), "--json"],
        input=text,
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return json.loads(proc.stdout)
