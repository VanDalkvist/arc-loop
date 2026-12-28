#!/usr/bin/env python3
"""Read-only aggregate projection of the eleven allowed Pi Roam threads.

Usage:
  python3 audit-session-telemetry-max.py [--pretty] DB [DB ...]

Each input SQLite file is opened with mode=ro. Only the eleven explicitly
allowed conversation ids are read. Nothing prints message text, thinking,
system prompts, tool output, paths, names or secrets: the output contains
only counters, durations, token/cost aggregates, public entry ids and
tool names. Missing fields are reported as null/unknown, never as zero.
It works on a consistent online-backup snapshot of the live store or on the
lightweight arc-{44,49,48}.sqlite exports (missing usage/details then stay
null instead of being invented).
"""
import collections
import datetime
import json
import re
import sqlite3
import sys

ALLOWED = [
    ("44", "author", 21913),
    ("44", "review", 21873),
    ("49", "author", 21921),
    ("49", "review", 21881),
    ("48", "author", 27951),
    ("48", "review", 27937),
    ("48", "executor", 28302),
    ("48", "successor", 28336),
    ("48", "A", 30203),
    ("48", "B", 30217),
    ("48", "editor", 30231),
]
ALLOWED_IDS = tuple(cid for _, _, cid in ALLOWED)
TZ = datetime.timezone(datetime.timedelta(hours=3))

# Fixed pattern control: shell command text vs non-command text fields.
CONTROL_PATTERNS = (
    "lint-content",
    "check-content",
    "arc show",
    "arc plan",
    "npm run",
    "git diff",
    "node scripts/",
    "node -e",
)


def connect_ro(path):
    return sqlite3.connect("file:" + path + "?mode=ro", uri=True)


def union_ms(intervals):
    if not intervals:
        return 0
    intervals = sorted(intervals)
    total = 0
    cur_s, cur_e = intervals[0]
    for s, e in intervals[1:]:
        if s <= cur_e:
            cur_e = max(cur_e, e)
        else:
            total += cur_e - cur_s
            cur_s, cur_e = s, e
    return total + cur_e - cur_s


def dt_local(ms):
    return datetime.datetime.fromtimestamp(ms / 1000, TZ).strftime("%d %H:%M:%S.%f")[:-3]


def load_rows(paths):
    rows = {}
    tasks = {}
    for path in paths:
        con = connect_ro(path)
        ph = ",".join("?" * len(ALLOWED_IDS))
        for rid, cid, seq, raw in con.execute(
            'select id,conversation_id,commit_seq,record from "pi.harness.durable:entries" '
            "where conversation_id in (%s) order by id" % ph,
            ALLOWED_IDS,
        ):
            key = (cid, rid)
            if key not in rows:
                rows[key] = (seq, raw)
        try:
            for cid, kind, status, background, abort_requested, n in con.execute(
                'select conversation_id,kind,status,background,abort_requested,count(*) '
                'from "pi.harness.durable:tasks" where conversation_id in (%s) '
                "group by 1,2,3,4,5" % ph,
                ALLOWED_IDS,
            ):
                tasks[(cid, kind, status, background, abort_requested)] = n
        except sqlite3.OperationalError:
            pass
        con.close()
    byconv = collections.defaultdict(list)
    for (cid, rid), (seq, raw) in sorted(rows.items()):
        byconv[cid].append((rid, seq, json.loads(raw)))
    return byconv, tasks


def strip_heredocs(cmd):
    lines = cmd.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        out.append(line)
        m = re.search(r"<<-?\s*['\"]?([A-Za-z_][A-Za-z0-9_]*)", line)
        if m:
            delim = m.group(1)
            i += 1
            while i < len(lines) and lines[i].strip() != delim:
                i += 1
        i += 1
    return "\n".join(out)


def split_segments(cmd):
    """Heuristic shell lexer: quote-aware, heredoc body skipped.

    It counts command positions; it is not a shell interpreter: expansions,
    eval, scripts and test harnesses can hide or create commands.
    """
    cmd = strip_heredocs(cmd)
    segs = []
    buf = []
    quote = None
    i = 0
    n = len(cmd)

    def push():
        s = "".join(buf).strip()
        if s:
            segs.append(s)
        buf.clear()

    while i < n:
        ch = cmd[i]
        if quote:
            buf.append(ch)
            if ch == quote and (i == 0 or cmd[i - 1] != "\\"):
                quote = None
            i += 1
            continue
        if ch in "'\"`":
            quote = ch
            buf.append(ch)
            i += 1
            continue
        if ch == "\\" and i + 1 < n:
            buf.append(ch)
            buf.append(cmd[i + 1])
            i += 2
            continue
        if ch in "\n;":
            push()
            i += 1
            continue
        if ch == "&" and i + 1 < n and cmd[i + 1] == "&":
            push()
            i += 2
            continue
        if ch == "|":
            push()
            i += 2 if i + 1 < n and cmd[i + 1] == "|" else 1
            continue
        buf.append(ch)
        i += 1
    push()
    return segs


def first_token(seg):
    s = seg.strip()
    while True:
        m = re.match(r"^[A-Za-z_][A-Za-z0-9_]*=\S*\s+", s)
        if m:
            s = s[m.end():]
            continue
        m = re.match(r"^(?:sudo|timeout\s+\S+|command|nohup)\s+", s)
        if m:
            s = s[m.end():]
            continue
        break
    if not s:
        return ""
    return s.split()[0].strip("(){}[]\"'$").split("/")[-1]


def nested_bash_command(arg):
    """Return (command, full_parse_bool). args is JSON or truncated at 200 chars."""
    try:
        parsed = json.loads(arg)
        return parsed.get("command", ""), True
    except Exception:
        m = re.search(r'"command"\s*:\s*"((?:[^"\\]|\\.)*)', arg)
        return (m.group(1) if m else ""), False


def analyze_thread(cid, records, bound=None):
    calls = {}
    results = {}
    events = []
    for rid, seq, rec in records:
        kind = rec.get("kind")
        m = rec["model"][0]
        ts = m.get("timestamp")
        dur = m.get("durationMs") or 0
        e = {"id": rid, "kind": kind, "m": m, "ts": ts, "dur": dur}
        if kind == "pi.harness.input":
            e["s"] = e["e"] = ts
        elif kind == "pi.assistant":
            e["s"] = ts
            e["e"] = ts + dur
        elif kind == "pi.tool-result":
            e["s"] = ts - dur
            e["e"] = ts
            results[m.get("toolCallId")] = e
        elif kind == "pi.system":
            e["s"] = e["e"] = ts
        else:
            continue
        events.append(e)
        if kind == "pi.assistant":
            for c in m.get("content") or []:
                if isinstance(c, dict) and c.get("type") == "toolCall":
                    calls[c["id"]] = {
                        "id": c["id"],
                        "name": c["name"],
                        "args": c.get("arguments"),
                        "s": ts,
                        "e": ts + dur,
                    }
    if bound:
        lo, hi = bound
        inw = lambda s, e: s >= lo and e <= hi
    else:
        inw = lambda s, e: True
    evw = [e for e in events if e["kind"] != "pi.system" and inw(e["s"], e["e"])]
    matched = {
        k: v
        for k, v in calls.items()
        if k in results and inw(v["s"], v["e"]) and inw(results[k]["s"], results[k]["e"])
    }
    unmatched_calls = sum(
        1 for k, v in calls.items() if k not in results and inw(v["s"], v["e"])
    )
    unmatched_results = sum(
        1 for k, v in results.items() if k not in calls and inw(v["s"], v["e"])
    )

    tok = collections.Counter()
    usage_calls = 0
    reason_missing = 0
    costs = collections.Counter()
    cost_calls = 0
    tfp = collections.Counter()
    stops = collections.Counter()
    prompts = []
    model_errors = []
    tool_errors = 0
    inputs = 0
    assistant = 0
    tool_counts = collections.Counter(v["name"] for v in matched.values())
    batch_lens = collections.Counter()
    final_texts = []
    for e in evw:
        m = e["m"]
        if e["kind"] == "pi.assistant":
            assistant += 1
            stops[m.get("stopReason")] += 1
            if m.get("stopReason") == "error":
                model_errors.append(e["id"])
            tcs = [
                c
                for c in (m.get("content") or [])
                if isinstance(c, dict) and c.get("type") == "toolCall"
            ]
            if len(tcs) > 1:
                batch_lens[len(tcs)] += 1
            if m.get("stopReason") == "stop":
                text = "".join(
                    c.get("text", "")
                    for c in (m.get("content") or [])
                    if isinstance(c, dict) and c.get("type") == "text"
                )
                final_texts.append((e["id"], dt_local(e["e"]), len(text)))
            u = m.get("usage")
            if isinstance(u, dict):
                usage_calls += 1
                for k in ("input", "output", "cacheRead", "cacheWrite", "totalTokens"):
                    tok[k] += u.get(k, 0)
                if u.get("reasoning") is None:
                    reason_missing += 1
                else:
                    tok["reasoning"] += u["reasoning"]
                c = u.get("cost") or {}
                cost_calls += 1
                for k in ("input", "output", "cacheRead", "cacheWrite", "total"):
                    costs[k] += c.get(k, 0)
                tfp[str(c.get("totalFromProvider", "absent"))] += 1
                if m.get("stopReason") != "error":
                    prompts.append(
                        (e["id"], u["input"] + u["cacheRead"] + u["cacheWrite"])
                    )
        elif e["kind"] == "pi.tool-result":
            if m.get("isError"):
                tool_errors += 1
        elif e["kind"] == "pi.harness.input":
            inputs += 1

    nested = collections.Counter()
    nested_calls = 0
    codemode_outer = 0
    codemode_with_details = 0
    nested_overlap = 0
    max_nested_ratio = 0.0
    nested_bash = 0
    nested_bash_partial = 0
    bash_calls = 0
    shell_segments = []
    bash_multi = 0
    for e in evw:
        if e["kind"] == "pi.tool-result":
            det = e["m"].get("details")
            if isinstance(det, dict) and isinstance(det.get("calls"), list):
                codemode_with_details += 1
                sm = 0
                for call in det["calls"]:
                    nested_calls += 1
                    nested[call.get("name")] += 1
                    sm += call.get("durationMs") or 0
                    if call.get("name") == "bash":
                        nested_bash += 1
                        arg = call.get("args") or ""
                        if "…" in arg or len(arg) >= 200:
                            nested_bash_partial += 1
                        cmd, _ = nested_bash_command(arg)
                        segs = split_segments(cmd)
                        shell_segments.extend(segs)
                if sm > e["dur"] + 50:
                    nested_overlap += 1
                    max_nested_ratio = max(
                        max_nested_ratio, sm / e["dur"] if e["dur"] else 0
                    )
        elif e["kind"] == "pi.assistant":
            for c in e["m"].get("content") or []:
                if (
                    isinstance(c, dict)
                    and c.get("type") == "toolCall"
                    and c.get("name") == "bash"
                ):
                    bash_calls += 1
                    cmd = (c.get("arguments") or {}).get("command", "")
                    segs = split_segments(cmd)
                    if len(segs) > 1:
                        bash_multi += 1
                    shell_segments.extend(segs)
    codemode_outer = tool_counts.get("codemode", 0)
    cli_tokens = collections.Counter(
        first_token(s) for s in shell_segments if first_token(s)
    )

    intervals = [
        (e["s"], e["e"]) for e in evw if e["kind"] in ("pi.assistant", "pi.tool-result")
    ]
    if not evw:
        return None
    first = min(e["s"] for e in evw)
    last = max(e["e"] for e in evw)
    wall = last - first
    active = union_ms(intervals)
    model_ms = sum(e["dur"] for e in evw if e["kind"] == "pi.assistant")
    tool_ms = sum(e["dur"] for e in evw if e["kind"] == "pi.tool-result")
    tool_iv = [(e["s"], e["e"]) for e in evw if e["kind"] == "pi.tool-result"]
    tool_union = union_ms(tool_iv)
    gaps = []
    si = sorted(intervals)
    if si:
        _, ce = si[0]
        for s, en in si[1:]:
            if s > ce:
                gaps.append(s - ce)
            ce = max(ce, en)
    drops = [
        (a[0], b[0], round(100 * (b[1] - a[1]) / a[1], 1))
        for a, b in zip(prompts, prompts[1:])
        if a[1] > 0 and b[1] < a[1] * 0.7
    ]
    prompt_vals = [p for _, p in prompts]
    has_usage = usage_calls > 0
    has_cost = cost_calls > 0
    has_codemode_details = codemode_outer == 0 or codemode_with_details > 0
    return {
        "conversation_id": cid,
        "entries_non_system": len(evw),
        "inputs": inputs,
        "assistant_calls": assistant,
        "tool_pairs": len(matched),
        "unmatched_calls": unmatched_calls,
        "unmatched_results": unmatched_results,
        "tool_counts": dict(tool_counts),
        "tool_errors_isError": tool_errors,
        "model_error_ids": model_errors,
        "stops": dict(stops),
        "usage_calls": usage_calls,
        "reasoning_missing_calls": reason_missing if has_usage else None,
        "tokens": {
            "input": int(tok["input"]),
            "output": int(tok["output"]),
            "cacheRead": int(tok["cacheRead"]),
            "cacheWrite": int(tok["cacheWrite"]),
            "reasoning_reported": int(tok["reasoning"]),
            "totalTokens": int(tok["totalTokens"]),
            "prompt_derived": int(
                tok["input"] + tok["cacheRead"] + tok["cacheWrite"]
            ),
            "reasoning_undefined_calls": reason_missing,
        }
        if has_usage
        else None,
        "cost_usd_estimate": {k: round(v, 6) for k, v in costs.items()}
        if has_cost
        else None,
        "cost_totalFromProvider": dict(tfp) if has_cost else None,
        "peak_prompt_tokens": max(prompt_vals) if prompt_vals else None,
        "final_prompt_tokens": prompt_vals[-1] if prompt_vals else None,
        "cache_share_pct": round(
            100
            * tok["cacheRead"]
            / (tok["input"] + tok["cacheRead"] + tok["cacheWrite"]),
            1,
        )
        if has_usage and (tok["input"] + tok["cacheRead"] + tok["cacheWrite"])
        else None,
        "prompt_drops_gt30pct": drops,
        "first_local": dt_local(first),
        "last_local": dt_local(last),
        "wall_s": round(wall / 1000, 3),
        "active_s": round(active / 1000, 3),
        "wait_s": round((wall - active) / 1000, 3),
        "model_s": round(model_ms / 1000, 3),
        "tool_s": round(tool_ms / 1000, 3),
        "activity_overlap_s": round(max(0, model_ms + tool_ms - active) / 1000, 3),
        "tool_parallel_overlap_s": round(max(0, tool_ms - tool_union) / 1000, 3),
        "multi_tool_messages": sum(batch_lens.values()),
        "max_tool_calls_per_message": max(batch_lens) if batch_lens else 0,
        "max_gap_s": round(max(gaps, default=0) / 1000, 3),
        "gaps_gt_10s": sum(1 for g in gaps if g > 10000),
        "codemode_top_calls": codemode_outer,
        "codemode_with_details": codemode_with_details,
        "nested_calls": dict(nested) if has_codemode_details else None,
        "nested_calls_total": nested_calls if has_codemode_details else None,
        "nested_parallel_outer_calls": nested_overlap if has_codemode_details else None,
        "max_nested_sum_ratio": round(max_nested_ratio, 2)
        if has_codemode_details
        else None,
        "nested_bash_calls": nested_bash if has_codemode_details else None,
        "nested_bash_args_truncated": nested_bash_partial
        if has_codemode_details
        else None,
        "shell_heuristic": {
            "bash_tool_calls": bash_calls,
            "bash_with_multiple_segments": bash_multi,
            "segments": len(shell_segments),
            "tokens_top12": dict(cli_tokens.most_common(12)),
            "key_tokens": {
                k: cli_tokens.get(k, 0)
                for k in ("arc-loop", "arc", "node", "npm", "git", "python3")
            },
        },
        "final_answers": final_texts,
        "entries_incl_system": len(records),
    }


def thread_boundary(records):
    """Second input -> completion of first text stop after it.

    For 48 A/B this is 04:11:16 -> first final answer (follow-up excluded);
    for editor 04:24:12 -> 04:25:22.
    """
    events = []
    stops = []
    inputs = []
    for rid, seq, rec in records:
        m = rec["model"][0]
        if rec["kind"] == "pi.harness.input":
            inputs.append((rid, m["timestamp"]))
        elif rec["kind"] == "pi.assistant" and m.get("stopReason") == "stop":
            stops.append(
                (rid, m["timestamp"], m["timestamp"] + (m.get("durationMs") or 0))
            )
    inputs.sort(key=lambda x: x[1])
    if len(inputs) < 2:
        return None
    task = inputs[1][1]
    ends = [e for _, ts, e in stops if e >= task]
    if not ends:
        return None
    return task, min(ends)


def main():
    args = [a for a in sys.argv[1:] if a != "--pretty"]
    pretty = "--pretty" in sys.argv
    if not args:
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    byconv, tasks = load_rows(args)
    threads = {}
    full_records_by_conv = {}
    for arc, role, cid in ALLOWED:
        recs = byconv.get(cid, [])
        if not recs:
            continue
        full_records_by_conv[cid] = recs
        threads.setdefault(arc, {})[role] = analyze_thread(cid, recs)

    # Arc aggregates over full threads present.
    arcs = {}
    for arc in ("44", "49", "48"):
        roles = threads.get(arc) or {}
        if not roles:
            continue
        iv = []
        toks = collections.Counter()
        cost = 0.0
        cost_ok = True
        usage_ok = True
        for cid in [c for a, _, c in ALLOWED if a == arc and c in full_records_by_conv]:
            recs = full_records_by_conv[cid]
            for rid, seq, rec in recs:
                m = rec["model"][0]
                ts = m.get("timestamp")
                dur = m.get("durationMs") or 0
                if rec["kind"] == "pi.assistant":
                    iv.append((ts, ts + dur))
                    u = m.get("usage")
                    if isinstance(u, dict):
                        for k in ("input", "output", "cacheRead", "cacheWrite", "totalTokens"):
                            toks[k] += u.get(k, 0)
                        if u.get("reasoning") is not None:
                            toks["reasoning_reported"] += u["reasoning"]
                        cost += (u.get("cost") or {}).get("total", 0)
                    else:
                        usage_ok = False
                elif rec["kind"] == "pi.tool-result":
                    iv.append((ts - dur, ts))
        if not iv:
            continue
        wall = (max(e for _, e in iv) - min(s for s, _ in iv)) / 1000
        active = union_ms(iv) / 1000
        arcs[arc] = {
            "wall_s": round(wall, 3),
            "active_union_s": round(active, 3),
            "wait_s": round(wall - active, 3),
            "role_wall_sum_s": round(sum(m["wall_s"] for m in roles.values()), 3),
            "active_sum_roles_s": round(sum(m["active_s"] for m in roles.values()), 3),
            "parallel_factor": round(
                sum(m["active_s"] for m in roles.values()) / active, 2
            )
            if active
            else None,
            "tool_pairs": sum(m["tool_pairs"] for m in roles.values()),
            "assistant_calls": sum(m["assistant_calls"] for m in roles.values()),
            "tokens": {
                k: int(toks[k])
                for k in (
                    "input",
                    "output",
                    "cacheRead",
                    "cacheWrite",
                    "reasoning_reported",
                    "totalTokens",
                )
            }
            if usage_ok
            else None,
            "cost_usd_estimate": round(cost, 6) if usage_ok else None,
        }

    # Equal boundaries for A/B (and separate editor check).
    pair = {}
    for role in ("A", "B", "editor"):
        cid = {"A": 30203, "B": 30217, "editor": 30231}[role]
        recs = full_records_by_conv.get(cid)
        if not recs:
            continue
        bound = thread_boundary(recs)
        if not bound:
            continue
        m = analyze_thread(cid, recs, bound)
        if not m:
            continue
        pair[role] = {
            "task_input_local": dt_local(bound[0]),
            "first_answer_end_local": dt_local(bound[1]),
            "elapsed_s": round((bound[1] - bound[0]) / 1000, 3),
            "active_s": m["active_s"],
            "wait_s": m["wait_s"],
            "assistant_calls": m["assistant_calls"],
            "tool_pairs": m["tool_pairs"],
            "tool_counts": m["tool_counts"],
            "tokens": m["tokens"],
            "cost_usd_estimate": m["cost_usd_estimate"],
            "peak_prompt_tokens": m["peak_prompt_tokens"],
            "tool_errors_isError": m["tool_errors_isError"],
            "model_errors": len(m["model_error_ids"]),
            "multi_tool_messages": m["multi_tool_messages"],
            "tool_parallel_overlap_s": m["tool_parallel_overlap_s"],
            "shell_heuristic": m["shell_heuristic"],
            "final_answers": m["final_answers"],
        }

    # Coverage and fixed controls.
    total_entries = sum(len(v) for v in full_records_by_conv.values())
    kinds = collections.Counter()
    usage_present = 0
    assistant_n = 0
    toolresult_n = 0
    toolresult_meta = 0
    nested_present = 0
    input_author_present = 0
    input_author_kinds = collections.Counter()
    tfp_all = collections.Counter()
    tokens_equal = 0
    cost_equal = 0
    contract_token = []
    pattern_exec = collections.Counter()
    pattern_text = collections.Counter()
    for arc, role, cid in ALLOWED:
        for rid, seq, rec in full_records_by_conv.get(cid, []):
            kind = rec.get("kind")
            kinds[kind] += 1
            m = rec["model"][0]
            if kind == "pi.assistant":
                assistant_n += 1
                u = m.get("usage")
                if isinstance(u, dict):
                    usage_present += 1
                    c = u.get("cost") or {}
                    tfp_all[str(c.get("totalFromProvider", "absent"))] += 1
                    if u["totalTokens"] == (
                        u["input"] + u["output"] + u["cacheRead"] + u["cacheWrite"]
                    ):
                        tokens_equal += 1
                    if abs(
                        c.get("total", 0)
                        - sum(
                            c.get(k, 0)
                            for k in ("input", "output", "cacheRead", "cacheWrite")
                        )
                    ) < 1e-9:
                        cost_equal += 1
                for tc in m.get("content") or []:
                    if (
                        isinstance(tc, dict)
                        and tc.get("type") == "toolCall"
                        and tc.get("name") == "bash"
                    ):
                        cmd = (tc.get("arguments") or {}).get("command", "")
                        for p in CONTROL_PATTERNS:
                            if p in cmd:
                                pattern_exec[p] += 1
            elif kind == "pi.harness.input":
                if isinstance(rec.get("data"), dict) and rec["data"].get("author"):
                    input_author_present += 1
                    a = rec["data"]["author"]
                    if isinstance(a, dict):
                        input_author_kinds[a.get("kind")] += 1
            elif kind == "pi.tool-result":
                toolresult_n += 1
                det = m.get("details")
                if isinstance(det, dict) and isinstance(det.get("calls"), list):
                    nested_present += 1
                if (
                    m.get("toolCallId") is not None
                    and m.get("toolName") is not None
                    and "isError" in m
                    and "durationMs" in m
                ):
                    toolresult_meta += 1
                txt = "".join(
                    c.get("text", "")
                    for c in (m.get("content") or [])
                    if isinstance(c, dict)
                )
                if "CONTRACT_UNAVAILABLE" in txt:
                    contract_token.append(
                        {"id": rid, "conversation_id": cid, "tool": m.get("toolName"), "isError": m.get("isError")}
                    )
                det = m.get("details")
                if isinstance(det, dict) and isinstance(det.get("calls"), list):
                    for call in det["calls"]:
                        if call.get("name") == "bash":
                            cmd, _ = nested_bash_command(call.get("args") or "")
                            for p in CONTROL_PATTERNS:
                                if p in cmd:
                                    pattern_exec[p] += 1
            # non-command text fields for pattern control
            texts = []
            if kind == "pi.tool-result":
                texts = [
                    c.get("text", "")
                    for c in (m.get("content") or [])
                    if isinstance(c, dict)
                ]
            elif kind == "pi.harness.input":
                texts = [
                    c.get("text", "")
                    for c in (m.get("content") or [])
                    if isinstance(c, dict)
                ]
            elif kind == "pi.assistant":
                texts = [
                    c.get("text", "")
                    for c in (m.get("content") or [])
                    if isinstance(c, dict) and c.get("type") == "text"
                ]
                for c in m.get("content") or []:
                    if (
                        isinstance(c, dict)
                        and c.get("type") == "toolCall"
                        and c.get("name") == "write"
                    ):
                        texts.append(str((c.get("arguments") or {}).get("content", "")))
            for t in texts:
                for p in CONTROL_PATTERNS:
                    if p in t:
                        pattern_text[p] += 1

    coverage = {
        "allowed_entries": total_entries,
        "kinds": dict(kinds),
        "assistant_calls": assistant_n,
        "usage_present": usage_present,
        "usage_totalTokens_equals_parts": tokens_equal,
        "cost_total_equals_parts": cost_equal,
        "cost_totalFromProvider": dict(tfp_all),
        "tool_results": toolresult_n,
        "tool_results_with_meta": toolresult_meta,
        "codemode_results_with_details": nested_present,
        "input_author_present": input_author_present,
        "input_author_kinds": dict(input_author_kinds),
        "contract_unavailable_results": len(contract_token),
        "contract_unavailable_entries": contract_token[:20],
        "pattern_control": {
            "in_executed_shell_command_strings_note": "substring occurrences, not invocation counts",
            "in_shell_command_strings": dict(pattern_exec),
            "in_non_command_text_fields": dict(pattern_text),
        },
    }

    out = {
        "schema": "arc-audit-session-telemetry-max/1",
        "method": {
            "wall": "max(event end) - min(event start) over non-system entries",
            "assistant_interval": "[timestamp, timestamp + durationMs]",
            "tool_result_interval": "[timestamp - durationMs, timestamp]",
            "active": "union length of assistant and top-level tool-result intervals (nested codemode work counted inside its outer codemode result; parallel tool calls unioned)",
            "wait": "wall - active; includes waiting for inputs/external events and scheduler gaps, not attributable without an external trace",
            "pair_boundary": "second input timestamp -> completion (timestamp+durationMs) of the first stop after it",
            "tokens": "Pi Usage: input uncached; output includes reasoning; cacheRead/cacheWrite separate; totalTokens=input+output+cacheRead+cacheWrite; do not add reasoning again",
            "cost": "items cost.* are catalog estimate (totalFromProvider=false), not provider invoice",
            "unknown": "missing fields stay null; zero on error stop is placeholder, not measured zero",
        },
        "coverage": {
            **coverage,
            "tasks": [
                {
                    "conversation_id": cid,
                    "kind": kind,
                    "status": status,
                    "background": background,
                    "abort_requested": abort_requested,
                    "count": n,
                }
                for (cid, kind, status, background, abort_requested), n in sorted(tasks.items())
            ],
        },
        "threads": threads,
        "arcs": arcs,
        "pair": pair,
    }
    text = json.dumps(out, ensure_ascii=False, sort_keys=True, indent=None if not pretty else 1)
    print(text)


if __name__ == "__main__":
    main()
