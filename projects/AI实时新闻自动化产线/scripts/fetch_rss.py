#!/usr/bin/env python3
"""
0-Token AI 实时新闻 RSS/Atom 抓取脚本（仅依赖 Python 3.9+ 标准库）。

功能：
1. 读取 sources.json 中的已启用信源，并发抓取最新条目；
2. 过滤出最近 N 小时（默认 24 小时）内发布的资讯；
3. 对照 news_history.md 进行近 7 天链接去重，自动剔除重复报道；
4. 按日期输出原始简报至 01_raw_inbox/YYYY-MM-DD_raw.md，并滚动维护 7 天防重台账。
"""

import argparse
import concurrent.futures
import gzip
import html
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

TRACKING_QUERY_KEYS = {
    "ref",
    "fbclid",
    "gclid",
    "mc_cid",
    "mc_eid",
    "igshid",
    "spm",
    "source",
}

PRIORITY_ORDER = {"S": 0, "A": 1, "B": 2, "C": 3}

ILLEGAL_XML_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")
HTML_TAG_RE = re.compile(r"<[^>]+>")
SCRIPT_STYLE_RE = re.compile(r"<(script|style)\b[^>]*>.*?</\1>", re.IGNORECASE | re.DOTALL)
WHITESPACE_RE = re.compile(r"\s+")
MD_LINK_RE = re.compile(r"\[[^\]]*\]\((https?://[^)\s]+)\)")
BARE_URL_RE = re.compile(r"https?://[^\s<>\]\|)\"']+")
HISTORY_ROW_DATE_RE = re.compile(r"^\|\s*(\d{4}-\d{2}-\d{2})\s*\|")

DEFAULT_HISTORY_HEADER = """# AI 新闻 7 天防重台账

> 自动/手动记录近 7 天内已抓取、已选题或已发布的新闻链接。`scripts/fetch_rss.py` 运行时会自动跳过本表中已存在的链接，并按 7 天滚动窗口维护台账。

| 日期 | 标题 | 来源 | 链接 | 状态 |
| :--- | :--- | :--- | :--- | :--- |"""


def local_name(tag: str) -> str:
    """Return lowercase XML local tag name without namespace."""
    if "}" in tag:
        return tag.split("}", 1)[1].lower()
    return tag.lower()


def normalize_url(url: str) -> str:
    """Normalize URL for reliable deduplication across feeds and history."""
    raw = (url or "").strip()
    if not raw:
        return ""
    try:
        parts = urllib.parse.urlsplit(raw)
    except ValueError:
        return raw

    scheme = parts.scheme.lower()
    netloc = parts.netloc.lower()
    if netloc.startswith("www.") and len(netloc) > 4:
        # Keep www intact or normalize? Keep netloc lowercase as-is to avoid breaking strict hosts,
        # while removing tracking params, fragment, and trailing slash.
        pass

    filtered_query = []
    if parts.query:
        for k, v in urllib.parse.parse_qsl(parts.query, keep_blank_values=True):
            kl = k.lower()
            if kl.startswith("utm_") or kl in TRACKING_QUERY_KEYS:
                continue
            filtered_query.append((k, v))

    query = urllib.parse.urlencode(filtered_query, doseq=True)
    path = parts.path.rstrip("/")
    return urllib.parse.urlunsplit((scheme, netloc, path, query, ""))


def parse_datetime(raw: Optional[str]) -> Optional[datetime]:
    """Parse RFC 2822 or ISO-8601 datetime strings into timezone-aware UTC datetime."""
    if not raw:
        return None
    text = raw.strip()
    if not text:
        return None

    # 1. Try RFC 2822 (standard RSS pubDate)
    try:
        dt = parsedate_to_datetime(text)
        if dt is not None:
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc)
    except (TypeError, ValueError, IndexError):
        pass

    # 2. Try ISO-8601 (Atom published/updated, compatible with Python 3.9)
    iso = text
    if iso.endswith(("Z", "z")):
        iso = iso[:-1] + "+00:00"
    # Normalize +HHMM / -HHMM timezone suffix to +HH:MM / -HH:MM for Python 3.9 fromisoformat
    iso = re.sub(r"([+-]\d{2})(\d{2})$", r"\1:\2", iso)
    # Truncate fractional seconds longer than 6 digits (e.g. nanoseconds)
    iso = re.sub(r"\.(\d{6})\d+", r".\1", iso)
    try:
        dt = datetime.fromisoformat(iso)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        pass

    # 3. Fallback common date formats
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d", "%Y/%m/%d %H:%M:%S", "%Y/%m/%d"):
        try:
            dt = datetime.strptime(text[:19], fmt)
            return dt.replace(tzinfo=timezone.utc)
        except ValueError:
            continue

    return None


def clean_html(raw: Optional[str], max_len: int = 280) -> str:
    """Strip HTML tags/entities and collapse whitespace into a concise plain summary."""
    if not raw:
        return ""
    text = html.unescape(raw)
    text = SCRIPT_STYLE_RE.sub(" ", text)
    text = HTML_TAG_RE.sub(" ", text)
    text = html.unescape(text)
    text = WHITESPACE_RE.sub(" ", text).strip()
    if len(text) > max_len:
        return text[: max_len - 3].rstrip() + "..."
    return text


def match_keywords(text: str, keywords: List[str]) -> bool:
    """Case-insensitive keyword matching with boundary checks for short acronyms."""
    if not keywords:
        return True
    haystack = text.lower()
    for kw in keywords:
        token = kw.strip().lower()
        if not token:
            continue
        if len(token) <= 3 and token.isascii() and token.isalnum():
            pattern = r"(?<![a-z0-9])" + re.escape(token) + r"s?(?![a-z0-9])"
            if re.search(pattern, haystack):
                return True
        else:
            if token in haystack:
                return True
    return False


def extract_link_from_element(elem: ET.Element, is_atom: bool) -> str:
    """Extract canonical article link from an RSS <item> or Atom <entry>."""
    if is_atom:
        fallback_href = ""
        for child in elem:
            if local_name(child.tag) == "link":
                href = (child.attrib.get("href") or "").strip()
                rel = (child.attrib.get("rel") or "alternate").strip().lower()
                if href:
                    if rel == "alternate":
                        return href
                    if not fallback_href:
                        fallback_href = href
                elif child.text and child.text.strip():
                    if not fallback_href:
                        fallback_href = child.text.strip()
        if fallback_href:
            return fallback_href

    # RSS 2.0 / RSS 1.0
    guid_candidate = ""
    for child in elem:
        name = local_name(child.tag)
        if name == "link":
            if child.text and child.text.strip():
                return child.text.strip()
            href = (child.attrib.get("href") or "").strip()
            if href:
                return href
        elif name == "guid":
            txt = (child.text or "").strip()
            if txt.startswith(("http://", "https://")):
                guid_candidate = txt
    return guid_candidate


def extract_date_from_element(elem: ET.Element) -> Optional[datetime]:
    """Extract publication/update timestamp from an item/entry or channel/feed header."""
    date_priority = ("pubdate", "published", "updated", "date", "lastbuilddate", "issued", "created")
    candidates: Dict[str, str] = {}
    for child in elem:
        name = local_name(child.tag)
        if name in date_priority and child.text and child.text.strip():
            candidates[name] = child.text.strip()
    for key in date_priority:
        if key in candidates:
            parsed = parse_datetime(candidates[key])
            if parsed is not None:
                return parsed
    return None


def parse_feed(xml_bytes: bytes, source: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Parse RSS 2.0, RSS 1.0/RDF, or Atom XML into normalized item dicts."""
    text = xml_bytes.decode("utf-8", errors="replace")
    text = ILLEGAL_XML_CHARS_RE.sub("", text).lstrip("\ufeff \t\r\n")
    root = ET.fromstring(text)
    root_local = local_name(root.tag)

    # Determine feed-level fallback timestamp (e.g. GitHub Trending sets pubDate on <channel>)
    feed_fallback_dt: Optional[datetime] = None
    channel_elem = None
    if root_local == "rss":
        for child in root:
            if local_name(child.tag) == "channel":
                channel_elem = child
                break
        if channel_elem is not None:
            feed_fallback_dt = extract_date_from_element(channel_elem)
    elif root_local == "feed":
        feed_fallback_dt = extract_date_from_element(root)
    else:
        # RDF / RSS 1.0
        for child in root:
            if local_name(child.tag) == "channel":
                feed_fallback_dt = extract_date_from_element(child)
                break

    # Collect <item> or <entry> elements regardless of XML namespace
    entries: List[Tuple[ET.Element, bool]] = []
    for elem in root.iter():
        lname = local_name(elem.tag)
        if lname == "item":
            entries.append((elem, False))
        elif lname == "entry":
            entries.append((elem, True))

    keywords = source.get("keywords") or []
    max_items = int(source.get("max_items") or 20)
    parsed_items: List[Dict[str, Any]] = []

    for elem, is_atom in entries:
        title_raw = ""
        summary_raw = ""
        content_raw = ""

        for child in elem:
            lname = local_name(child.tag)
            if lname == "title":
                title_raw = "".join(child.itertext())
            elif lname in ("description", "summary") and not summary_raw:
                summary_raw = "".join(child.itertext())
            elif lname in ("content", "encoded") and not content_raw:
                content_raw = "".join(child.itertext())

        title = clean_html(title_raw, max_len=240)
        summary = clean_html(summary_raw or content_raw, max_len=280)
        link = extract_link_from_element(elem, is_atom=is_atom)
        if not title or not link:
            continue

        published_utc = extract_date_from_element(elem) or feed_fallback_dt
        if published_utc is None:
            continue

        if keywords and not match_keywords(f"{title} {summary}", keywords):
            continue

        parsed_items.append(
            {
                "title": title,
                "url": link.strip(),
                "norm_url": normalize_url(link),
                "summary": summary or "（无摘要，请查看原始链接）",
                "published_utc": published_utc,
                "source_name": source.get("name", "Unknown"),
                "category": source.get("category", "general"),
                "priority": str(source.get("priority", "B")).upper(),
            }
        )

    # Sort newest first before applying per-source cap
    parsed_items.sort(key=lambda x: x["published_utc"], reverse=True)
    return parsed_items[:max_items]


def fetch_single_source(
    source: Dict[str, Any],
    timeout_sec: int,
    default_ua: str,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]], Optional[str]]:
    """Download and parse a single RSS/Atom source. Returns (source, items, error_msg)."""
    url = source["url"]
    ua = source.get("user_agent") or default_ua
    headers = {
        "User-Agent": ua,
        "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
    }
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
            raw = resp.read()
            if resp.headers.get("Content-Encoding", "").lower() == "gzip":
                raw = gzip.decompress(raw)
        items = parse_feed(raw, source)
        return source, items, None
    except urllib.error.HTTPError as exc:
        return source, [], f"HTTP {exc.code}"
    except urllib.error.URLError as exc:
        return source, [], f"URL错误: {exc.reason}"
    except ET.ParseError as exc:
        return source, [], f"XML解析失败: {exc}"
    except Exception as exc:
        return source, [], f"{type(exc).__name__}: {exc}"


def load_history(history_path: Path) -> Set[str]:
    """Read existing URLs from news_history.md and return normalized URL set."""
    if not history_path.exists():
        return set()
    content = history_path.read_text(encoding="utf-8", errors="replace")
    urls: Set[str] = set()
    for match in MD_LINK_RE.finditer(content):
        norm = normalize_url(match.group(1))
        if norm:
            urls.add(norm)
    for match in BARE_URL_RE.finditer(content):
        norm = normalize_url(match.group(0))
        if norm:
            urls.add(norm)
    return urls


def sanitize_md_cell(text: str) -> str:
    """Escape Markdown table separators and collapse newlines."""
    return WHITESPACE_RE.sub(" ", text).replace("|", "\\|").strip()


def update_history(
    history_path: Path,
    new_items: List[Dict[str, Any]],
    retention_days: int,
    today_local: date,
) -> int:
    """Prune entries older than retention_days and append newly fetched items."""
    cutoff_date = today_local - timedelta(days=retention_days)
    header_lines: List[str] = []
    kept_rows: List[str] = []

    if history_path.exists():
        lines = history_path.read_text(encoding="utf-8", errors="replace").splitlines()
        sep_idx: Optional[int] = None
        for idx, line in enumerate(lines):
            if line.strip().startswith("| :---"):
                sep_idx = idx
                break
        if sep_idx is not None:
            header_lines = lines[: sep_idx + 1]
            for row in lines[sep_idx + 1 :]:
                stripped = row.strip()
                if not stripped:
                    continue
                m = HISTORY_ROW_DATE_RE.match(stripped)
                if m:
                    try:
                        row_date = datetime.strptime(m.group(1), "%Y-%m-%d").date()
                        if row_date < cutoff_date:
                            continue
                    except ValueError:
                        pass
                kept_rows.append(stripped)
        else:
            header_lines = DEFAULT_HISTORY_HEADER.splitlines()
    else:
        header_lines = DEFAULT_HISTORY_HEADER.splitlines()

    today_str = today_local.strftime("%Y-%m-%d")
    new_rows: List[str] = []
    for item in new_items:
        title_cell = sanitize_md_cell(item["title"])
        source_cell = sanitize_md_cell(item["source_name"])
        url_cell = item["url"].replace(" ", "%20")
        new_rows.append(f"| {today_str} | {title_cell} | {source_cell} | {url_cell} | 已抓取 |")

    all_lines = header_lines + kept_rows + new_rows
    history_path.write_text("\n".join(all_lines) + "\n", encoding="utf-8")
    return len(new_rows)


def format_items_markdown(items: List[Dict[str, Any]], local_tz: Any) -> List[str]:
    """Render fetched items as structured Markdown entries."""
    lines: List[str] = []
    for idx, item in enumerate(items, start=1):
        local_dt = item["published_utc"].astimezone(local_tz)
        ts_str = local_dt.strftime("%Y-%m-%d %H:%M %Z")
        lines.append(
            f"### {idx}. [{item['priority']}] {item['title']}\n"
            f"- **来源**：{item['source_name']} (`{item['category']}`)\n"
            f"- **发布时间**：{ts_str}\n"
            f"- **原文链接**：{item['url']}\n"
            f"- **原始摘要**：{item['summary']}\n"
        )
    return lines


def write_raw_inbox(
    output_path: Path,
    items: List[Dict[str, Any]],
    stats: List[Dict[str, Any]],
    now_local: datetime,
    window_hours: int,
    total_skipped_dup: int,
) -> str:
    """Write or incrementally append today's fetched items to 01_raw_inbox/YYYY-MM-DD_raw.md."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    ok_sources = sum(1 for s in stats if s["error"] is None)
    fail_sources = len(stats) - ok_sources
    local_tz = now_local.tzinfo

    if output_path.exists():
        if not items:
            return "unchanged (no new items)"
        existing = output_path.read_text(encoding="utf-8", errors="replace").rstrip()
        batch_lines = [
            "",
            "---",
            "",
            f"## 增量抓取批次 {now_local.strftime('%H:%M:%S')}（新增 {len(items)} 条，去重跳过 {total_skipped_dup} 条）",
            "",
        ]
        batch_lines.extend(format_items_markdown(items, local_tz))
        output_path.write_text(existing + "\n" + "\n".join(batch_lines) + "\n", encoding="utf-8")
        return "appended"

    header = [
        f"# AI 原始资讯收件箱 — {now_local.strftime('%Y-%m-%d')}",
        "",
        f"> 抓取时间：{now_local.strftime('%Y-%m-%d %H:%M:%S %Z')} | 时间窗口：近 {window_hours} 小时 | "
        f"信源状态：{ok_sources} 成功 / {fail_sources} 失败 | 本批新增：**{len(items)} 条**（7天防重跳过 {total_skipped_dup} 条）",
        "",
        "## 信源抓取概览",
        "",
        "| 信源 | 优先级 | 24h内条目 | 新增入库 | 状态 |",
        "| :--- | :---: | :---: | :---: | :--- |",
    ]
    for s in stats:
        status_text = "OK" if s["error"] is None else f"失败 ({s['error']})"
        header.append(
            f"| {sanitize_md_cell(s['name'])} | {s['priority']} | {s['in_window']} | {s['new_count']} | {status_text} |"
        )
    header.extend(["", "## 今日新增原始资讯", ""])
    if items:
        header.extend(format_items_markdown(items, local_tz))
    else:
        header.append("_本时间窗口内暂无未抓取的新增条目。_\n")

    output_path.write_text("\n".join(header) + "\n", encoding="utf-8")
    return "created"


def parse_args() -> argparse.Namespace:
    pipeline_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="0-Token AI 新闻 RSS/Atom 实时抓取脚本")
    parser.add_argument(
        "--hours",
        type=int,
        default=None,
        help="抓取时间窗口（小时），默认读取 sources.json 中的 default_window_hours (24)",
    )
    parser.add_argument(
        "--sources",
        type=Path,
        default=pipeline_root / "sources.json",
        help="信源配置文件路径",
    )
    parser.add_argument(
        "--history",
        type=Path,
        default=pipeline_root / "news_history.md",
        help="7天防重台账路径",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=pipeline_root / "01_raw_inbox",
        help="原始新闻输出目录",
    )
    parser.add_argument(
        "--retention-days",
        type=int,
        default=7,
        help="news_history.md 保留天数（默认 7 天）",
    )
    parser.add_argument(
        "--no-update-history",
        action="store_true",
        help="仅输出抓取结果，不更新 news_history.md",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if not args.sources.exists():
        print(f"[ERROR] 找不到信源配置文件: {args.sources}", file=sys.stderr)
        return 1

    config = json.loads(args.sources.read_text(encoding="utf-8"))
    window_hours = args.hours if args.hours is not None else int(config.get("default_window_hours", 24))
    timeout_sec = int(config.get("request_timeout_seconds", 15))
    default_ua = str(config.get("user_agent", "ai-news-pipeline/1.0"))
    enabled_sources = [s for s in config.get("sources", []) if s.get("enabled", True)]

    now_local = datetime.now().astimezone()
    now_utc = now_local.astimezone(timezone.utc)
    cutoff_utc = now_utc - timedelta(hours=window_hours)

    seen_urls = load_history(args.history)
    print(f"[INFO] 当前时间: {now_local.strftime('%Y-%m-%d %H:%M:%S %Z')} | 窗口: 近 {window_hours} 小时")
    print(f"[INFO] 已加载防重台账链接: {len(seen_urls)} 条 | 待抓取信源: {len(enabled_sources)} 个")

    results: List[Tuple[Dict[str, Any], List[Dict[str, Any]], Optional[str]]] = []
    max_workers = min(8, max(1, len(enabled_sources)))
    with concurrent.futures.ThreadPoolExecutor(max_workers=max_workers) as pool:
        future_map = {
            pool.submit(fetch_single_source, src, timeout_sec, default_ua): idx
            for idx, src in enumerate(enabled_sources)
        }
        ordered: Dict[int, Tuple[Dict[str, Any], List[Dict[str, Any]], Optional[str]]] = {}
        for fut in concurrent.futures.as_completed(future_map):
            idx = future_map[fut]
            ordered[idx] = fut.result()
        for idx in sorted(ordered):
            results.append(ordered[idx])

    new_items: List[Dict[str, Any]] = []
    stats: List[Dict[str, Any]] = []
    total_skipped_dup = 0

    for src, parsed_items, err in results:
        in_window_items = [item for item in parsed_items if item["published_utc"] >= cutoff_utc]
        src_new_count = 0
        if err is None:
            for item in in_window_items:
                norm = item["norm_url"]
                if not norm or norm in seen_urls:
                    total_skipped_dup += 1
                    continue
                seen_urls.add(norm)
                new_items.append(item)
                src_new_count += 1

        stats.append(
            {
                "name": src.get("name", "Unknown"),
                "priority": str(src.get("priority", "B")).upper(),
                "total_parsed": len(parsed_items),
                "in_window": len(in_window_items),
                "new_count": src_new_count,
                "error": err,
            }
        )

    # Sort final items by priority (S -> A -> B) then newest timestamp first
    new_items.sort(
        key=lambda x: (
            PRIORITY_ORDER.get(x["priority"], 9),
            -x["published_utc"].timestamp(),
        )
    )

    output_path = args.output_dir / f"{now_local.strftime('%Y-%m-%d')}_raw.md"
    write_mode = write_raw_inbox(
        output_path=output_path,
        items=new_items,
        stats=stats,
        now_local=now_local,
        window_hours=window_hours,
        total_skipped_dup=total_skipped_dup,
    )

    added_history = 0
    if not args.no_update_history:
        added_history = update_history(
            history_path=args.history,
            new_items=new_items,
            retention_days=args.retention_days,
            today_local=now_local.date(),
        )

    print("\n--- 抓取汇总 ---")
    for s in stats:
        status = "OK" if s["error"] is None else f"FAIL ({s['error']})"
        print(
            f"  [{s['priority']}] {s['name']:32s} | 解析 {s['total_parsed']:2d} | "
            f"24h内 {s['in_window']:2d} | 新增 {s['new_count']:2d} | {status}"
        )

    print(
        f"\n[DONE] 新增资讯: {len(new_items)} 条 | 防重跳过: {total_skipped_dup} 条 | "
        f"输出 ({write_mode}): {output_path}"
    )
    if not args.no_update_history:
        print(f"[DONE] 台账已更新 ({added_history} 条写入): {args.history}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
