"""Localhost-only blind labelling server for golden-set evaluation."""

from __future__ import annotations

import html
import json
import urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any

from researcher.db import init_db
from researcher.evaluation import extract_ai_fields, human_label_fields
from researcher.golden_eval import (
    DEFAULT_REVIEWER,
    SET_ID,
    build_evaluation_report,
    generate_label_bundle,
    labels_progress,
    load_human_labels,
    lock_all_labels,
    save_human_label,
)

# Aligned with web/lib/v2/schema.mjs closed enums
ENUMS: dict[str, list[str]] = {
    "relevance": ["relevant", "irrelevant", "uncertain"],
    "sentiment": ["positive", "negative", "neutral", "mixed", "unknown"],
    "user_role": ["payer", "participant", "organiser", "observer", "unknown"],
    "settlement_status": [
        "paid",
        "partially_paid",
        "unpaid",
        "paid_external",
        "deferred",
        "disputed",
        "unknown",
    ],
    "settlement_timing": ["yes", "no", "unknown"],
}


def _select_html(name: str, options: list[str], value: str | None, *, allow_blank: bool = True) -> str:
    opts = []
    if allow_blank:
        opts.append('<option value="">—</option>')
    for opt in options:
        sel = ' selected' if value and value == opt else ""
        opts.append(f'<option value="{html.escape(opt)}"{sel}>{html.escape(opt)}</option>')
    safe = html.escape(name)
    return f'<select name="{safe}" id="{safe}">{"".join(opts)}</select>'


def _render_page(
    bundle: list[dict[str, str]],
    index: int,
    labels: dict[str, dict[str, Any]],
    progress: dict[str, Any],
) -> str:
    index = max(0, min(index, max(0, len(bundle) - 1)))
    item = bundle[index] if bundle else {"record_id": "", "source": "", "feedback_text": ""}
    rid = item["record_id"]
    label = labels.get(rid, {})
    locked = bool(label.get("locked_at")) or progress.get("all_locked")
    nav = []
    for i, row in enumerate(bundle):
        active = " active" if i == index else ""
        nav.append(
            f'<a class="nav{active}" href="/?i={i}">{html.escape(row["record_id"])}</a>'
        )

    def field_block() -> str:
        if locked:
            return "<p class=\"warn\">Labels locked — edits disabled.</p>"
        return ""

    form_fields = f"""
    <label for="relevance">Relevance</label>
    {_select_html("relevance", ENUMS["relevance"], label.get("relevance"))}
    <label for="primary_theme">Primary theme</label>
    <input type="text" id="primary_theme" name="primary_theme" value="{html.escape(str(label.get('primary_theme') or ''))}"
      placeholder="Primary theme (free text)" />
    <label for="sentiment">Sentiment</label>
    {_select_html("sentiment", ENUMS["sentiment"], label.get("sentiment"))}
    <label for="user_role">User role</label>
    {_select_html("user_role", ENUMS["user_role"], label.get("user_role"))}
    <label for="settlement_status">Settlement status</label>
    {_select_html("settlement_status", ENUMS["settlement_status"], label.get("settlement_status"))}
    <label for="settlement_timing">Settlement timing (within seven days)</label>
    {_select_html("settlement_timing", ENUMS["settlement_timing"], label.get("settlement_timing"))}
    <label for="notes">Notes</label>
    <textarea id="notes" name="notes" rows="3" placeholder="Notes">{html.escape(str(label.get('notes') or ''))}</textarea>
    <label for="uncertainty_flags">Uncertainty</label>
    <input type="text" id="uncertainty_flags" name="uncertainty_flags" value="{html.escape(str(label.get('uncertainty_flags') or ''))}"
      placeholder="Uncertainty flags" />
    <label class="check"><input type="checkbox" name="prior_exposure" value="1"
      {'checked' if label.get('prior_exposure') else ''} /> Prior exposure to AI output / this text</label>
    """

    disabled = "disabled" if locked else ""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Golden blind labeller ({html.escape(SET_ID)})</title>
  <style>
    body {{ font-family: system-ui, sans-serif; margin: 1.5rem; max-width: 52rem; line-height: 1.4; }}
  header {{ margin-bottom: 1rem; }}
    .nav {{ display: inline-block; margin: 0.1rem; padding: 0.2rem 0.45rem;
      border: 1px solid #ccc; border-radius: 4px; text-decoration: none; font-size: 0.85rem; }}
    .nav.active {{ background: #1a5; color: #fff; border-color: #1a5; }}
    .meta {{ color: #555; font-size: 0.9rem; }}
    .feedback {{ white-space: pre-wrap; background: #f6f6f6; padding: 0.75rem; border-radius: 6px; }}
    form label {{ display: block; margin-top: 0.6rem; font-weight: 600; }}
    form select, form input[type=text], form textarea {{ width: 100%; max-width: 40rem; }}
    button {{ margin-top: 1rem; margin-right: 0.5rem; padding: 0.4rem 0.9rem; }}
    .warn {{ color: #a40; }}
    #status {{ margin-top: 1rem; font-size: 0.9rem; }}
  </style>
</head>
<body>
  <header>
    <h1>Blind golden-set labeller</h1>
    <p class="meta">Set <strong>{html.escape(SET_ID)}</strong> —
      progress {progress.get('complete_n', 0)}/{progress.get('golden_n', 0)} complete,
      {progress.get('saved_n', 0)} saved.
      {'Locked.' if progress.get('all_locked') else 'Unlocked.'}</p>
    <nav>{''.join(nav)}</nav>
  </header>
  <article>
    <p><strong>Record</strong> {html.escape(rid)} &middot;
      <strong>Source</strong> {html.escape(item.get('source') or '')}</p>
    <div class="feedback">{html.escape(item.get('feedback_text') or '')}</div>
  </article>
  {field_block()}
  <form id="labelForm" method="post" action="/api/label">
    <input type="hidden" name="record_id" value="{html.escape(rid)}" />
    {form_fields}
    <button type="submit" {disabled}>Save label</button>
  </form>
  <button type="button" id="lockBtn" {'disabled' if progress.get('all_locked') else ''}>Lock all 20</button>
  <p id="status"></p>
  <script>
    document.getElementById('labelForm').addEventListener('submit', async (e) => {{
      e.preventDefault();
      const fd = new FormData(e.target);
      const body = Object.fromEntries(fd.entries());
      if (body.prior_exposure) body.prior_exposure = true;
      else body.prior_exposure = false;
      const res = await fetch('/api/label', {{
        method: 'POST',
        headers: {{ 'Content-Type': 'application/json' }},
        body: JSON.stringify(body),
      }});
      const data = await res.json();
      document.getElementById('status').textContent = JSON.stringify(data);
    }});
    document.getElementById('lockBtn').addEventListener('click', async () => {{
      const res = await fetch('/api/lock', {{ method: 'POST' }});
      document.getElementById('status').textContent = await res.text();
      location.reload();
    }});
    fetch('/api/status').then(r => r.json()).then(s => {{
      if (s.all_locked) document.getElementById('lockBtn').disabled = true;
    }});
  </script>
</body>
</html>"""


def make_handler(db_path: str) -> type[BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        server_version = "GoldenLabel/1.0"

        def log_message(self, fmt: str, *args: Any) -> None:  # noqa: ARG002
            return  # quiet localhost server

        def _json(self, code: int, payload: dict[str, Any]) -> None:
            body = json.dumps(payload).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _read_json(self) -> dict[str, Any]:
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(length) if length else b"{}"
            try:
                return json.loads(raw.decode("utf-8"))
            except json.JSONDecodeError:
                return {}

        def do_GET(self) -> None:  # noqa: N802
            parsed = urllib.parse.urlparse(self.path)
            path = parsed.path.rstrip("/") or "/"
            if path == "/api/status":
                prog = labels_progress(db_path)
                payload = dict(prog)
                if not prog.get("all_locked"):
                    payload["ai_predictions"] = "hidden_until_lock"
                self._json(200, payload)
                return
            if path == "/api/compare":
                prog = labels_progress(db_path)
                if not prog.get("all_locked"):
                    self._json(403, {"ok": False, "error": "labels_not_locked"})
                    return
                report, _md = build_evaluation_report(db_path)
                bundle = {b["record_id"]: b for b in generate_label_bundle(db_path)}
                labels = load_human_labels(db_path)
                ai_by_id: dict[str, Any] = {}
                if report.get("status") == "ok" or report.get("reason") == "ai_predictions_missing":
                    from researcher.golden_eval import fetch_ai_predictions_golden, golden_record_ids

                    ai_by_id = fetch_ai_predictions_golden(db_path, golden_record_ids())
                rows = []
                for rid, label in labels.items():
                    row: dict[str, Any] = {
                        "record_id": rid,
                        "source": (bundle.get(rid) or {}).get("source"),
                        "human": human_label_fields(label),
                    }
                    if ai_by_id.get(rid):
                        row["ai"] = extract_ai_fields(ai_by_id[rid])
                    else:
                        row["ai"] = "pending"
                    rows.append(row)
                self._json(200, {"ok": True, "metrics": report, "rows": rows})
                return
            if path in {"/", "/index.html"}:
                qs = urllib.parse.parse_qs(parsed.query)
                idx = int(qs.get("i", ["0"])[0])
                bundle = generate_label_bundle(db_path)
                labels = load_human_labels(db_path)
                prog = labels_progress(db_path)
                page = _render_page(bundle, idx, labels, prog)
                body = page.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            self._json(404, {"ok": False, "error": "not_found"})

        def do_POST(self) -> None:  # noqa: N802
            parsed = urllib.parse.urlparse(self.path)
            path = parsed.path.rstrip("/")
            if path == "/api/label":
                data = self._read_json()
                rid = (data.get("record_id") or "").strip()
                if not rid:
                    self._json(400, {"ok": False, "error": "missing_record_id"})
                    return
                try:
                    save_human_label(db_path, rid, data, reviewer=DEFAULT_REVIEWER)
                except ValueError as exc:
                    self._json(409, {"ok": False, "error": str(exc)})
                    return
                self._json(200, {"ok": True, "record_id": rid})
                return
            if path == "/api/lock":
                out = lock_all_labels(db_path)
                code = 200 if out.get("ok") else 400
                self._json(code, out)
                return
            self._json(404, {"ok": False, "error": "not_found"})

    return Handler


def serve(db_path: str, host: str = "127.0.0.1", port: int = 8765) -> None:
    if host not in {"127.0.0.1", "localhost"}:
        raise ValueError("bind_localhost_only")
    init_db(db_path)
    handler = make_handler(db_path)
    server = HTTPServer((host, port), handler)
    print(f"Golden blind labeller at http://{host}:{port}/ (Ctrl+C to stop)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.", flush=True)


def main(argv: list[str] | None = None) -> int:
    import argparse

    root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description="Local blind golden-set labelling server")
    parser.add_argument("--db", default=str(root / "private" / "runs.sqlite"))
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args(argv)
    serve(args.db, host=args.host, port=args.port)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())