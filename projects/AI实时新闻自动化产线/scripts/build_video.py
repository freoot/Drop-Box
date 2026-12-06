#!/usr/bin/env python3
"""
0-Token 本地 FFmpeg 自动成片脚本（仅依赖 Python 3.9+ 标准库与本机 ffmpeg/ffprobe）。

支持读取某条选题目录下的：
- 配音音频（.mp3 / .wav / .m4a / .aac / .flac）
- 字幕文件（.srt / .ass）
- 多张实证截图（.png / .jpg / .webp 等）及少量 AI 空镜/参考短片（.mp4 / .mov 等）

自动生成：
1. 抖音竖屏版（1080x1920，含模糊背景防裁切、轻微动态缩放、底部大字字幕、角落来源水印）
2. YouTube 横屏版（1920x1080）
"""

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"}
VIDEO_EXTS = {".mp4", ".mov", ".mkv", ".webm", ".m4v"}
AUDIO_EXTS = {".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg"}
SUBTITLE_EXTS = {".srt", ".ass"}

FONT_CANDIDATES = [
    ("/System/Library/Fonts/Hiragino Sans GB.ttc", "Hiragino Sans GB"),
    ("/System/Library/Fonts/STHeiti Medium.ttc", "STHeiti"),
    ("/System/Library/Fonts/Supplemental/Arial Unicode.ttf", "Arial Unicode MS"),
    ("/System/Library/Fonts/PingFang.ttc", "PingFang SC"),
]

LAYOUT_PRESETS: Dict[str, Dict[str, Any]] = {
    "douyin": {
        "suffix": "douyin_1080x1920",
        "width": 1080,
        "height": 1920,
        "fg_width": 1000,
        "fg_height": 1320,
        "fg_top": 190,
        "sub_fontsize": 68,
        "sub_outline": 4,
        "sub_margin_v": 240,
        "sub_margin_lr": 64,
        "wm_fontsize": 30,
        "wm_margin_x": 44,
        "wm_margin_y_top": 110,
        "wm_margin_y_bottom": 110,
    },
    "youtube": {
        "suffix": "youtube_1920x1080",
        "width": 1920,
        "height": 1080,
        "fg_width": 1760,
        "fg_height": 820,
        "fg_top": 95,
        "sub_fontsize": 54,
        "sub_outline": 3,
        "sub_margin_v": 65,
        "sub_margin_lr": 110,
        "wm_fontsize": 28,
        "wm_margin_x": 44,
        "wm_margin_y_top": 36,
        "wm_margin_y_bottom": 44,
    },
}

SRT_TIME_RE = re.compile(
    r"(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})"
)
HTML_INLINE_TAG_RE = re.compile(r"</?(?:i|b|u|s|font\b[^>]*)>", re.IGNORECASE)


def natural_sort_key(path: Path) -> List[Tuple[int, Any]]:
    """Sort paths naturally so 01, 2, 10 appear in numeric order."""
    parts = re.split(r"(\d+)", path.name.lower())
    key: List[Tuple[int, Any]] = []
    for part in parts:
        if not part:
            continue
        if part.isdigit():
            key.append((0, int(part)))
        else:
            key.append((1, part))
    return key


def find_binary(name: str) -> str:
    """Resolve ffmpeg/ffprobe from PATH or common local install locations."""
    found = shutil.which(name)
    if found:
        return found
    for candidate in (Path.home() / ".local" / "bin" / name, Path("/opt/homebrew/bin") / name, Path("/usr/local/bin") / name):
        if candidate.exists():
            return str(candidate)
    raise FileNotFoundError(f"未找到 `{name}` 可执行文件，请先安装 FFmpeg 并确保在 PATH 中可用。")


def detect_chinese_font(
    font_file_override: Optional[str],
    font_name_override: Optional[str],
) -> Tuple[str, str]:
    """Return (font_file_path, ass_font_name) verified to exist locally."""
    if font_file_override:
        p = Path(font_file_override).expanduser().resolve()
        if not p.exists():
            raise FileNotFoundError(f"指定的字体文件不存在: {p}")
        return str(p), font_name_override or p.stem

    for fpath, fname in FONT_CANDIDATES:
        if Path(fpath).exists():
            return fpath, font_name_override or fname

    raise FileNotFoundError("未在 /System/Library/Fonts 中找到可用的中文字体，请通过 --font-file 手动指定。")


def run_cmd(cmd: List[str], cwd: Optional[Path] = None) -> subprocess.CompletedProcess:
    """Run subprocess command and raise detailed error on non-zero exit."""
    proc = subprocess.run(
        cmd,
        cwd=str(cwd) if cwd else None,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    if proc.returncode != 0:
        tail = "\n".join(proc.stderr.strip().splitlines()[-20:])
        raise RuntimeError(f"命令执行失败 (exit={proc.returncode}): {' '.join(cmd)}\n{tail}")
    return proc


def probe_duration(ffprobe_bin: str, media_path: Path) -> float:
    """Probe media duration in seconds using ffprobe."""
    proc = run_cmd(
        [
            ffprobe_bin,
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(media_path),
        ]
    )
    raw = proc.stdout.strip()
    try:
        dur = float(raw)
        if dur <= 0:
            raise ValueError("duration <= 0")
        return dur
    except ValueError as exc:
        raise RuntimeError(f"无法读取媒体时长 `{media_path}`: {raw!r}") from exc


def srt_time_to_ass(h: str, m: str, s: str, ms: str) -> str:
    """Convert SRT timestamp parts into ASS H:MM:SS.cc format."""
    ms_padded = (ms + "000")[:3]
    total_cs = (
        int(h) * 360000
        + int(m) * 6000
        + int(s) * 100
        + round(int(ms_padded) / 10.0)
    )
    hours, rem = divmod(total_cs, 360000)
    mins, rem = divmod(rem, 6000)
    secs, cs = divmod(rem, 100)
    return f"{hours}:{mins:02d}:{secs:02d}.{cs:02d}"


def srt_to_ass(
    srt_path: Path,
    ass_path: Path,
    layout: Dict[str, Any],
    font_name: str,
) -> int:
    """Convert UTF-8 SRT subtitles into styled ASS subtitles for libass."""
    raw = srt_path.read_text(encoding="utf-8-sig", errors="replace")
    blocks = re.split(r"\r?\n\s*\r?\n", raw.strip())

    events: List[str] = []
    for block in blocks:
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        if not lines:
            continue
        time_idx: Optional[int] = None
        match_obj: Optional[re.Match] = None
        for idx, line in enumerate(lines[:2]):
            m = SRT_TIME_RE.search(line)
            if m:
                time_idx = idx
                match_obj = m
                break
        if time_idx is None or match_obj is None:
            continue

        start_ts = srt_time_to_ass(*match_obj.groups()[:4])
        end_ts = srt_time_to_ass(*match_obj.groups()[4:])
        text_lines = lines[time_idx + 1 :]
        if not text_lines:
            continue
        cleaned_lines = [HTML_INLINE_TAG_RE.sub("", ln) for ln in text_lines]
        ass_text = "\\N".join(cleaned_lines).replace("{", "｛").replace("}", "｝")
        events.append(f"Dialogue: 0,{start_ts},{end_ts},Default,,0,0,0,,{ass_text}")

    ass_content = f"""[Script Info]
Title: AI News Auto Captions
ScriptType: v4.00+
WrapStyle: 0
ScaledBorderAndShadow: yes
PlayResX: {layout['width']}
PlayResY: {layout['height']}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{font_name},{layout['sub_fontsize']},&H00FFFFFF,&H000000FF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,{layout['sub_outline']},2,2,{layout['sub_margin_lr']},{layout['sub_margin_lr']},{layout['sub_margin_v']},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
""" + "\n".join(events) + "\n"

    ass_path.write_text(ass_content, encoding="utf-8")
    return len(events)


def discover_inputs(
    topic_dir: Path,
    audio_override: Optional[Path],
    srt_override: Optional[Path],
    media_dir_override: Optional[Path],
) -> Tuple[Path, Optional[Path], List[Dict[str, Any]], Dict[str, Any]]:
    """Discover voiceover, subtitles, visual assets, and optional manifest.json."""
    manifest_path = topic_dir / "manifest.json"
    manifest: Dict[str, Any] = {}
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    scan_dirs: List[Path] = []
    if media_dir_override:
        scan_dirs.append(media_dir_override.resolve())
    else:
        scan_dirs.append(topic_dir.resolve())
        for sub_name in ("media", "assets", "visuals"):
            sub_dir = topic_dir / sub_name
            if sub_dir.is_dir():
                scan_dirs.append(sub_dir.resolve())

    all_files: List[Path] = []
    seen_paths = set()
    for d in scan_dirs:
        if not d.exists():
            continue
        for p in sorted(d.iterdir(), key=natural_sort_key):
            if p.name.startswith(".") or not p.is_file():
                continue
            rp = p.resolve()
            if rp not in seen_paths:
                seen_paths.add(rp)
                all_files.append(rp)

    # Resolve audio
    audio_path: Optional[Path] = None
    if audio_override:
        audio_path = audio_override.expanduser().resolve()
    elif manifest.get("audio"):
        audio_path = (topic_dir / manifest["audio"]).resolve()
    else:
        audio_candidates = [p for p in all_files if p.suffix.lower() in AUDIO_EXTS]
        if audio_candidates:
            audio_path = audio_candidates[0]
    if audio_path is None or not audio_path.exists():
        raise FileNotFoundError(f"在 `{topic_dir}` 中未找到配音音频文件（支持 {sorted(AUDIO_EXTS)}），请检查或通过 --audio 指定。")

    # Resolve subtitle
    srt_path: Optional[Path] = None
    if srt_override:
        srt_path = srt_override.expanduser().resolve()
    elif manifest.get("srt"):
        srt_path = (topic_dir / manifest["srt"]).resolve()
    else:
        srt_candidates = [p for p in all_files if p.suffix.lower() in SUBTITLE_EXTS]
        # Prefer .srt over .ass if both exist unless manifest specifies
        srt_candidates.sort(key=lambda p: (0 if p.suffix.lower() == ".srt" else 1, natural_sort_key(p)))
        if srt_candidates:
            srt_path = srt_candidates[0]
    if srt_override and (srt_path is None or not srt_path.exists()):
        raise FileNotFoundError(f"指定的字幕文件不存在: {srt_override}")

    # Resolve visual media items
    media_items: List[Dict[str, Any]] = []
    if isinstance(manifest.get("items"), list) and manifest["items"]:
        for entry in manifest["items"]:
            rel = entry.get("file") if isinstance(entry, dict) else str(entry)
            cand = (topic_dir / rel).resolve()
            if not cand.exists():
                raise FileNotFoundError(f"manifest.json 中引用的素材不存在: {cand}")
            ext = cand.suffix.lower()
            if ext in IMAGE_EXTS:
                kind = "image"
            elif ext in VIDEO_EXTS:
                kind = "video"
            else:
                raise ValueError(f"不支持的素材格式: {cand}")
            custom_dur = float(entry["duration"]) if isinstance(entry, dict) and entry.get("duration") else None
            media_items.append({"path": cand, "kind": kind, "custom_duration": custom_dur})
    else:
        for p in all_files:
            ext = p.suffix.lower()
            if ext in IMAGE_EXTS:
                media_items.append({"path": p, "kind": "image", "custom_duration": None})
            elif ext in VIDEO_EXTS:
                media_items.append({"path": p, "kind": "video", "custom_duration": None})

    if not media_items:
        raise FileNotFoundError(
            f"在 `{topic_dir}` 中未找到图片或视频素材（支持图片 {sorted(IMAGE_EXTS)} / 视频 {sorted(VIDEO_EXTS)}）。"
        )

    return audio_path, srt_path, media_items, manifest


def allocate_durations(
    ffprobe_bin: str,
    media_items: List[Dict[str, Any]],
    audio_duration: float,
) -> List[Dict[str, Any]]:
    """Allocate per-segment durations summing cleanly to audio_duration."""
    enriched: List[Dict[str, Any]] = []
    for item in media_items:
        copy_item = dict(item)
        if copy_item["kind"] == "video":
            copy_item["natural_duration"] = probe_duration(ffprobe_bin, copy_item["path"])
        else:
            copy_item["natural_duration"] = None
        enriched.append(copy_item)

    # If manifest specifies custom durations for all items, normalize if sum differs significantly
    if all(x["custom_duration"] is not None for x in enriched):
        total_custom = sum(float(x["custom_duration"]) for x in enriched)
        scale = audio_duration / total_custom if total_custom > 0 else 1.0
        raw_durs = [float(x["custom_duration"]) * scale for x in enriched]
    else:
        images = [idx for idx, x in enumerate(enriched) if x["kind"] == "image"]
        videos = [idx for idx, x in enumerate(enriched) if x["kind"] == "video"]
        raw_durs = [0.0] * len(enriched)

        if not videos:
            per_img = audio_duration / len(images)
            for idx in images:
                raw_durs[idx] = per_img
        elif not images:
            total_nat = sum(float(enriched[idx]["natural_duration"]) for idx in videos)
            if total_nat > 0:
                scale = audio_duration / total_nat
                for idx in videos:
                    raw_durs[idx] = float(enriched[idx]["natural_duration"]) * scale
            else:
                per_vid = audio_duration / len(videos)
                for idx in videos:
                    raw_durs[idx] = per_vid
        else:
            # Mixed images + videos: reserve at least min_per_img per image, keep videos at natural length when possible
            min_per_img = min(1.5, (audio_duration * 0.5) / len(images))
            max_video_budget = max(0.2 * len(videos), audio_duration - min_per_img * len(images))
            desired_video_durs = [
                float(enriched[idx]["custom_duration"] or enriched[idx]["natural_duration"])
                for idx in videos
            ]
            total_video_desired = sum(desired_video_durs)
            if total_video_desired > max_video_budget and total_video_desired > 0:
                scale = max_video_budget / total_video_desired
                print(
                    f"[WARN] 视频素材总时长 ({total_video_desired:.2f}s) 过高，"
                    f"已按比例压缩至 {max_video_budget:.2f}s 以保证实证截图展示空间。"
                )
                actual_video_durs = [d * scale for d in desired_video_durs]
            else:
                actual_video_durs = desired_video_durs

            for idx, vdur in zip(videos, actual_video_durs):
                raw_durs[idx] = vdur

            remaining_for_images = max(0.5 * len(images), audio_duration - sum(actual_video_durs))
            per_img = remaining_for_images / len(images)
            for idx in images:
                raw_durs[idx] = per_img

    # Round to 3 decimal places and adjust final segment so total equals audio_duration
    rounded = [max(0.2, round(d, 3)) for d in raw_durs]
    if len(rounded) > 1:
        diff = round(audio_duration - sum(rounded[:-1]), 3)
        if diff >= 0.2:
            rounded[-1] = diff
    else:
        rounded[0] = round(audio_duration, 3)

    for item, dur in zip(enriched, rounded):
        item["duration"] = dur
    return enriched


def print_sop_ratio_report(segments: List[Dict[str, Any]]) -> None:
    """Print SOP 75% evidence / 25% B-roll visual ratio check."""
    total_dur = sum(s["duration"] for s in segments) or 1.0
    img_dur = sum(s["duration"] for s in segments if s["kind"] == "image")
    vid_dur = sum(s["duration"] for s in segments if s["kind"] == "video")
    img_pct = (img_dur / total_dur) * 100.0
    vid_pct = (vid_dur / total_dur) * 100.0

    print("\n--- SOP 画面配比检查 ---")
    print(f"  实证图片占比: {img_dur:.2f}s ({img_pct:.1f}%) | SOP 建议 >= 75%")
    print(f"  动态片段占比: {vid_dur:.2f}s ({vid_pct:.1f}%) | SOP 建议 <= 25%（第三方片段需 < 10%）")
    for s in segments:
        if s["kind"] == "video" and s["duration"] > 5.0:
            print(f"  [!] 提示: 动态片段 `{s['path'].name}` 时长 {s['duration']:.2f}s > 5s，若为第三方引用请裁剪至 3~5s 内并启用左上角 Source 水印。")


def render_image_segment(
    ffmpeg_bin: str,
    image_path: Path,
    out_path: Path,
    duration: float,
    layout: Dict[str, Any],
    fps: int,
    zoom_ratio: float,
    zoom_in: bool,
) -> None:
    """Render static screenshot into blurred backdrop + centered foreground + subtle Ken Burns zoom."""
    w = layout["width"]
    h = layout["height"]
    fg_w = layout["fg_width"]
    fg_h = layout["fg_height"]
    fg_top = layout["fg_top"]
    total_frames = max(1, round(duration * fps))
    denom = max(1, total_frames - 1)

    if zoom_ratio > 0 and total_frames > 1:
        if zoom_in:
            z_expr = f"1+{zoom_ratio:.5f}*on/{denom}"
        else:
            z_expr = f"1+{zoom_ratio:.5f}*(1-on/{denom})"
        zoom_filter = (
            f",zoompan=z='{z_expr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
            f":d={total_frames}:s={w}x{h}:fps={fps}"
        )
    else:
        zoom_filter = f",loop=loop={total_frames - 1}:size=1:start=0,fps={fps}"

    filter_complex = (
        f"[0:v]split=2[bg_raw][fg_raw];"
        f"[bg_raw]scale={w}:{h}:force_original_aspect_ratio=increase,"
        f"crop={w}:{h},gblur=sigma=28,eq=brightness=-0.18:saturation=0.85,setsar=1[bg];"
        f"[fg_raw]scale={fg_w}:{fg_h}:force_original_aspect_ratio=decrease,setsar=1[fg];"
        f"[bg][fg]overlay=(W-w)/2:{fg_top}+({fg_h}-h)/2,"
        f"format=yuv420p{zoom_filter},setsar=1,format=yuv420p[vout]"
    )

    cmd = [
        ffmpeg_bin,
        "-y",
        "-v",
        "error",
        "-i",
        str(image_path),
        "-filter_complex",
        filter_complex,
        "-map",
        "[vout]",
        "-t",
        f"{duration:.3f}",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "18",
        "-pix_fmt",
        "yuv420p",
        "-an",
        str(out_path),
    ]
    run_cmd(cmd)


def render_video_segment(
    ffmpeg_bin: str,
    video_path: Path,
    out_path: Path,
    duration: float,
    layout: Dict[str, Any],
    fps: int,
    video_fit: str,
) -> None:
    """Render dynamic B-roll or clip to normalized target resolution and fps."""
    w = layout["width"]
    h = layout["height"]
    fg_w = layout["fg_width"]
    fg_h = layout["fg_height"]
    fg_top = layout["fg_top"]

    if video_fit == "contain":
        filter_complex = (
            f"[0:v]fps={fps},split=2[bg_raw][fg_raw];"
            f"[bg_raw]scale={w}:{h}:force_original_aspect_ratio=increase,"
            f"crop={w}:{h},gblur=sigma=28,eq=brightness=-0.18:saturation=0.85,setsar=1[bg];"
            f"[fg_raw]scale={fg_w}:{fg_h}:force_original_aspect_ratio=decrease,setsar=1[fg];"
            f"[bg][fg]overlay=(W-w)/2:{fg_top}+({fg_h}-h)/2,setsar=1,format=yuv420p[vout]"
        )
    else:
        filter_complex = (
            f"[0:v]fps={fps},scale={w}:{h}:force_original_aspect_ratio=increase,"
            f"crop={w}:{h},setsar=1,format=yuv420p[vout]"
        )

    cmd = [
        ffmpeg_bin,
        "-y",
        "-v",
        "error",
        "-stream_loop",
        "-1",
        "-i",
        str(video_path),
        "-filter_complex",
        filter_complex,
        "-map",
        "[vout]",
        "-t",
        f"{duration:.3f}",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "18",
        "-pix_fmt",
        "yuv420p",
        "-an",
        str(out_path),
    ]
    run_cmd(cmd)


def watermark_coordinates(pos: str, layout: Dict[str, Any]) -> Tuple[str, str]:
    """Return FFmpeg drawtext (x, y) expressions for the selected corner."""
    mx = layout["wm_margin_x"]
    my_top = layout["wm_margin_y_top"]
    my_bot = layout["wm_margin_y_bottom"]
    if pos == "top-left":
        return str(mx), str(my_top)
    if pos == "top-right":
        return f"w-tw-{mx}", str(my_top)
    if pos == "bottom-left":
        return str(mx), f"h-th-{my_bot}"
    return f"w-tw-{mx}", f"h-th-{my_bot}"


def escape_ff_filter_value(val: str) -> str:
    """Escape colons and single quotes for FFmpeg filtergraph arguments."""
    return val.replace("\\", "/").replace(":", "\\:").replace("'", "\\'")


def build_layout_output(
    ffmpeg_bin: str,
    topic_name: str,
    layout_key: str,
    segments: List[Dict[str, Any]],
    audio_path: Path,
    audio_duration: float,
    srt_path: Optional[Path],
    output_dir: Path,
    watermark: Optional[str],
    watermark_pos: str,
    font_file: str,
    font_name: str,
    fps: int,
    zoom_ratio: float,
    video_fit: str,
    enable_subtitles: bool,
) -> Path:
    """Render all segments, concatenate, burn subtitles & watermark, and mux audio."""
    layout = LAYOUT_PRESETS[layout_key]
    output_dir.mkdir(parents=True, exist_ok=True)
    out_file = output_dir / f"{topic_name}_{layout['suffix']}.mp4"

    with tempfile.TemporaryDirectory(prefix=f"ai_news_{layout_key}_") as tmp:
        tmp_dir = Path(tmp)
        seg_files: List[Path] = []
        img_counter = 0

        print(f"\n[BUILD] 开始渲染 [{layout_key}] ({layout['width']}x{layout['height']}) ...")
        for idx, seg in enumerate(segments, start=1):
            seg_out = tmp_dir / f"seg_{idx:03d}.mp4"
            if seg["kind"] == "image":
                zoom_in = (img_counter % 2) == 0
                img_counter += 1
                render_image_segment(
                    ffmpeg_bin=ffmpeg_bin,
                    image_path=seg["path"],
                    out_path=seg_out,
                    duration=seg["duration"],
                    layout=layout,
                    fps=fps,
                    zoom_ratio=zoom_ratio,
                    zoom_in=zoom_in,
                )
            else:
                render_video_segment(
                    ffmpeg_bin=ffmpeg_bin,
                    video_path=seg["path"],
                    out_path=seg_out,
                    duration=seg["duration"],
                    layout=layout,
                    fps=fps,
                    video_fit=video_fit,
                )
            seg_files.append(seg_out)
            print(f"  - 片段 {idx}/{len(segments)}: {seg['path'].name} ({seg['duration']:.2f}s)")

        concat_list = tmp_dir / "concat_list.txt"
        concat_list.write_text(
            "\n".join(f"file '{p.name}'" for p in seg_files) + "\n",
            encoding="utf-8",
        )
        raw_concat = tmp_dir / "concat_raw.mp4"
        run_cmd(
            [
                ffmpeg_bin,
                "-y",
                "-v",
                "error",
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                "concat_list.txt",
                "-c",
                "copy",
                "concat_raw.mp4",
            ],
            cwd=tmp_dir,
        )

        vf_parts: List[str] = []
        if enable_subtitles and srt_path is not None:
            ass_local = tmp_dir / "subs.ass"
            if srt_path.suffix.lower() == ".ass":
                shutil.copy2(srt_path, ass_local)
            else:
                cue_count = srt_to_ass(srt_path, ass_local, layout=layout, font_name=font_name)
                print(f"  - 已转换字幕 ({cue_count} 条): {srt_path.name}")
            fonts_dir = escape_ff_filter_value(str(Path(font_file).parent))
            vf_parts.append(f"ass=subs.ass:fontsdir='{fonts_dir}'")

        if watermark:
            (tmp_dir / "watermark.txt").write_text(watermark, encoding="utf-8")
            wx, wy = watermark_coordinates(watermark_pos, layout)
            font_escaped = escape_ff_filter_value(font_file)
            vf_parts.append(
                f"drawtext=fontfile='{font_escaped}':textfile=watermark.txt:"
                f"fontsize={layout['wm_fontsize']}:fontcolor=white@0.92:"
                f"box=1:boxcolor=black@0.48:boxborderw=14:x={wx}:y={wy}"
            )

        final_cmd = [
            ffmpeg_bin,
            "-y",
            "-v",
            "error",
            "-i",
            raw_concat.name,
            "-i",
            str(audio_path),
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
        ]
        if vf_parts:
            final_cmd.extend(["-vf", ",".join(vf_parts)])

        final_cmd.extend(
            [
                "-c:v",
                "libx264",
                "-preset",
                "medium",
                "-crf",
                "20",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-ar",
                "48000",
                "-ac",
                "2",
                "-t",
                f"{audio_duration:.3f}",
                "-movflags",
                "+faststart",
                str(out_file),
            ]
        )
        run_cmd(final_cmd, cwd=tmp_dir)

    if not out_file.exists() or out_file.stat().st_size == 0:
        raise RuntimeError(f"成片输出异常（文件为空或不存在）: {out_file}")
    size_mb = out_file.stat().st_size / (1024 * 1024)
    print(f"[DONE] 已生成: {out_file} ({size_mb:.2f} MB)")
    return out_file


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="0-Token FFmpeg 自动成片脚本（支持抖音竖屏 1080x1920 + YouTube 横屏 1920x1080）"
    )
    parser.add_argument("topic_dir", type=Path, help="选题工作目录路径（如 03_selected_scripts/2026-11-28_topic）")
    parser.add_argument("--audio", type=Path, default=None, help="手动指定配音音频路径")
    parser.add_argument("--srt", type=Path, default=None, help="手动指定字幕文件路径 (.srt/.ass)")
    parser.add_argument("--media-dir", type=Path, default=None, help="手动指定图片/视频素材所在目录")
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=None,
        help="输出目录（默认输出到 05_ready_to_publish/<topic_dir_name>）",
    )
    parser.add_argument(
        "--format",
        choices=("both", "douyin", "youtube"),
        default="both",
        help="输出版式：both（默认）、douyin（1080x1920）、youtube（1920x1080）",
    )
    parser.add_argument(
        "--watermark",
        type=str,
        default=None,
        help="来源水印文字，例如 'Source: @OpenAI'",
    )
    parser.add_argument(
        "--watermark-pos",
        choices=("top-right", "top-left", "bottom-right", "bottom-left"),
        default=None,
        help="水印位置（默认 top-right；引用第三方动态片段时按 SOP 请设为 top-left）",
    )
    parser.add_argument("--fps", type=int, default=30, help="成片帧率（默认 30）")
    parser.add_argument(
        "--zoom-ratio",
        type=float,
        default=0.06,
        help="静态截图轻微动态缩放幅度（默认 0.06，即 6%% 缓慢推拉）",
    )
    parser.add_argument(
        "--video-fit",
        choices=("cover", "contain"),
        default="cover",
        help="视频片段适配模式：cover（居中裁切铺满，默认）或 contain（保留全画面+模糊背景）",
    )
    parser.add_argument("--font-file", type=str, default=None, help="手动指定字体文件路径")
    parser.add_argument("--font-name", type=str, default=None, help="手动指定 ASS 字体名")
    parser.add_argument("--no-subtitles", action="store_true", help="不烧录字幕")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    topic_dir = args.topic_dir.expanduser().resolve()
    if not topic_dir.is_dir():
        print(f"[ERROR] 选题目录不存在: {topic_dir}", file=sys.stderr)
        return 1

    ffmpeg_bin = find_binary("ffmpeg")
    ffprobe_bin = find_binary("ffprobe")
    font_file, font_name = detect_chinese_font(args.font_file, args.font_name)

    audio_path, srt_path, media_items, manifest = discover_inputs(
        topic_dir=topic_dir,
        audio_override=args.audio,
        srt_override=args.srt,
        media_dir_override=args.media_dir,
    )

    watermark = args.watermark if args.watermark is not None else manifest.get("watermark") or manifest.get("source")
    watermark_pos = args.watermark_pos or manifest.get("watermark_pos") or "top-right"

    pipeline_root = Path(__file__).resolve().parent.parent
    output_dir = (
        args.output_dir.expanduser().resolve()
        if args.output_dir
        else pipeline_root / "05_ready_to_publish" / topic_dir.name
    )

    audio_duration = probe_duration(ffprobe_bin, audio_path)
    segments = allocate_durations(ffprobe_bin, media_items, audio_duration)

    print(f"[INFO] 选题目录: {topic_dir}")
    print(f"[INFO] 配音音频: {audio_path.name} (时长 {audio_duration:.2f}s)")
    if srt_path and not args.no_subtitles:
        print(f"[INFO] 字幕文件: {srt_path.name}")
    elif args.no_subtitles:
        print("[INFO] 已禁用字幕烧录 (--no-subtitles)")
    else:
        print("[WARN] 未检测到 .srt/.ass 字幕文件，将生成无字幕成片。")
    print(f"[INFO] 中文字体: {font_name} ({font_file})")
    if watermark:
        print(f"[INFO] 来源水印: {watermark!r} @ {watermark_pos}")
    else:
        print("[INFO] 未设置来源水印（如需叠加，请传 --watermark \"Source: @来源\"）")

    print_sop_ratio_report(segments)

    targets = ["douyin", "youtube"] if args.format == "both" else [args.format]
    outputs: List[Path] = []
    for key in targets:
        out_path = build_layout_output(
            ffmpeg_bin=ffmpeg_bin,
            topic_name=topic_dir.name,
            layout_key=key,
            segments=segments,
            audio_path=audio_path,
            audio_duration=audio_duration,
            srt_path=srt_path,
            output_dir=output_dir,
            watermark=watermark,
            watermark_pos=watermark_pos,
            font_file=font_file,
            font_name=font_name,
            fps=args.fps,
            zoom_ratio=args.zoom_ratio,
            video_fit=args.video_fit,
            enable_subtitles=not args.no_subtitles,
        )
        outputs.append(out_path)

    print("\n=== 成片任务全部完成 ===")
    for p in outputs:
        print(f"  -> {p}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
