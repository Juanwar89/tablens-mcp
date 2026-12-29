import base64
import glob
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from server.bridge_http import TabLensBridgeServer  # noqa: E402
from server.redactor import load_custom_policy, redact_payload, redact_text, redact_url  # noqa: E402
from server.store import TabLensStore  # noqa: E402

EXT_DIR = ROOT / "extension"
CPP_REDACTOR = ROOT / "native" / "redactor.cpp"


def find_clangxx() -> str | None:
    on_path = shutil.which("clang++")
    if on_path:
        return on_path
    local_app = os.environ.get("LOCALAPPDATA", "")
    if local_app:
        pattern = str(
            Path(local_app)
            / "Microsoft"
            / "WinGet"
            / "Packages"
            / "MartinStorsjo.LLVM-MinGW.UCRT*"
            / "*"
            / "bin"
            / "clang++.exe"
        )
        matches = glob.glob(pattern)
        if matches:
            return matches[0]
    return None


def scan_js_delimiters(source: str) -> list[str]:
    """Validate balanced ()[]{} outside comments, strings, template literals, and regex literals."""
    stack: list[tuple[str, int]] = []
    pairs = {"(": ")", "[": "]", "{": "}"}
    closing = {")": "(", "]": "[", "}": "{"}
    n = len(source)
    i = 0
    line = 1
    in_line_comment = False
    in_block_comment = False
    in_string: str | None = None
    template_expr_depth = 0
    template_stack: list[int] = []
    regex_allowed = True

    while i < n:
        ch = source[i]
        nxt = source[i + 1] if i + 1 < n else ""

        if ch == "\n":
            line += 1
            in_line_comment = False
            i += 1
            continue
        if in_line_comment:
            i += 1
            continue
        if in_block_comment:
            if ch == "*" and nxt == "/":
                in_block_comment = False
                i += 2
                continue
            i += 1
            continue
        if in_string is not None:
            if ch == "\\":
                i += 2
                continue
            if in_string == "`" and ch == "$" and nxt == "{":
                template_stack.append(len(stack))
                stack.append(("{", line))
                in_string = None
                template_expr_depth += 1
                regex_allowed = True
                i += 2
                continue
            if ch == in_string:
                in_string = None
                regex_allowed = False
            i += 1
            continue
        if ch == "/" and nxt == "/":
            in_line_comment = True
            i += 2
            continue
        if ch == "/" and nxt == "*":
            in_block_comment = True
            i += 2
            continue
        if ch in ("'", '"', "`"):
            in_string = ch
            i += 1
            continue
        if ch == "/" and regex_allowed:
            j = i + 1
            in_class = False
            closed_regex = False
            while j < n:
                rc = source[j]
                if rc == "\n":
                    break
                if rc == "\\":
                    j += 2
                    continue
                if rc == "[":
                    in_class = True
                elif rc == "]":
                    in_class = False
                elif rc == "/" and not in_class:
                    closed_regex = True
                    break
                j += 1
            if closed_regex:
                i = j + 1
                while i < n and source[i].isalpha():
                    i += 1
                regex_allowed = False
                continue
        if ch in pairs:
            stack.append((ch, line))
            regex_allowed = True
        elif ch in closing:
            if not stack or stack[-1][0] != closing[ch]:
                return [f"Unmatched '{ch}' at line {line}"]
            stack.pop()
            if ch == "}" and template_expr_depth > 0 and template_stack and len(stack) == template_stack[-1]:
                template_stack.pop()
                template_expr_depth -= 1
                in_string = "`"
            regex_allowed = (ch == "}")
        elif not ch.isspace():
            regex_allowed = ch in (",", ";", ":", "=", "!", "?", "&", "|", "+", "-", "*", "%", "<", ">", "~", "^")
        i += 1

    errors: list[str] = []
    if in_string is not None:
        errors.append(f"Unterminated string literal ({in_string})")
    if in_block_comment:
        errors.append("Unterminated block comment")
    for opener, open_line in stack:
        errors.append(f"Unclosed '{opener}' from line {open_line}")
    return errors


def http_json(method: str, url: str, headers: dict[str, str] | None = None, body: dict | None = None) -> tuple[int, dict, dict]:
    raw = json.dumps(body).encode("utf-8") if body is not None else None
    req_headers = dict(headers or {})
    if body is not None:
        req_headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=raw, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return resp.status, dict(resp.headers), data
    except urllib.error.HTTPError as err:
        err_body = err.read().decode("utf-8")
        return err.code, dict(err.headers), json.loads(err_body)


class TestTabLensMcp(unittest.TestCase):
    SAMPLE_SECRETS = (
        "jwt=" "eyJhbG" "ciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyMTIzIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c "
        "gh=" "gh" "p_ExampleToken1234567890AbCdEfGhIj "
        "aws=" "AKIA" "1234567890EXAMPL "
        "g=" "AIz" "aSyD-ExampleKey_1234567890AbCdEfGhIj "
        "sk=" "sk-pr" "oj-TestSecretKey1234567890abcd "
        "Bearer tok_secret_example_987654\n"
        "Authorization: Basic dXNlcjpzZWNyZXQ=\n"
        "Cookie: sid=secret123; theme=dark\n"
        "card=4532 0151 1283 0366 "
        "safe_bad_card=4532015112830367 zeros=0000000000000000 safe=eyJ.min.js"
    )

    def test_python_redactor_masks_secrets_urls_and_nested_fields(self) -> None:
        cleaned, counts = redact_text(self.SAMPLE_SECRETS)
        for cat in ("jwt", "github_token", "aws_key", "google_api_key", "api_key", "bearer", "credit_card"):
            self.assertEqual(counts[cat], 1, f"Category {cat} mismatch: {counts}")
        self.assertEqual(counts["auth_header"], 2)

        for leaked in (
            "eyJhbG" "ciOiJIUzI1NiJ9",
            "gh" "p_ExampleToken",
            "AKIA" "1234567890EXAMPL",
            "AIz" "aSyD-ExampleKey",
            "sk-pr" "oj-TestSecretKey",
            "tok_secret_example_987654",
            "dXNlcjpzZWNyZXQ=",
            "sid=secret123",
            "4532 0151 1283 0366",
        ):
            self.assertNotIn(leaked, cleaned)

        self.assertIn("4532015112830367", cleaned)
        self.assertIn("0000000000000000", cleaned)
        self.assertIn("eyJ.min.js", cleaned)

        clean_url, url_counts = redact_url("https://app.example.com/auth?code=secret99&tab=overview#access_token=abc")
        self.assertGreaterEqual(url_counts["url_param"], 2)
        self.assertNotIn("secret99", clean_url)
        self.assertNotIn("access_token=abc", clean_url)
        self.assertIn("tab=overview", clean_url)

        sanitized_obj, obj_counts = redact_payload({"password": "hunter2", "nested": [{"msg": "AKIA" "1234567890EXAMPL"}]})
        self.assertEqual(sanitized_obj["password"], "[REDACTED:SENSITIVE_FIELD]")
        self.assertEqual(sanitized_obj["nested"][0]["msg"], "[REDACTED:AWS_KEY]")
        self.assertEqual(obj_counts["sensitive_field"], 1)
        self.assertEqual(obj_counts["aws_key"], 1)

    def test_cpp_redactor_compiles_benchmarks_and_matches_python(self) -> None:
        compiler = find_clangxx()
        self.assertIsNotNone(compiler, "clang++ compiler required")

        with tempfile.TemporaryDirectory() as tmp:
            exe = Path(tmp) / ("redactor_test.exe" if os.name == "nt" else "redactor_test")
            comp = subprocess.run(
                [compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror", str(CPP_REDACTOR), "-o", str(exe)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(comp.returncode, 0, f"clang++ error:\n{comp.stderr}")

            self_test = subprocess.run([str(exe), "--self-test"], capture_output=True, text=True, check=False)
            self.assertEqual(self_test.returncode, 0, self_test.stderr)

            bench = subprocess.run([str(exe), "--benchmark", "5"], capture_output=True, text=True, check=True)
            bench_data = json.loads(bench.stdout.strip())
            self.assertGreater(bench_data["throughput_mb_s"], 10.0)
            self.assertGreater(bench_data["total_redacted"], 50000)

            parity = subprocess.run(
                [str(exe), "--json"],
                input=self.SAMPLE_SECRETS,
                capture_output=True,
                text=True,
                encoding="utf-8",
                check=True,
            )
            cpp_json = json.loads(parity.stdout)
            py_clean, py_counts = redact_text(self.SAMPLE_SECRETS)
            self.assertEqual(cpp_json["redacted_text"], py_clean)
            for cat in ("jwt", "github_token", "aws_key", "google_api_key", "api_key", "bearer", "auth_header", "credit_card"):
                self.assertEqual(cpp_json["counts"][cat], py_counts[cat])

    def test_loopback_http_bridge_auth_cors_and_purge(self) -> None:
        store = TabLensStore()
        test_token = secrets.token_hex(12)
        bridge = TabLensBridgeServer(store=store, host="127.0.0.1", port=0, token=test_token)
        bridge.start_background()
        base = f"http://127.0.0.1:{bridge.actual_port}"
        try:
            st, _, _ = http_json("GET", f"{base}/health")
            self.assertEqual(st, 401)

            st, _, _ = http_json("GET", f"{base}/health", headers={"X-TabLens-Token": "wrong"})
            self.assertEqual(st, 401)

            st, _, _ = http_json(
                "GET",
                f"{base}/health",
                headers={"X-TabLens-Token": test_token, "Origin": "https://evil.example"},
            )
            self.assertEqual(st, 403)

            st, hdrs, body = http_json(
                "GET",
                f"{base}/health",
                headers={"X-TabLens-Token": test_token, "Origin": "chrome-extension://abcdef123456"},
            )
            self.assertEqual(st, 200)
            self.assertEqual(hdrs.get("Access-Control-Allow-Origin"), "chrome-extension://abcdef123456")
            self.assertTrue(body["ok"])

            aws_fixture = "AKIA" + "1234567890EXAMPL"
            st, _, snap_resp = http_json(
                "POST",
                f"{base}/api/snapshot",
                headers={"X-TabLens-Token": test_token, "Origin": "chrome-extension://abcdef123456"},
                body={
                    "tab_id": "42",
                    "url": "https://dev.example/page?token=secretquery123",
                    "title": "Dashboard",
                    "dom": {"text_excerpt": "Bearer tok_1234567890abcdef"},
                    "console_logs": [{"level": "error", "message": f"failed with {aws_fixture}"}],
                    "screenshot_b64": "",
                },
            )
            self.assertEqual(st, 200)
            self.assertGreaterEqual(snap_resp["redacted_total"], 3)

            tab = store.get_tab("42")
            self.assertIsNotNone(tab)
            self.assertNotIn("secretquery123", tab["url"])
            self.assertNotIn("tok_1234567890abcdef", json.dumps(tab))
            self.assertNotIn(aws_fixture, json.dumps(tab))

            st, _, del_resp = http_json(
                "DELETE",
                f"{base}/api/tabs/42",
                headers={"X-TabLens-Token": test_token},
            )
            self.assertEqual(st, 200)
            self.assertTrue(del_resp["removed"])
            self.assertIsNone(store.get_tab("42"))
        finally:
            bridge.stop()

    def test_mcp_stdio_end_to_end_with_screenshot_and_action_approval(self) -> None:
        token = secrets.token_hex(12)
        env = dict(os.environ)
        env["TABLENS_HOST"] = "127.0.0.1"
        env["TABLENS_PORT"] = "0"
        env["TABLENS_TOKEN"] = token

        proc = subprocess.Popen(
            [sys.executable, "-m", "server"],
            cwd=str(ROOT),
            env=env,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            bufsize=1,
        )
        assert proc.stdin is not None and proc.stdout is not None and proc.stderr is not None

        stderr_lines: list[str] = []
        port_ready = threading.Event()
        bound_port_box = [0]

        def drain_stderr() -> None:
            for line in iter(proc.stderr.readline, ""):
                stderr_lines.append(line)
                m = re.search(r"http://127\.0\.0\.1:(\d+)", line)
                if m:
                    bound_port_box[0] = int(m.group(1))
                    port_ready.set()

        err_thread = threading.Thread(target=drain_stderr, daemon=True)
        err_thread.start()

        try:
            self.assertTrue(port_ready.wait(timeout=5.0), f"Server failed to bind port. stderr={stderr_lines}")
            base = f"http://127.0.0.1:{bound_port_box[0]}"

            def rpc(req_id: int | None, method: str, params: dict | None = None) -> dict | None:
                payload: dict = {"jsonrpc": "2.0", "method": method}
                if req_id is not None:
                    payload["id"] = req_id
                if params is not None:
                    payload["params"] = params
                proc.stdin.write(json.dumps(payload) + "\n")
                proc.stdin.flush()
                if req_id is None:
                    return None
                line = proc.stdout.readline()
                self.assertTrue(line, f"EOF waiting for RPC {method}; stderr={stderr_lines}")
                return json.loads(line)

            init_res = rpc(1, "initialize", {"protocolVersion": "2025-06-18"})
            self.assertEqual(init_res["result"]["serverInfo"]["name"], "tablens-mcp")
            self.assertEqual(init_res["result"]["protocolVersion"], "2025-06-18")
            self.assertIn("check_bridge_status", init_res["result"].get("instructions", ""))
            rpc(None, "notifications/initialized", {})

            tools_res = rpc(2, "tools/list")
            tools_list = tools_res["result"]["tools"]
            tool_names = {t["name"] for t in tools_list}
            self.assertEqual(
                tool_names,
                {
                    "check_bridge_status",
                    "list_shared_tabs",
                    "get_tab_dom",
                    "get_tab_console_errors",
                    "get_tab_screenshot",
                    "request_tab_action",
                    "get_action_status",
                    "cancel_tab_action",
                    "list_tab_actions",
                    "get_redaction_audit",
                },
            )
            for tool in tools_list:
                ann = tool.get("annotations")
                self.assertIsInstance(ann, dict, f"Missing MCP annotations on {tool['name']}")
                self.assertIn("readOnlyHint", ann)
                self.assertIn("destructiveHint", ann)
                self.assertFalse(ann["destructiveHint"])
                if tool["name"] in ("request_tab_action", "cancel_tab_action"):
                    self.assertFalse(ann["readOnlyHint"])
                else:
                    self.assertTrue(ann["readOnlyHint"])

            tiny_png_b64 = base64.b64encode(
                b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"
            ).decode("ascii")
            st, _, _ = http_json(
                "POST",
                f"{base}/api/snapshot",
                headers={"X-TabLens-Token": token, "Origin": "chrome-extension://tablens"},
                body={
                    "tab_id": "77",
                    "url": "https://localhost.test/app?api_key=leak_me_123",
                    "title": "Test Page",
                    "dom": {
                        "headings": [{"tag": "h1", "text": "Settings"}],
                        "interactive": [{"tag": "button", "selector": "#save-btn", "label": "Save"}],
                        "text_excerpt": "Using ghp_ExampleToken1234567890AbCdEfGhIj",
                    },
                    "console_logs": [{"level": "error", "message": "Bad token: Bearer my_secret_token_999"}],
                    "screenshot_b64": tiny_png_b64,
                    "screenshot_mime": "image/png",
                },
            )
            self.assertEqual(st, 200)

            dom_call = rpc(3, "tools/call", {"name": "get_tab_dom", "arguments": {"tab_id": "77"}})
            dom_text = dom_call["result"]["content"][0]["text"]
            self.assertNotIn("leak_me_123", dom_text)
            self.assertNotIn("ghp_ExampleToken1234567890AbCdEfGhIj", dom_text)
            self.assertNotIn(token, dom_text)
            self.assertIn("[REDACTED:GITHUB_TOKEN]", dom_text)

            shot_call = rpc(4, "tools/call", {"name": "get_tab_screenshot", "arguments": {"tab_id": "77"}})
            blocks = shot_call["result"]["content"]
            self.assertEqual(blocks[1]["type"], "image")
            self.assertEqual(blocks[1]["data"], tiny_png_b64)

            audit_call = rpc(5, "tools/call", {"name": "get_redaction_audit", "arguments": {}})
            audit_json = json.loads(audit_call["result"]["content"][0]["text"])
            self.assertGreaterEqual(audit_json["redaction_audit"]["total"], 3)

            bad_action = rpc(
                6,
                "tools/call",
                {
                    "name": "request_tab_action",
                    "arguments": {
                        "tab_id": "77",
                        "action": "fill",
                        "selector": "input#password",
                        "value": "hunter2",
                        "reason": "Test policy",
                    },
                },
            )
            self.assertTrue(bad_action["result"]["isError"])

            good_action = rpc(
                7,
                "tools/call",
                {
                    "name": "request_tab_action",
                    "arguments": {
                        "tab_id": "77",
                        "action": "click",
                        "selector": "#save-btn",
                        "reason": "Click save button to test fix",
                    },
                },
            )
            self.assertFalse(good_action["result"]["isError"])
            action_id = json.loads(good_action["result"]["content"][0]["text"])["action"]["action_id"]

            st, _, pending_resp = http_json("GET", f"{base}/api/actions/pending", headers={"X-TabLens-Token": token})
            self.assertEqual(st, 200)
            self.assertEqual(len(pending_resp["actions"]), 1)

            st, _, _ = http_json(
                "POST",
                f"{base}/api/actions/{action_id}/decision",
                headers={"X-TabLens-Token": token},
                body={"decision": "approved", "result_message": "Clicked #save-btn"},
            )
            self.assertEqual(st, 200)

            status_call = rpc(8, "tools/call", {"name": "get_action_status", "arguments": {"action_id": action_id}})
            action_state = json.loads(status_call["result"]["content"][0]["text"])["action"]
            self.assertEqual(action_state["status"], "approved")
            self.assertEqual(action_state["result_message"], "Clicked #save-btn")

            # Already-approved action cannot be cancelled
            cannot_cancel = rpc(
                9,
                "tools/call",
                {"name": "cancel_tab_action", "arguments": {"action_id": action_id, "reason": "Too late"}},
            )
            self.assertTrue(cannot_cancel["result"]["isError"])

            # Queue a second action and cancel it idempotently
            act2_call = rpc(
                10,
                "tools/call",
                {
                    "name": "request_tab_action",
                    "arguments": {
                        "tab_id": "77",
                        "action": "focus",
                        "selector": "#save-btn",
                        "reason": "Focus before withdrawing",
                    },
                },
            )
            act2_id = json.loads(act2_call["result"]["content"][0]["text"])["action"]["action_id"]
            cancel_call = rpc(
                11,
                "tools/call",
                {"name": "cancel_tab_action", "arguments": {"action_id": act2_id, "reason": "Plan changed"}},
            )
            self.assertFalse(cancel_call["result"]["isError"])
            cancel_data = json.loads(cancel_call["result"]["content"][0]["text"])
            self.assertTrue(cancel_data["cancelled"])
            self.assertEqual(cancel_data["action"]["status"], "cancelled")

            # Idempotent second cancel succeeds and stale approval via HTTP bridge is refused (400)
            cancel_again = rpc(12, "tools/call", {"name": "cancel_tab_action", "arguments": {"action_id": act2_id}})
            self.assertFalse(cancel_again["result"]["isError"])
            st_stale, _, _ = http_json(
                "POST",
                f"{base}/api/actions/{act2_id}/decision",
                headers={"X-TabLens-Token": token},
                body={"decision": "approved", "result_message": "Stale click"},
            )
            self.assertEqual(st_stale, 400)

            # Queue a third action and verify get_action_status(wait_seconds=...) wakes immediately on decision
            act3_call = rpc(
                13,
                "tools/call",
                {
                    "name": "request_tab_action",
                    "arguments": {
                        "tab_id": "77",
                        "action": "scroll",
                        "selector": "#save-btn",
                        "reason": "Verify long-poll wake-up",
                    },
                },
            )
            act3_id = json.loads(act3_call["result"]["content"][0]["text"])["action"]["action_id"]

            def approve_later() -> None:
                time.sleep(0.15)
                http_json(
                    "POST",
                    f"{base}/api/actions/{act3_id}/decision",
                    headers={"X-TabLens-Token": token},
                    body={"decision": "rejected", "result_message": "User declined"},
                )

            decider = threading.Thread(target=approve_later, daemon=True)
            decider.start()
            t0 = time.monotonic()
            waited_call = rpc(
                14,
                "tools/call",
                {"name": "get_action_status", "arguments": {"action_id": act3_id, "wait_seconds": 5}},
            )
            elapsed = time.monotonic() - t0
            decider.join(timeout=2.0)
            self.assertLess(elapsed, 3.0)
            waited_state = json.loads(waited_call["result"]["content"][0]["text"])["action"]
            self.assertEqual(waited_state["status"], "rejected")

            # Verify list_tab_actions returns all 3 actions and filters cleanly by status
            all_actions = json.loads(
                rpc(15, "tools/call", {"name": "list_tab_actions", "arguments": {"tab_id": "77", "limit": 10}})["result"][
                    "content"
                ][0]["text"]
            )
            self.assertEqual(all_actions["count"], 3)
            cancelled_only = json.loads(
                rpc(
                    16,
                    "tools/call",
                    {"name": "list_tab_actions", "arguments": {"tab_id": "77", "status": "cancelled"}},
                )["result"]["content"][0]["text"]
            )
            self.assertEqual(cancelled_only["count"], 1)
            self.assertEqual(cancelled_only["actions"][0]["action_id"], act2_id)
        finally:
            if proc.stdin:
                proc.stdin.close()
            proc.wait(timeout=5)
            if proc.stdout:
                proc.stdout.close()
            if proc.stderr:
                proc.stderr.close()

    def test_chrome_extension_mv3_security_and_i18n(self) -> None:
        from server import __version__

        manifest = json.loads((EXT_DIR / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["manifest_version"], 3)
        self.assertEqual(manifest["version"], __version__)
        self.assertLessEqual(len(manifest["description"]), 132)
        self.assertEqual(set(manifest["permissions"]), {"activeTab", "scripting", "storage", "alarms"})
        self.assertEqual(manifest.get("background", {}).get("service_worker"), "service_worker.js")
        for forbidden_perm in ("<all_urls>", "cookies", "history", "tabs", "webRequest"):
            self.assertNotIn(forbidden_perm, manifest["permissions"])
            self.assertNotIn(forbidden_perm, manifest.get("host_permissions", []))

        for size in ("16", "48", "128"):
            icon_path = EXT_DIR / manifest["icons"][size]
            self.assertTrue(icon_path.is_file())
            self.assertGreater(icon_path.stat().st_size, 100)

        popup_html = (EXT_DIR / "popup.html").read_text(encoding="utf-8")
        self.assertIn('<html lang="en">', popup_html)
        for req_id in ("btnCopyMcpConfig", "btnToggleToken", "btnGenToken", "btnToggleSetup", "quickStartBox", "selClient"):
            self.assertIn(f'id="{req_id}"', popup_html, f"Missing onboarding control {req_id}")
        scripts = re.findall(r"<script\b([^>]*)>", popup_html, re.IGNORECASE)
        self.assertEqual(len(scripts), 1)
        self.assertIn('src="popup.js"', scripts[0])
        self.assertEqual(re.findall(r"\bon[a-z]+\s*=", popup_html, re.IGNORECASE), [])
        self.assertEqual(re.findall(r"\sstyle\s*=", popup_html, re.IGNORECASE), [])

        for js_name in ("popup.js", "content_snapshot.js", "service_worker.js"):
            js_src = (EXT_DIR / js_name).read_text(encoding="utf-8")
            for bad in ("innerHTML", "outerHTML", "insertAdjacentHTML", "document.write(", "ev" "al(", "new Func" "tion("):
                self.assertNotIn(bad, js_src, f"Forbidden '{bad}' in {js_name}")
            self.assertEqual(scan_js_delimiters(js_src), [], f"Delimiter error in {js_name}")

        popup_js = (EXT_DIR / "popup.js").read_text(encoding="utf-8")
        es_block = re.search(r"\bes:\s*\{(.*?)\n\s*\},\s*\n\s*en:", popup_js, re.DOTALL)
        en_block = re.search(r"\ben:\s*\{(.*?)\n\s*\}\s*\n\s*\};", popup_js, re.DOTALL)
        self.assertIsNotNone(es_block)
        self.assertIsNotNone(en_block)
        es_keys = set(re.findall(r"^\s*([A-Za-z0-9_]+)\s*:", es_block.group(1), re.MULTILINE))
        en_keys = set(re.findall(r"^\s*([A-Za-z0-9_]+)\s*:", en_block.group(1), re.MULTILINE))
        self.assertEqual(es_keys, en_keys)
        html_keys = set(re.findall(r'data-i18n="([A-Za-z0-9_]+)"', popup_html))
        self.assertEqual(html_keys - es_keys, set())

    def test_packaging_metadata_and_cli_version(self) -> None:
        from server import __version__

        pyproject = (ROOT / "pyproject.toml").read_text(encoding="utf-8")
        self.assertIn(f'version = "{__version__}"', pyproject)
        self.assertIn('tablens-mcp = "server.__main__:main"', pyproject)
        self.assertIn("dependencies = []", pyproject)

        glama = json.loads((ROOT / "glama.json").read_text(encoding="utf-8"))
        self.assertIn("Juanwar89", glama.get("maintainers", []))

        srv = json.loads((ROOT / "server.json").read_text(encoding="utf-8"))
        self.assertEqual(srv.get("version"), __version__)
        self.assertEqual(srv.get("name"), "io.github.Juanwar89/tablens-mcp")

        dockerfile = (ROOT / "Dockerfile").read_text(encoding="utf-8")
        self.assertIn('ENTRYPOINT ["tablens-mcp"]', dockerfile)
        self.assertIn("USER tablens", dockerfile)

        ver = subprocess.run(
            [sys.executable, "-m", "server", "--version"],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            check=True,
        )
        self.assertIn(f"tablens-mcp {__version__}", ver.stdout + ver.stderr)

    def test_team_policy_pack_and_jsonl_audit_log(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            policy_path = Path(tmp) / "policy.json"
            audit_path = Path(tmp) / "audit.jsonl"
            policy_path.write_text(
                json.dumps(
                    {
                        "sensitive_query_keys": ["patient_mrn"],
                        "sensitive_dict_keys": ["internal_pin"],
                        "rules": [
                            {
                                "id": "emp_id",
                                "pattern": r"EMP-[0-9]{6}",
                                "replacement": "[REDACTED:EMP_ID]",
                            }
                        ],
                    }
                ),
                encoding="utf-8",
            )
            try:
                loaded = load_custom_policy(policy_path)
                self.assertEqual(loaded, 1)
                clean_txt, counts = redact_text("Assigned to EMP-849201 on duty")
                self.assertIn("[REDACTED:EMP_ID]", clean_txt)
                self.assertNotIn("EMP-849201", clean_txt)
                self.assertEqual(counts["custom_policy"], 1)

                clean_u, u_counts = redact_url("https://ehr.internal/chart?patient_mrn=99182&view=summary")
                self.assertNotIn("99182", clean_u)
                self.assertEqual(u_counts["url_param"], 1)

                clean_d, d_counts = redact_payload({"internal_pin": "7741", "ok": "yes"})
                self.assertEqual(clean_d["internal_pin"], "[REDACTED:SENSITIVE_FIELD]")
                self.assertEqual(d_counts["sensitive_field"], 1)

                store = TabLensStore(audit_log_path=audit_path)
                store.upsert_snapshot(
                    tab_id="9",
                    url="https://ehr.internal/chart",
                    title="Chart",
                    dom={"text_excerpt": clean_txt},
                    console_logs=[],
                    network_errors=[],
                    screenshot_b64="",
                    screenshot_mime="image/png",
                    redaction_counts=counts,
                )
                lines = audit_path.read_text(encoding="utf-8").strip().splitlines()
                self.assertEqual(len(lines), 1)
                rec = json.loads(lines[0])
                self.assertEqual(rec["origin_host"], "ehr.internal")
                self.assertEqual(rec["total_scrubbed"], 1)
                self.assertEqual(rec["categories"]["custom_policy"], 1)
            finally:
                load_custom_policy(None)

    def test_docs_site_security_and_headless_playground(self) -> None:
        docs_dir = ROOT / "docs"
        index_html = (docs_dir / "index.html").read_text(encoding="utf-8")
        app_js = (docs_dir / "assets" / "app.js").read_text(encoding="utf-8")

        for html_name in (
            "index.html",
            "browser-mcp-security-benchmark.html",
            "connect-claude-cursor-logged-in-chrome-mcp.html",
        ):
            page_html = (docs_dir / html_name).read_text(encoding="utf-8")
            self.assertEqual(re.findall(r"\bon[a-z]+\s*=", page_html, re.IGNORECASE), [], f"Inline handler in {html_name}")
            self.assertEqual(re.findall(r"\sstyle\s*=", page_html, re.IGNORECASE), [], f"Inline style in {html_name}")
            self.assertIn("juanwar89.goatcounter.com/count", page_html, f"Missing GoatCounter in {html_name}")
            self.assertIn("google-site-verification", page_html, f"Missing GSC meta in {html_name}")

        for bad in ("innerHTML", "outerHTML", "insertAdjacentHTML", "document.write(", "ev" "al(", "new Func" "tion("):
            self.assertNotIn(bad, app_js, f"Forbidden '{bad}' in docs/assets/app.js")
        self.assertEqual(scan_js_delimiters(app_js), [])

        chrome = (
            shutil.which("google-chrome")
            or shutil.which("chromium")
            or shutil.which("chrome")
            or (
                r"C:\Program Files\Google\Chrome\Application\chrome.exe"
                if Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe").is_file()
                else None
            )
        )
        if not chrome:
            return

        import functools
        import http.server

        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(docs_dir))
        httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            with tempfile.TemporaryDirectory() as profile_dir:
                cmd = [
                    chrome,
                    "--headless=new",
                    "--disable-gpu",
                    "--no-first-run",
                    f"--user-data-dir={profile_dir}",
                    "--virtual-time-budget=2500",
                    "--dump-dom",
                    f"http://127.0.0.1:{port}/index.html",
                ]
                if os.name != "nt":
                    cmd.extend(["--no-sandbox", "--disable-dev-shm-usage"])
                res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=25)
                self.assertEqual(res.returncode, 0, res.stderr)
                dom = res.stdout
                self.assertIn("[REDACTED:JWT]", dom)
                self.assertIn("[REDACTED:GITHUB_TOKEN]", dom)
                self.assertIn("[REDACTED:AWS_KEY]", dom)
                self.assertIn("[REDACTED:CREDIT_CARD]", dom)
                self.assertIn("4532015112830367", dom)
                self.assertNotIn("ghp_ExampleToken1234567890AbCdEfGhIj", dom.split('id="redact-output"')[1])
                self.assertIn('"uvx"', dom)
        finally:
            httpd.shutdown()
            httpd.server_close()

    def test_extension_popup_headless_onboarding_i18n(self) -> None:
        chrome = (
            shutil.which("google-chrome")
            or shutil.which("chromium")
            or shutil.which("chrome")
            or (
                r"C:\Program Files\Google\Chrome\Application\chrome.exe"
                if Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe").is_file()
                else None
            )
        )
        if not chrome:
            return

        import functools
        import http.server

        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(EXT_DIR))
        httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            with tempfile.TemporaryDirectory() as profile_dir:
                cmd = [
                    chrome,
                    "--headless=new",
                    "--disable-gpu",
                    "--no-first-run",
                    "--lang=en-US",
                    f"--user-data-dir={profile_dir}",
                    "--virtual-time-budget=2500",
                    "--dump-dom",
                    f"http://127.0.0.1:{port}/popup.html",
                ]
                if os.name != "nt":
                    cmd.extend(["--no-sandbox", "--disable-dev-shm-usage"])
                res = subprocess.run(
                    cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=25
                )
                self.assertEqual(res.returncode, 0, res.stderr)
                dom = res.stdout
                self.assertIn('lang="en"', dom)
                self.assertIn("15-Second First Setup", dom)
                self.assertIn("Bridge not running", dom)
                self.assertIn('data-token-ready="auto"', dom)
                self.assertIn('id="quickStartBox" class="quickstart-box"', dom)
                self.assertIn("claude_desktop_config.json", dom)
        finally:
            httpd.shutdown()
            httpd.server_close()

    def test_cli_port_conflict_returns_actionable_error(self) -> None:
        from contextlib import redirect_stderr
        import io
        from unittest.mock import patch
        from server.__main__ import main as cli_main

        blocker = TabLensBridgeServer(TabLensStore(), host="127.0.0.1", port=0, token="blocker-tok")
        blocker.start_background()
        try:
            err_buf = io.StringIO()
            with patch.object(sys, "stdin", io.StringIO("")), redirect_stderr(err_buf):
                rc = cli_main(["--host", "127.0.0.1", "--port", str(blocker.actual_port), "--token", "second-tok"])
            self.assertEqual(rc, 1)
            self.assertIn("TABLENS_PORT=0", err_buf.getvalue())
        finally:
            blocker.stop()


if __name__ == "__main__":
    unittest.main()
