import os
import numpy as np
from PIL import Image

SOURCES = {
    "point": r"C:\Users\Admin\.gemini\antigravity\brain\90dc33ba-49c0-4d00-8c30-a1f335339085\chibi_point_v3_1796013787941.jpg",
    "duck":  r"C:\Users\Admin\.gemini\antigravity\brain\90dc33ba-49c0-4d00-8c30-a1f335339085\chibi_duck_fire_v2_1796013872838.jpg",
    "shout": r"C:\Users\Admin\.gemini\antigravity\brain\90dc33ba-49c0-4d00-8c30-a1f335339085\chibi_shout_cling_v3_1796013890609.jpg",
    "dizzy": r"C:\Users\Admin\.gemini\antigravity\brain\90dc33ba-49c0-4d00-8c30-a1f335339085\chibi_sleepy_recovery_v3_1796013891464.jpg",
    "cheer": r"C:\Users\Admin\.gemini\antigravity\brain\90dc33ba-49c0-4d00-8c30-a1f335339085\chibi_cheer_1796013856179.jpg",
}

OUT_DIR = r"C:\Users\Admin\.gemini\antigravity\scratch\chibi-tactician-fps\public\assets\chibi"
os.makedirs(OUT_DIR, exist_ok=True)


def chroma_key_to_rgba(img_path: str) -> Image.Image:
    im = Image.open(img_path).convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]

    # Green excess metric: strong for #00FF00 background, zero/negative for pink, brown, white, skin, blue!
    max_rb = np.maximum(r, b)
    green_excess = g - max_rb

    # Smooth alpha ramp: >= 65 => fully transparent, <= 14 => fully opaque
    alpha = np.clip((65.0 - green_excess) / (65.0 - 14.0), 0.0, 1.0)

    # Also protect dark outlines near edges where green JPEG bleed happened
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    dark_outline = (lum < 85.0) & (green_excess < 85.0)
    alpha = np.where(dark_outline, np.maximum(alpha, np.clip((85.0 - green_excess) / 40.0, 0.0, 1.0)), alpha)

    # Despill: remove green bounce from semi-transparent / edge pixels
    spill_mask = green_excess > 4.0
    g_despilled = np.where(spill_mask, np.minimum(g, max_rb + 3.0), g)

    # Neutralize leftover bright green tint on low-alpha edges toward warm dark outline / white
    r_out = np.clip(r, 0, 255)
    g_out = np.clip(g_despilled, 0, 255)
    b_out = np.clip(b, 0, 255)
    a_out = np.clip(alpha * 255.0, 0, 255)

    rgba = np.stack([r_out, g_out, b_out, a_out], axis=-1).astype(np.uint8)
    out = Image.fromarray(rgba, mode="RGBA")

    # Resize nicely to 512x512 for fast GPU upload & ultra-crisp edges
    out = out.resize((512, 512), Image.Resampling.LANCZOS)
    return out


if __name__ == "__main__":
    for name, src in SOURCES.items():
        out_img = chroma_key_to_rgba(src)
        dest = os.path.join(OUT_DIR, f"{name}.png")
        out_img.save(dest, "PNG")
        print(f"Saved {dest} ({out_img.size})")
