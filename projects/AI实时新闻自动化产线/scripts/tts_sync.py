#!/usr/bin/env python3
"""
0-Token 本地中文口播合成 + 毫秒级精准对齐 SRT 字幕脚本。
依赖：Python 3.9+ 标准库 + macOS `say` + 本机 `ffmpeg` / `ffprobe`。

用法：
  python3 scripts/tts_sync.py narration.txt --out-audio voice.mp3 --out-srt captions.srt
"""

import argparse
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import List


def find_binary(name: str) -> str:
    found = shutil.which(name)
    if found:
        return found
    for cand in (Path.home() / ".local" / "bin" / name, Path("/opt/homebrew/bin") / name, Path("/usr/local/bin") / name):
        if cand.exists():
            return str(cand)
    raise FileNotFoundError(f"找不到可执行文件: {name}")


def run_cmd(cmd: List[str]) -> subprocess.CompletedProcess:
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"命令失败 (exit={proc.returncode}): {' '.join(cmd)}\n{proc.stderr.strip()}")
    return proc


def resolve_chinese_voice(preferred: str) -> str:
    """Resolve an available macOS zh_CN/zh_TW voice name for `say`."""
    proc = run_cmd(["say", "-v", "?"])
    available: List[str] = []
    for line in proc.stdout.splitlines():
        if "zh_" in line:
            parts = line.split("zh_", 1)
            name = parts[0].strip()
            if name:
                available.append(name)

    candidates = [preferred]
    for name in available:
        if preferred.lower() in name.lower():
            candidates.append(name)
    for fallback in ("Tingting", "Meijia", "Eddy (中文（中国大陆）)", "Sinji"):
        candidates.append(fallback)
    candidates.extend(available)

    with tempfile.TemporaryDirectory(prefix="tts_probe_") as td:
        probe_aiff = Path(td) / "probe.aiff"
        seen = set()
        for cand in candidates:
            if not cand or cand in seen:
                continue
            seen.add(cand)
            res = subprocess.run(
                ["say", "-v", cand, "-o", str(probe_aiff), "测试"],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
            )
            if res.returncode == 0 and probe_aiff.exists() and probe_aiff.stat().st_size > 0:
                return cand
    raise RuntimeError("未找到可用的 macOS 中文语音，请运行 `say -v '?'` 检查系统语音包。")


def probe_duration(ffprobe_bin: str, path: Path) -> float:
    proc = run_cmd(
        [
            ffprobe_bin,
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ]
    )
    return float(proc.stdout.strip())


def format_srt_ts(seconds: float) -> str:
    ms_total = max(0, int(round(seconds * 1000.0)))
    hours, rem = divmod(ms_total, 3600000)
    mins, rem = divmod(rem, 60000)
    secs, ms = divmod(rem, 1000)
    return f"{hours:02d}:{mins:02d}:{secs:02d},{ms:03d}"


def synthesize_narration(
    narration_path: Path,
    out_audio: Path,
    out_srt: Path,
    voice_pref: str,
    rate: int,
    pause_sec: float,
) -> float:
    ffmpeg_bin = find_binary("ffmpeg")
    ffprobe_bin = find_binary("ffprobe")
    voice = resolve_chinese_voice(voice_pref)
    print(f"[TTS] 使用语音: {voice} | 语速: {rate} | 句间停顿: {pause_sec}s")

    raw_lines = narration_path.read_text(encoding="utf-8-sig").splitlines()
    lines = [ln.strip() for ln in raw_lines if ln.strip() and not ln.strip().startswith("#")]
    if not lines:
        raise ValueError(f"口播文本为空: {narration_path}")

    with tempfile.TemporaryDirectory(prefix="ai_news_tts_") as td:
        tmp = Path(td)
        pause_wav = tmp / "pause.wav"
        if pause_sec > 0:
            run_cmd(
                [
                    ffmpeg_bin,
                    "-y",
                    "-v",
                    "error",
                    "-f",
                    "lavfi",
                    "-i",
                    "anullsrc=r=48000:cl=stereo",
                    "-t",
                    f"{pause_sec:.3f}",
                    "-c:a",
                    "pcm_s16le",
                    str(pause_wav),
                ]
            )

        concat_entries: List[str] = []
        srt_blocks: List[str] = []
        cursor = 0.0

        for idx, line in enumerate(lines, start=1):
            aiff_path = tmp / f"line_{idx:03d}.aiff"
            wav_path = tmp / f"line_{idx:03d}.wav"
            run_cmd(["say", "-v", voice, "-r", str(rate), "-o", str(aiff_path), line])
            run_cmd(
                [
                    ffmpeg_bin,
                    "-y",
                    "-v",
                    "error",
                    "-i",
                    str(aiff_path),
                    "-af",
                    "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_duration=0.05:start_threshold=-45dB,areverse",
                    "-ar",
                    "48000",
                    "-ac",
                    "2",
                    "-c:a",
                    "pcm_s16le",
                    str(wav_path),
                ]
            )
            dur = probe_duration(ffprobe_bin, wav_path)
            start_ts = cursor
            end_ts = cursor + dur
            srt_blocks.append(f"{idx}\n{format_srt_ts(start_ts)} --> {format_srt_ts(end_ts)}\n{line}\n")
            concat_entries.append(f"file '{wav_path.name}'")
            cursor = end_ts

            if pause_sec > 0 and idx < len(lines):
                concat_entries.append(f"file '{pause_wav.name}'")
                cursor += pause_sec

        concat_file = tmp / "concat.txt"
        concat_file.write_text("\n".join(concat_entries) + "\n", encoding="utf-8")

        out_audio.parent.mkdir(parents=True, exist_ok=True)
        out_srt.parent.mkdir(parents=True, exist_ok=True)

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
                str(concat_file),
                "-c:a",
                "libmp3lame",
                "-b:a",
                "192k",
                "-ar",
                "48000",
                "-ac",
                "2",
                str(out_audio),
            ]
        )
        out_srt.write_text("\n".join(srt_blocks), encoding="utf-8")

    final_dur = probe_duration(ffprobe_bin, out_audio)
    print(f"[TTS] 已生成配音: {out_audio} ({final_dur:.2f}s, {len(lines)} 句)")
    print(f"[TTS] 已生成字幕: {out_srt}")
    return final_dur


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="0-Token 中文口播合成与精准 SRT 字幕对齐工具")
    parser.add_argument("narration", type=Path, help="逐行口播文本路径 (.txt)")
    parser.add_argument("--out-audio", type=Path, required=True, help="输出 MP3 路径")
    parser.add_argument("--out-srt", type=Path, required=True, help="输出 SRT 字幕路径")
    parser.add_argument("--voice", type=str, default="Tingting", help="macOS say 语音名（默认 Tingting）")
    parser.add_argument("--rate", type=int, default=215, help="语速（词/分钟，默认 215）")
    parser.add_argument("--pause", type=float, default=0.16, help="句间停顿秒数（默认 0.16）")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    synthesize_narration(
        narration_path=args.narration.expanduser().resolve(),
        out_audio=args.out_audio.expanduser().resolve(),
        out_srt=args.out_srt.expanduser().resolve(),
        voice_pref=args.voice,
        rate=args.rate,
        pause_sec=args.pause,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
