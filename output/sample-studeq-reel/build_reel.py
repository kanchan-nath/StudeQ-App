import math
import os
import struct
import subprocess
import wave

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
        "caption_line1": "How I study a 1 hr lecture",
        "caption_line2": "in 3 minutes",
        "pill_bg": "0x000000@0.78",
        "pill_fg": "white",
    },
    {
        "name": "paste",
        "file": os.path.join(OUT_DIR, "clip_paste.mp4"),
        "dur": 3.5,
        "crop": "1560:980:490:110",
        "caption_line1": "Just copy + paste",
        "caption_line2": "the link into StudeQ",
        "pill_bg": "0x7c3aed@0.92",
        "pill_fg": "white",
    },
    {
        "name": "notes",
        "file": os.path.join(OUT_DIR, "clip_notes.mp4"),
        "dur": 4.0,
        "crop": "1820:1140:1040:110",
        "caption_line1": "Detailed Cornell notes",
        "caption_line2": "in seconds",
        "pill_bg": "0xffffff@0.95",
        "pill_fg": "0x161024",
    },
    {
        "name": "quiz",
        "file": os.path.join(OUT_DIR, "clip_quiz.mp4"),
        "dur": 4.0,
        "crop": "1580:1180:500:180",
        "caption_line1": "Auto practice quizzes",
        "caption_line2": "+ grounded rationales",
        "pill_bg": "0x7c3aed@0.92",
        "pill_fg": "white",
        "cta": "app-studeq.onrender.com",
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
        # Subtle warm sub pulse on every beat
        b_pos = t % beat_len
        kick = math.exp(-b_pos * 18.0) * math.sin(2.0 * math.pi * (95.0 - 45.0 * min(1.0, b_pos * 10.0)) * b_pos)
        # Soft hi-hat tick on off-beats
        half_pos = (t + beat_len * 0.5) % beat_len
        hat = math.exp(-half_pos * 45.0) * (0.15 if int(t * 2) % 2 == 0 else 0.08) * math.sin(2.0 * math.pi * 5200.0 * half_pos)
        # Warm pad chord undertone
        pad = 0.06 * (
            math.sin(2.0 * math.pi * 130.81 * t)
            + 0.6 * math.sin(2.0 * math.pi * 196.00 * t)
            + 0.4 * math.sin(2.0 * math.pi * 246.94 * t)
        )
        val = 0.28 * kick + hat + pad

        # Crisp transition pop at each cut point
        for cp in cut_points:
            dt = t - cp
            if 0.0 <= dt < 0.09:
                pop = math.exp(-dt * 42.0) * math.sin(2.0 * math.pi * (720.0 - 3000.0 * dt) * dt)
                val += 0.38 * pop

        buf[i] = max(-0.85, min(0.85, val))

    with wave.open(out_wav, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = b"".join(struct.pack("<h", int(s * 32767)) for s in buf)
        wf.writeframes(frames)


def escape_drawtext(s: str) -> str:
    return s.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")


def render_segment(idx: int, spec: dict) -> str:
    src = spec["file"]
    src_dur = probe_duration(src)
    seg_dur = spec["dur"]
    start_t = max(0.0, src_dur - seg_dur - 0.3)
    seg_out = os.path.join(OUT_DIR, f"seg_{idx}_{spec['name']}.mp4")

    c1 = escape_drawtext(spec["caption_line1"])
    c2 = escape_drawtext(spec["caption_line2"])

    # Crop hero UI, scale cleanly to 1020px wide inside 1080x1920 Academic Violet Studio canvas
    vf_parts = [
        f"fps=30",
        f"crop={spec['crop']}",
        f"scale=1020:-2:flags=lanczos",
        f"pad=1080:1920:(ow-iw)/2:560:color=0x161024",
        f"drawtext=fontfile='{FONT_PATH}':text='{c1}':fontsize=54:fontcolor={spec['pill_fg']}:box=1:boxcolor={spec['pill_bg']}:boxborderw=18:x=(w-text_w)/2:y=245",
        f"drawtext=fontfile='{FONT_PATH}':text='{c2}':fontsize=54:fontcolor={spec['pill_fg']}:box=1:boxcolor={spec['pill_bg']}:boxborderw=18:x=(w-text_w)/2:y=335",
    ]
    if "cta" in spec:
        cta = escape_drawtext(spec["cta"])
        vf_parts.append(
            f"drawtext=fontfile='{FONT_PATH}':text='{cta}':fontsize=44:fontcolor=0x161024:box=1:boxcolor=0xfff4cb@0.98:boxborderw=20:x=(w-text_w)/2:y=1460"
        )

    vf = ",".join(vf_parts)
    cmd = [
        "ffmpeg",
        "-y",
        "-ss",
        f"{start_t:.2f}",
        "-t",
        f"{seg_dur:.2f}",
        "-i",
        src,
        "-vf",
        vf,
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
