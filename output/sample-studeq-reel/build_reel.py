import math
import os
import struct
import subprocess
import wave
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = "/Users/kanchannath/Coding/StudeQ-App/output/sample-studeq-reel"
FINAL_MP4 = os.path.join(OUT_DIR, "studeq_lecture_reel_9x16.mp4")
AUDIO_WAV = os.path.join(OUT_DIR, "beat_sfx.wav")

FONT_PATH = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
if not os.path.exists(FONT_PATH):
    FONT_PATH = "/System/Library/Fonts/Helvetica.ttc"

CLIPS = [
    {
        "name": "yt",
        "file": os.path.join(OUT_DIR, "clip_yt.mp4"),
        "dur": 3.5,
        "crop": "1980:1120:30:140",
        "lines": ["How I study a 1 hr lecture", "in 3 minutes"],
        "pill_bg": (15, 15, 22, 235),
        "pill_fg": (255, 255, 255, 255),
    },
    {
        "name": "paste",
        "file": os.path.join(OUT_DIR, "clip_paste.mp4"),
        "dur": 3.5,
        "crop": "1560:980:490:110",
        "lines": ["Just copy + paste", "the link into StudeQ"],
        "pill_bg": (124, 58, 237, 245),
        "pill_fg": (255, 255, 255, 255),
    },
    {
        "name": "notes",
        "file": os.path.join(OUT_DIR, "clip_notes.mp4"),
        "dur": 4.0,
        "crop": "1820:1140:1040:110",
        "lines": ["Detailed Cornell notes", "in seconds"],
        "pill_bg": (255, 255, 255, 248),
        "pill_fg": (22, 16, 36, 255),
    },
    {
        "name": "quiz",
        "file": os.path.join(OUT_DIR, "clip_quiz.mp4"),
        "dur": 4.0,
        "crop": "1580:1180:500:180",
        "lines": ["Auto practice quizzes", "+ grounded rationales"],
        "pill_bg": (124, 58, 237, 245),
        "pill_fg": (255, 255, 255, 255),
        "cta": "the site is app-studeq.onrender.com",
    },
]


def probe_duration(path: str) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "csv=p=0",
            path,
        ],
        text=True,
    ).strip()
    return float(out)


def generate_beat_sfx(total_sec: float, cut_points: list[float], out_wav: str) -> None:
    sr = 44100
    n_samples = int(total_sec * sr)
    bpm = 112.0
    beat_len = 60.0 / bpm
    buf = [0.0] * n_samples

    for i in range(n_samples):
        t = i / sr
        b_pos = t % beat_len
        kick = math.exp(-b_pos * 18.0) * math.sin(
            2.0 * math.pi * (95.0 - 45.0 * min(1.0, b_pos * 10.0)) * b_pos
        )
        half_pos = (t + beat_len * 0.5) % beat_len
        hat = (
            math.exp(-half_pos * 45.0)
            * (0.15 if int(t * 2) % 2 == 0 else 0.08)
            * math.sin(2.0 * math.pi * 5200.0 * half_pos)
        )
        pad = 0.06 * (
            math.sin(2.0 * math.pi * 130.81 * t)
            + 0.6 * math.sin(2.0 * math.pi * 196.00 * t)
            + 0.4 * math.sin(2.0 * math.pi * 246.94 * t)
        )
        val = 0.28 * kick + hat + pad

        for cp in cut_points:
            dt = t - cp
            if 0.0 <= dt < 0.09:
                pop = math.exp(-dt * 42.0) * math.sin(
                    2.0 * math.pi * (720.0 - 3000.0 * dt) * dt
                )
                val += 0.38 * pop

        buf[i] = max(-0.85, min(0.85, val))

    with wave.open(out_wav, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = b"".join(struct.pack("<h", int(s * 32767)) for s in buf)
        wf.writeframes(frames)


def draw_pill(
    draw: ImageDraw.ImageDraw,
    text: str,
    font: ImageFont.FreeTypeFont,
    center_x: int,
    top_y: int,
    bg_rgba: tuple[int, int, int, int],
    fg_rgba: tuple[int, int, int, int],
    pad_x: int = 34,
    pad_y: int = 18,
    radius: int = 24,
) -> int:
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    x0 = center_x - tw // 2 - pad_x
    x1 = center_x + tw // 2 + pad_x
    y0 = top_y
    y1 = top_y + th + pad_y * 2
    draw.rounded_rectangle([x0, y0, x1, y1], radius=radius, fill=bg_rgba)
    draw.text((center_x - tw // 2, y0 + pad_y - bbox[1]), text, font=font, fill=fg_rgba)
    return y1


def make_overlay_png(idx: int, spec: dict) -> str:
    img = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font_main = ImageFont.truetype(FONT_PATH, 52)
    font_cta = ImageFont.truetype(FONT_PATH, 42)
    font_tag = ImageFont.truetype(FONT_PATH, 28)

    # Subtle top studio tag inside safe zone
    draw_pill(
        draw,
        "STUDEQ WORKFLOW",
        font_tag,
        540,
        165,
        (239, 233, 253, 235),
        (124, 58, 237, 255),
        pad_x=22,
        pad_y=10,
        radius=16,
    )

    y = 250
    for line in spec["lines"]:
        y = draw_pill(
            draw,
            line,
            font_main,
            540,
            y,
            spec["pill_bg"],
            spec["pill_fg"],
        ) + 14

    if "cta" in spec:
        draw_pill(
            draw,
            spec["cta"],
            font_cta,
            540,
            1410,
            (255, 244, 203, 248),
            (22, 16, 36, 255),
            pad_x=32,
            pad_y=20,
            radius=24,
        )

    out_png = os.path.join(OUT_DIR, f"overlay_{idx}_{spec['name']}.png")
    img.save(out_png)
    return out_png


def render_segment(idx: int, spec: dict) -> str:
    src = spec["file"]
    src_dur = probe_duration(src)
    seg_dur = spec["dur"]
    start_t = max(0.0, src_dur - seg_dur - 0.3)
    overlay_png = make_overlay_png(idx, spec)
    seg_out = os.path.join(OUT_DIR, f"seg_{idx}_{spec['name']}.mp4")

    fc = (
        f"[0:v]fps=30,crop={spec['crop']},scale=1020:-2:flags=lanczos,"
        f"pad=1080:1920:(ow-iw)/2:560:color=0x161024[bg];"
        f"[bg][1:v]overlay=0:0[out]"
    )
    cmd = [
        "ffmpeg",
        "-y",
        "-ss",
        f"{start_t:.2f}",
        "-t",
        f"{seg_dur:.2f}",
        "-i",
        src,
        "-i",
        overlay_png,
        "-filter_complex",
        fc,
        "-map",
        "[out]",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-r",
        "30",
        "-an",
        seg_out,
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return seg_out


def main() -> None:
    segments = [render_segment(i, spec) for i, spec in enumerate(CLIPS)]
    concat_txt = os.path.join(OUT_DIR, "concat.txt")
    with open(concat_txt, "w") as f:
        for s in segments:
            f.write(f"file '{s}'\n")

    total_sec = sum(c["dur"] for c in CLIPS)
    cuts = []
    acc = 0.0
    for c in CLIPS[:-1]:
        acc += c["dur"]
        cuts.append(acc)
    generate_beat_sfx(total_sec, cuts, AUDIO_WAV)

    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        concat_txt,
        "-i",
        AUDIO_WAV,
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-shortest",
        FINAL_MP4,
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"Rendered: {FINAL_MP4} ({total_sec:.1f}s)")


if __name__ == "__main__":
    main()
