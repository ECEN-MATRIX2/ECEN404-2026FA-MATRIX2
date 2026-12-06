"""Render the existing in-app scooter icon as launcher and splash assets.

Uses the same MaterialCommunityIcons font bundled with @expo/vector-icons;
this is vector/font rendering rather than an AI-generated logo.
Install optional tooling with:
  python -m pip install --target .local/icon-tools pillow fonttools
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / '.local/icon-tools'))
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen

vendor = ROOT / 'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons'
fontfile = vendor / 'Fonts/MaterialCommunityIcons.ttf'
glyphs = json.loads((vendor / 'glyphmaps/MaterialCommunityIcons.json').read_text('utf-8'))
codepoint = glyphs['scooter-electric']
MAROON = '#7A0019'

def icon(canvas_size, glyph_size, foreground, background):
    image = Image.new('RGBA', (canvas_size, canvas_size), background)
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype(str(fontfile), glyph_size)
    left, top, right, bottom = draw.textbbox((0, 0), chr(codepoint), font=font)
    x = (canvas_size - (right - left)) / 2 - left
    y = (canvas_size - (bottom - top)) / 2 - top
    draw.text((x, y), chr(codepoint), font=font, fill=foreground)
    return image

icon(1024, 680, '#FFFFFF', MAROON).convert('RGB').save(ROOT / 'assets/icon.png')
icon(1024, 560, '#FFFFFF', (0, 0, 0, 0)).save(ROOT / 'assets/adaptive-icon.png')
icon(512, 340, MAROON, (0, 0, 0, 0)).save(ROOT / 'assets/splash-icon.png')
icon(64, 44, '#FFFFFF', MAROON).save(ROOT / 'assets/favicon.png')

# Preserve a code-native, scalable source for future asset edits.
font = TTFont(fontfile)
glyph_name = font.getBestCmap()[codepoint]
pen = SVGPathPen(font.getGlyphSet())
font.getGlyphSet()[glyph_name].draw(pen)
units = font['head'].unitsPerEm
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {units} {units}">
  <!-- Material Design Icons scooter-electric; Apache-2.0. See ICON_LICENSE.txt. -->
  <path fill="#7A0019" transform="translate(0,{units}) scale(1,-1)" d="{pen.getCommands()}"/>
</svg>\n'''
(ROOT / 'assets/scooter-mark.svg').write_text(svg, encoding='utf-8')
print('Rendered launcher, adaptive, splash, favicon, and SVG scooter mark.')
