"""Prints shots/*.png as small base64 JPEGs, so a run can be checked from its log alone"""
import base64, glob, io, os
from PIL import Image
for path in sorted(glob.glob('shots/*.png')):
    img = Image.open(path).convert('RGB')
    img.thumbnail((900, 900))
    out = io.BytesIO()
    img.save(out, 'JPEG', quality=70)
    print('SHOT', os.path.basename(path), base64.b64encode(out.getvalue()).decode())
