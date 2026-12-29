import os
import math
import wave
import struct
import subprocess
from PIL import Image, ImageDraw, ImageFont

WORK_DIR = "/Users/pratyushgupta/Desktop/gptIntegration/universal-agent/video-build"
EXPORT_DIR = "/Users/pratyushgupta/Desktop/gptIntegration/universal-agent/exports"
LOGO_PATH = "/Users/pratyushgupta/Desktop/gptIntegration/universal-agent/extension/assets/prompted-logo.png"
PRODUCT_VIDEO = "/Users/pratyushgupta/.gemini/antigravity/brain/7664605c-7661-43d8-b5d0-5918b0500143/.user_uploaded/media_1798295688615_49ba21a7.mov"

os.makedirs(WORK_DIR, exist_ok=True)
os.makedirs(EXPORT_DIR, exist_ok=True)

def load_font(size):
    for path in [
        "/System/Library/Fonts/SFNS.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
        "/Library/Fonts/Arial.ttf",
    ]:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()

def draw_centered_text(draw, text, y, font, fill, width):
    lines = text.split("\n")
    curr_y = y
    for line in lines:
        bbox = draw.textbbox((0, 0), line, font=font)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        draw.text(((width - tw) // 2, curr_y), line, font=font, fill=fill)
        curr_y += th + 18

def create_editorial_card(filename, width, height, headline, subtext="", bg="#FFFFFF", fg="#111111", sub_fg="#777777", show_logo=False):
    img = Image.new("RGB", (width, height), bg)
    draw = ImageDraw.Draw(img)

    if show_logo and os.path.exists(LOGO_PATH):
        logo = Image.open(LOGO_PATH).convert("RGBA")
        target_w = int(width * (0.28 if width > height else 0.52))
        ratio = target_w / logo.width
        target_h = int(logo.height * ratio)
        logo = logo.resize((target_w, target_h), Image.Resampling.LANCZOS)
        px = (width - target_w) // 2
        py = int(height * 0.27)
        img.paste(logo, (px, py), logo)
        title_y = py + target_h + 48
    else:
        title_y = int(height * 0.38)

    f_head = load_font(72 if width > height else 54)
    f_sub = load_font(30 if width > height else 26)

    draw_centered_text(draw, headline, title_y, f_head, fg, width)
    if subtext:
        offset = 115 if "\n" not in headline else 195
        draw_centered_text(draw, subtext, title_y + offset, f_sub, sub_fg, width)

    out_path = os.path.join(WORK_DIR, filename)
    img.save(out_path)
    return out_path

def create_split_card(filename, width, height):
    img = Image.new("RGB", (width, height), "#F7F7F5")
    draw = ImageDraw.Draw(img)

    f_label = load_font(22 if width > height else 20)
    f_body = load_font(34 if width > height else 26)
    f_note = load_font(24 if width > height else 20)

    if width > height:
        # 16:9 side-by-side split
        margin = 100
        gap = 48
        card_w = (width - margin * 2 - gap) // 2
        card_h = 540
        top = (height - card_h) // 2

        # Left: Before
        draw.rounded_rectangle([margin, top, margin + card_w, top + card_h], radius=16, fill="#FFFFFF", outline="#E5E5E5", width=2)
        draw.text((margin + 40, top + 40), "BEFORE", font=f_label, fill="#777777")
        draw.text((margin + 40, top + 120), '"teach me binary search"', font=f_body, fill="#111111")
        draw.text((margin + 40, top + 240), "Vague prompt -> Incomplete answer\n-> Follow-up -> Extra retries", font=f_note, fill="#777777")

        # Right: After
        rx = margin + card_w + gap
        draw.rounded_rectangle([rx, top, rx + card_w, top + card_h], radius=16, fill="#FFFFFF", outline="#111111", width=2)
        draw.text((rx + 40, top + 40), "WITH PROMPTED", font=f_label, fill="#0D9488")
        draw.text((rx + 40, top + 120), '"Teach me binary search step\nby step: intuition, example,\nC++ code, and complexity."', font=f_body, fill="#111111")
        draw.text((rx + 40, top + 300), "Clearer prompt -> Targeted response", font=f_note, fill="#111111")
    else:
        # 9:16 stacked split
        margin = 72
        card_w = width - margin * 2
        card_h = 460
        top1 = 360
        top2 = top1 + card_h + 48

        draw.rounded_rectangle([margin, top1, margin + card_w, top1 + card_h], radius=16, fill="#FFFFFF", outline="#E5E5E5", width=2)
        draw.text((margin + 36, top1 + 36), "BEFORE", font=f_label, fill="#777777")
        draw.text((margin + 36, top1 + 110), '"teach me binary search"', font=f_body, fill="#111111")
        draw.text((margin + 36, top1 + 210), "Vague prompt -> Extra retries", font=f_note, fill="#777777")

        draw.rounded_rectangle([margin, top2, margin + card_w, top2 + card_h], radius=16, fill="#FFFFFF", outline="#111111", width=2)
        draw.text((margin + 36, top2 + 36), "WITH PROMPTED", font=f_label, fill="#0D9488")
        draw.text((margin + 36, top2 + 110), '"Teach me binary search step\nby step: intuition, example,\nC++ code, and complexity."', font=f_body, fill="#111111")
        draw.text((margin + 36, top2 + 270), "Clearer prompt -> Targeted response", font=f_note, fill="#111111")

    out_path = os.path.join(WORK_DIR, filename)
    img.save(out_path)
    return out_path

def generate_editorial_audio(wav_path, duration_sec=39, cue_times=None):
    if cue_times is None:
        cue_times = [0.05, 4.0, 20.0, 27.0, 33.0]
    sample_rate = 44100
    num_samples = int(sample_rate * duration_sec)
    # Minimalist warm piano-like sine/triangle pulse
    notes = [261.63, 329.63, 392.00, 329.63]
    with wave.open(wav_path, "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(num_samples):
            t = i / sample_rate
            note_t = t % 1.0
            freq = notes[int(t) % len(notes)]
            tone = math.exp(-note_t * 3.5) * math.sin(2 * math.pi * freq * t) * 0.14

            # Crisp mechanical click on cuts
            sfx = 0.0
            for ct in cue_times:
                dt = t - ct
                if 0.0 <= dt < 0.05:
                    sfx += 0.35 * math.exp(-dt * 80.0) * math.sin(2 * math.pi * 1100.0 * dt)

            env = 1.0
            if t < 0.3:
                env = t / 0.3
            elif t > duration_sec - 1.5:
                env = max(0.0, (duration_sec - t) / 1.5)

            sample = int(max(-1.0, min(1.0, (tone + sfx) * env)) * 32767)
            frames.extend(struct.pack("<h", sample))
        wf.writeframes(frames)

def run(cmd):
    subprocess.run(cmd, check=True)

def build_variant(name, width, height):
    s1 = create_editorial_card(f"{name}_ed_s1.png", width, height, "Still rewriting your\nAI prompts?", "", bg="#FFFFFF", fg="#111111")
    s3 = create_split_card(f"{name}_ed_s3.png", width, height)
    s4 = create_editorial_card(f"{name}_ed_s4.png", width, height, "BETTER PROMPTS.\nFEWER RETRIES.", "", bg="#111111", fg="#FFFFFF")
    s5 = create_editorial_card(f"{name}_ed_s5.png", width, height, "LEARN WHILE YOU PROMPT.", "Pre-Release", bg="#FFFFFF", fg="#111111", sub_fg="#777777", show_logo=True)

    # Durations: s1=4s, demo=16s, s3=7s, s4=6s, s5=6s -> 39s total
    card_specs = [(s1, 4.0), (s3, 7.0), (s4, 6.0), (s5, 6.0)]
    clips = []
    for idx, (card, dur) in enumerate(card_specs):
        clip_path = os.path.join(WORK_DIR, f"{name}_ed_c{idx}.mp4")
        run([
            "ffmpeg", "-y", "-loop", "1", "-i", card, "-t", str(dur),
            "-vf", f"scale={width}:{height},fps=30,format=yuv420p",
            "-c:v", "libx264", "-preset", "fast", "-crf", "18", clip_path
        ])
        clips.append(clip_path)

    # Real browser recording cropped cleanly to remove browser toolbar
    demo_clip = os.path.join(WORK_DIR, f"{name}_ed_demo.mp4")
    run([
        "ffmpeg", "-y", "-ss", "8", "-t", "16", "-i", PRODUCT_VIDEO,
        "-vf", (
            f"crop=iw:ih-110:0:110,"
            f"scale={width}:{height}:force_original_aspect_ratio=decrease,"
            f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=#F7F7F5,"
            f"fps=30,format=yuv420p"
        ),
        "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "18", demo_clip
    ])

    ordered = [clips[0], demo_clip, clips[1], clips[2], clips[3]]
    concat_file = os.path.join(WORK_DIR, f"{name}_ed_concat.txt")
    with open(concat_file, "w") as f:
        for c in ordered:
            f.write(f"file '{c}'\n")

    audio_wav = os.path.join(WORK_DIR, "editorial_audio.wav")
    if not os.path.exists(audio_wav):
        generate_editorial_audio(audio_wav, 39, [0.05, 4.0, 20.0, 27.0, 33.0])

    out_mp4 = os.path.join(EXPORT_DIR, f"PromptEd-Launch-{name}.mp4")
    run([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", concat_file,
        "-i", audio_wav, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
        "-shortest", out_mp4
    ])
    print("Exported:", out_mp4)

if __name__ == "__main__":
    build_variant("16x9", 1920, 1080)
    build_variant("9x16", 1080, 1920)
