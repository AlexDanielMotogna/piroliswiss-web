"""Generates the voice-over with Edge TTS, fits each line into its scene and muxes it into the MP4.
python voz.py [narracion.es.json] [out/piroliswiss-proceso.mp4]"""
import asyncio, json, re, subprocess, sys, os
import edge_tts
ROOT = os.path.dirname(os.path.abspath(__file__))
FF = os.path.join(ROOT, 'node_modules', 'ffmpeg-static', 'ffmpeg.exe')
cfg_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'narracion.es.json')
video = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'out', 'piroliswiss-proceso.mp4')
cfg = json.load(open(cfg_path, encoding='utf-8'))
tmp = os.path.join(ROOT, 'out', 'voz'); os.makedirs(tmp, exist_ok=True)

def duration(f):
    err = subprocess.run([FF, '-i', f], capture_output=True, text=True).stderr
    h, m, s = re.search(r'Duration: (\d+):(\d+):([\d.]+)', err).groups()
    return int(h) * 3600 + int(m) * 60 + float(s)

def spoken(text):  # phonetic spellings so the voice says brand names right
    for k, v in cfg.get('pronounce', {}).items(): text = text.replace(k, v)
    return text

async def say(text, rate, f):
    await edge_tts.Communicate(spoken(text), cfg['voice'], rate=f'{rate:+d}%').save(f)

async def main():
    files = []
    for i, ln in enumerate(cfg['lines']):
        f, slot, rate = os.path.join(tmp, f'{i:02d}.mp3'), ln['end'] - ln['start'], 0
        await say(ln['text'], rate, f)
        d = duration(f)
        while d > slot and rate < 30:   # speed up a little until it fits its scene
            rate = min(30, rate + max(3, int((d / slot - 1) * 100) + 2))
            await say(ln['text'], rate, f); d = duration(f)
        print(f'{i}: {d:5.2f}s / slot {slot:5.2f}s  rate {rate:+d}%' + ('  (NO CABE)' if d > slot else ''))
        files.append((f, ln['start']))
    inputs, filt = [], []
    for i, (f, st) in enumerate(files):
        inputs += ['-i', f]; ms = int(st * 1000)
        filt.append(f'[{i + 1}:a]adelay={ms}|{ms},volume=1.0[a{i}]')
    mix = ''.join(f'[a{i}]' for i in range(len(files)))
    filt.append(f'{mix}amix=inputs={len(files)}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,apad[aout]')
    out = video.replace('.mp4', '-voz.mp4')
    subprocess.run([FF, '-y', '-i', video, *inputs, '-filter_complex', ';'.join(filt), '-map', '0:v', '-map', '[aout]',
                    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', out], check=True, capture_output=True)
    print('wrote', out)
asyncio.run(main())
