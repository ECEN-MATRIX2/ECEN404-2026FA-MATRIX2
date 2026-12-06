"""Render a 1024 x 500 Google Play graphic from MATRIX2's existing icon font."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / '.local/icon-tools'))
from PIL import Image, ImageDraw, ImageFont

SCALE = 2
WIDTH, HEIGHT = 1024 * SCALE, 500 * SCALE
image = Image.new('RGB', (WIDTH, HEIGHT), '#5B0014')
draw = ImageDraw.Draw(image)

def box(coords):
    return tuple(round(n * SCALE) for n in coords)

def font(name, size):
    candidates = [Path('C:/Windows/Fonts') / name, Path('C:/Windows/Fonts/arial.ttf')]
    return ImageFont.truetype(str(next(path for path in candidates if path.exists())), size * SCALE)

for y in range(HEIGHT):
    ratio = y / HEIGHT
    draw.line([(0, y), (WIDTH, y)], fill=(round(85 + 32 * ratio), 2, round(20 + 17 * ratio)))

# Quiet grid gives the map cue without presenting a fabricated app screenshot.
for x in range(0, WIDTH, 96 * SCALE):
    draw.line([(x, 0), (x, HEIGHT)], fill='#79192D', width=1 * SCALE)
for y in range(0, HEIGHT, 96 * SCALE):
    draw.line([(0, y), (WIDTH, y)], fill='#79192D', width=1 * SCALE)

def bezier(p0, p1, p2, p3):
    points = []
    for index in range(101):
        t = index / 100
        s = 1 - t
        points.append((round((s**3*p0[0] + 3*s*s*t*p1[0] + 3*s*t*t*p2[0] + t**3*p3[0]) * SCALE),
                       round((s**3*p0[1] + 3*s*s*t*p1[1] + 3*s*t*t*p2[1] + t**3*p3[1]) * SCALE)))
    return points

route = bezier((610, 372), (695, 392), (696, 134), (875, 148))
draw.line(route, fill='#E89AA9', width=13 * SCALE, joint='curve')
draw.line(route, fill='#FFFFFF', width=5 * SCALE, joint='curve')
for x, y in (route[0], route[-1]):
    draw.ellipse((x-22*SCALE, y-22*SCALE, x+22*SCALE, y+22*SCALE), fill='#FFFFFF')
    draw.ellipse((x-9*SCALE, y-9*SCALE, x+9*SCALE, y+9*SCALE), fill='#7A0019')

vendor = ROOT / 'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons'
glyph = json.loads((vendor / 'glyphmaps/MaterialCommunityIcons.json').read_text('utf-8'))['scooter-electric']
icon_font = ImageFont.truetype(str(vendor / 'Fonts/MaterialCommunityIcons.ttf'), 78 * SCALE)
draw.rounded_rectangle(box((716, 238, 842, 350)), radius=30*SCALE, fill='#FFFFFF')
draw.text((738*SCALE, 245*SCALE), chr(glyph), font=icon_font, fill='#7A0019')

draw.text((96*SCALE, 128*SCALE), 'MATRIX2', font=font('seguisb.ttf', 94), fill='#FFFFFF')
draw.rounded_rectangle(box((99, 254, 208, 263)), radius=5*SCALE, fill='#E89AA9')
draw.text((96*SCALE, 292*SCALE), 'Ride connected.', font=font('segoeui.ttf', 43), fill='#FFFFFF')
draw.text((98*SCALE, 380*SCALE), 'YOUR SCOOTER COMPANION', font=font('seguisb.ttf', 19), fill='#F3CFD6')

target = ROOT / 'assets/play-feature-graphic.png'
image.resize((1024, 500), Image.Resampling.LANCZOS).save(target, format='PNG', optimize=True)
print(f'Rendered {target.relative_to(ROOT)} (1024x500 RGB PNG).')
