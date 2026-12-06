#!/usr/bin/env python3
"""
0-Token 广播级新闻数据大字卡生成脚本（依赖 Pillow + macOS 系统自带中文字体）。
输出 1600x900 暗色科技风实证大字卡，满足 SOP "75% 实证截图/图表/大字卡" 配比要求。
"""

import argparse
from pathlib import Path
from typing import List, Tuple

from PIL import Image, ImageDraw, ImageFont

FONT_CANDIDATES = [
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
]


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    for path_str in FONT_CANDIDATES:
        p = Path(path_str)
        if not p.exists():
            continue
        indices = [1, 0] if bold else [0]
        for idx in indices:
            try:
                return ImageFont.truetype(str(p), size=size, index=idx)
            except OSError:
                continue
    return ImageFont.load_default()


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_width: int) -> List[str]:
    lines: List[str] = []
    for raw_para in text.splitlines():
        if not raw_para:
            lines.append("")
            continue
        cur = ""
        for ch in raw_para:
            cand = cur + ch
            bbox = draw.textbbox((0, 0), cand, font=font)
            if (bbox[2] - bbox[0]) <= max_width or not cur:
                cur = cand
            else:
                lines.append(cur)
                cur = ch
        if cur:
            lines.append(cur)
    return lines


def draw_gradient_bg(width: int, height: int, top_rgb: Tuple[int, int, int], bot_rgb: Tuple[int, int, int]) -> Image.Image:
    img = Image.new("RGB", (width, height), top_rgb)
    draw = ImageDraw.Draw(img)
    for y in range(height):
        t = y / float(max(1, height - 1))
        r = int(top_rgb[0] + (bot_rgb[0] - top_rgb[0]) * t)
        g = int(top_rgb[1] + (bot_rgb[1] - top_rgb[1]) * t)
        b = int(top_rgb[2] + (bot_rgb[2] - top_rgb[2]) * t)
        draw.line([(0, y), (width, y)], fill=(r, g, b))

    grid_color = (28, 42, 68)
    for x in range(0, width, 80):
        draw.line([(x, 0), (x, height)], fill=grid_color, width=1)
    for y in range(0, height, 80):
        draw.line([(0, y), (width, y)], fill=grid_color, width=1)
    return img


def draw_card(
    out_path: Path,
    badge: str,
    title: str,
    subtitle: str,
    rows: List[Tuple[str, str, Tuple[int, int, int]]],
    footer: str,
    accent_rgb: Tuple[int, int, int] = (56, 189, 248),
) -> None:
    w, h = 1600, 900
    img = draw_gradient_bg(w, h, (11, 17, 32), (17, 24, 45))
    draw = ImageDraw.Draw(img)

    draw.rectangle([(0, 0), (w, 10)], fill=accent_rgb)

    font_badge = load_font(26, bold=True)
    font_title = load_font(54, bold=True)
    font_sub = load_font(26, bold=False)
    font_tag = load_font(30, bold=True)
    font_body = load_font(31, bold=False)
    font_footer = load_font(22, bold=False)

    b_box = draw.textbbox((0, 0), badge, font=font_badge)
    bw = (b_box[2] - b_box[0]) + 44
    bh = (b_box[3] - b_box[1]) + 22
    draw.rounded_rectangle([(84, 56), (84 + bw, 56 + bh)], radius=12, fill=accent_rgb)
    draw.text((106, 65), badge, font=font_badge, fill=(10, 15, 28))

    draw.text((84, 126), title, font=font_title, fill=(248, 250, 252))
    draw.text((86, 200), subtitle, font=font_sub, fill=(148, 163, 184))

    top_y = 268
    avail_h = 540
    gap = 18
    n_rows = max(1, len(rows))
    row_h = int((avail_h - gap * (n_rows - 1)) / n_rows)

    for idx, (tag, body, tag_rgb) in enumerate(rows):
        y0 = top_y + idx * (row_h + gap)
        y1 = y0 + row_h
        draw.rounded_rectangle(
            [(84, y0), (w - 84, y1)],
            radius=18,
            fill=(22, 33, 58),
            outline=(51, 65, 95),
            width=2,
        )
        draw.rounded_rectangle([(84, y0), (98, y1)], radius=6, fill=tag_rgb)
        draw.text((124, y0 + int((row_h - 34) / 2) - 2), tag, font=font_tag, fill=tag_rgb)

        body_x = 330
        max_body_w = (w - 110) - body_x
        wrapped = wrap_text(draw, body, font_body, max_body_w)
        line_h = 40
        total_text_h = len(wrapped) * line_h
        start_ty = y0 + max(10, int((row_h - total_text_h) / 2))
        for li, line in enumerate(wrapped):
            draw.text((body_x, start_ty + li * line_h), line, font=font_body, fill=(241, 245, 249))

    draw.line([(84, 834), (w - 84, 834)], fill=(42, 56, 85), width=2)
    draw.text((84, 848), footer, font=font_footer, fill=(148, 163, 184))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(str(out_path), format="PNG")
    print(f"[CARD] Generated: {out_path}")


def build_default_today_cards(pipeline_root: Path) -> None:
    t1_dir = pipeline_root / "03_selected_scripts" / "2026-11-28_openai_sues_apple"
    t2_dir = pipeline_root / "03_selected_scripts" / "2026-11-28_freevideo_8gb_minimax_h3"

    draw_card(
        out_path=t1_dir / "02_card_timeline.png",
        badge="AI 科技快讯 · 事件时间线",
        title="从蜜月到撕破脸：OpenAI 正式反诉苹果",
        subtitle="信息核自 The Decoder 援引 Financial Times（2026-11-28）",
        rows=[
            ("2 年前", "双方高调官宣合作，将 ChatGPT 深度集成进 iPhone 生态", (56, 189, 248)),
            ("硬件布局", "OpenAI 以 64 亿美元收购前苹果首席设计师 Jony Ive 工作室 io，筹备自有设备", (167, 139, 250)),
            ("今年夏天", "苹果率先发起诉讼，指控多名前员工向 OpenAI 泄露机密信息", (251, 191, 36)),
            ("本周五", "OpenAI 在加州法院发起反诉，直指苹果窃密与胁迫共同供应商", (248, 113, 113)),
        ],
        footer="数据来源：The Decoder / Financial Times | 事实核查版 · 无未披露猜测数据",
        accent_rgb=(56, 189, 248),
    )

    draw_card(
        out_path=t1_dir / "04_card_claims.png",
        badge="加州法院诉状 · 核心焦点",
        title="OpenAI 反诉苹果的 3 大核心指控",
        subtitle="昔日 AI 盟友全面转向硬件入口与供应链争夺",
        rows=[
            ("供应链施压", "指控苹果“胁迫和威胁”同时服务两家公司的共同供应商，滥用市场地位压制竞争", (248, 113, 113)),
            ("人员与泄密", "诉状称一名前 OpenAI 员工回流苹果后，泄露了 OpenAI 产品计划与供应链细节", (251, 191, 36)),
            ("个人设备争议", "指控苹果鼓励员工用个人设备存公司数据，待员工欲离职时反过来以此施压", (56, 189, 248)),
        ],
        footer="数据来源：The Decoder / Financial Times | AI 实时新闻自动化产线核验",
        accent_rgb=(248, 113, 113),
    )

    draw_card(
        out_path=t2_dir / "03_card_specs.png",
        badge="GitHub Trending · 开源实测",
        title="FreeVideo：8GB 显存本地跑 MiniMax H3",
        subtitle="项目地址：github.com/FlashML-org/FreeVideo（基于 Video DeltaNet 驱动）",
        rows=[
            ("核心技术", "由 Video DeltaNet (VDN) 驱动，按本地硬件自动适配视频生成加速路径", (52, 211, 153)),
            ("显存与内存", "最低推荐仅需 8 GB 显存 (VRAM) + 16 GB 内存 (RAM)，个人电脑即可运行", (56, 189, 248)),
            ("三端直装", "官方 Release 直接提供 Windows (.exe)、macOS (.dmg)、Linux (.AppImage)", (167, 139, 250)),
        ],
        footer="数据来源：GitHub FlashML-org/FreeVideo 官方 README | 0 编造参数",
        accent_rgb=(52, 211, 153),
    )

    draw_card(
        out_path=t2_dir / "06_card_limits.png",
        badge="硬件避坑清单 · 官方说明",
        title="哪些电脑能跑 FreeVideo？一张表看清",
        subtitle="核自 FlashML-org/FreeVideo README 硬件支持与限制说明",
        rows=[
            ("正式支持", "NVIDIA RTX 30 系及更新显卡（计算能力 8.0+，含同代专业工作站显卡）", (52, 211, 153)),
            ("预览支持", "Apple Silicon 芯片 Mac 电脑（官方已提供 macOS arm64 预览版本）", (56, 189, 248)),
            ("暂不支持", "GTX 10 / GTX 16 / RTX 20 系老卡，以及 AMD、Intel 显卡均无法运行", (248, 113, 113)),
        ],
        footer="数据来源：GitHub FlashML-org/FreeVideo 官方 README | 部署前请核对显卡型号",
        accent_rgb=(251, 191, 36),
    )


def main() -> int:
    pipeline_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="生成 1600x900 新闻实证数据大字卡")
    parser.add_argument("--root", type=Path, default=pipeline_root, help="ai-news-pipeline 根目录")
    args = parser.parse_args()
    build_default_today_cards(args.root.resolve())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
