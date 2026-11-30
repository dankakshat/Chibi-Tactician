import asyncio
import os
import subprocess
import edge_tts

RAW_DIR = r"C:\Users\Admin\.gemini\antigravity\scratch\chibi-tactician-fps\assets_raw\voice"
OUT_DIR = r"C:\Users\Admin\.gemini\antigravity\scratch\chibi-tactician-fps\public\assets\audio\voice"
os.makedirs(RAW_DIR, exist_ok=True)
os.makedirs(OUT_DIR, exist_ok=True)

# (filename, text, edge_voice, edge_pitch, edge_rate, ffmpeg_pitch_mult, tempo_mult)
LINES = [
    ("yaa_1", "やああっ！", "ja-JP-NanamiNeural", "+50Hz", "+18%", 1.18, 1.0),
    ("yaa_2", "やあああああっ！", "ja-JP-NanamiNeural", "+55Hz", "+5%", 1.20, 0.96),
    ("ya_short_1", "やっ！", "ja-JP-NanamiNeural", "+52Hz", "+22%", 1.20, 1.05),
    ("ya_short_2", "えいっ！", "ja-JP-NanamiNeural", "+50Hz", "+20%", 1.18, 1.04),
    ("hyaa_1", "ひゃあああっ！", "ja-JP-NanamiNeural", "+58Hz", "+14%", 1.22, 1.0),
    ("pew_1", "ばんばんっ！", "ja-JP-NanamiNeural", "+48Hz", "+18%", 1.18, 1.0),
    ("yaya_1", "や、やや〜", "ja-JP-NanamiNeural", "+46Hz", "-12%", 1.18, 0.96),
    ("yaya_2", "ややっ〜", "ja-JP-NanamiNeural", "+50Hz", "-6%", 1.20, 1.0),
    ("fumuu", "ふむぅ〜", "ja-JP-NanamiNeural", "+42Hz", "-10%", 1.16, 0.95),
    ("ehhe", "えへへっ！", "ja-JP-NanamiNeural", "+52Hz", "+8%", 1.20, 1.0),
    ("spot_1", "あっ、あっちっ！", "ja-JP-NanamiNeural", "+52Hz", "+18%", 1.20, 1.04),
    ("spot_2", "てきっ！", "ja-JP-NanamiNeural", "+54Hz", "+22%", 1.20, 1.04),
    ("kill_1", "やったあ〜！", "ja-JP-NanamiNeural", "+54Hz", "+10%", 1.20, 1.0),
    ("kill_2", "すごーい！", "ja-JP-NanamiNeural", "+52Hz", "+12%", 1.18, 1.0),
    ("reload_1", "ちょっとまって〜！", "ja-JP-NanamiNeural", "+48Hz", "+16%", 1.18, 1.02),
    ("equip_1", "いくよーっ！", "ja-JP-NanamiNeural", "+50Hz", "+15%", 1.18, 1.02),
    ("hurt_1", "いたっ！", "ja-JP-NanamiNeural", "+58Hz", "+24%", 1.22, 1.05),
]

async def synth_one(name, text, voice, pitch, rate, f_pitch, tempo):
    raw_mp3 = os.path.join(RAW_DIR, f"{name}.mp3")
    out_mp3 = os.path.join(OUT_DIR, f"{name}.mp3")
    comm = edge_tts.Communicate(text, voice, pitch=pitch, rate=rate)
    await comm.save(raw_mp3)

    # Trim only true silence cleanly without clipping soft endings, pitch shift warmly, normalize
    afilter = (
        f"silenceremove=start_periods=1:start_duration=0:start_threshold=-55dB,"
        f"areverse,silenceremove=start_periods=1:start_duration=0:start_threshold=-58dB,areverse,"
        f"apad=pad_dur=0.05,"
        f"rubberband=pitch={f_pitch}:tempo={tempo}:formant=shifted,"
        f"equalizer=f=3200:t=q:w=1.2:g=2.5,"
        f"loudnorm=I=-15:TP=-1.5:LRA=9"
    )
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-i", raw_mp3,
        "-af", afilter,
        "-ar", "24000", "-ac", "1", "-b:a", "96k",
        out_mp3
    ]
    subprocess.run(cmd, check=True)
    return out_mp3

async def main():
    tasks = [synth_one(*row) for row in LINES]
    results = await asyncio.gather(*tasks)
    print(f"Generated {len(results)} cute chibi voice clips in {OUT_DIR}")

if __name__ == "__main__":
    asyncio.run(main())
