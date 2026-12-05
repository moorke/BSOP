"""Give a new release a version stamp so browsers fetch fresh files.

Usage:  python tools/stamp_version.py 2026-12-06a

Updates index.html: the version shown at the bottom of the page, the
stylesheet link, and the import map that adds ?v=<version> to every
script in js/ (so module files are not served from a stale browser cache).
"""
import json, os, re, sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
version = sys.argv[1]
mods = sorted(f for f in os.listdir(os.path.join(root, 'js')) if f.endswith('.js'))
imap = {'imports': {f'./js/{m}': f'./js/{m}?v={version}' for m in mods}}

path = os.path.join(root, 'index.html')
s = open(path, encoding='utf-8').read()
s = re.sub(r'<script type="importmap">.*?</script>',
           '<script type="importmap">\n' + json.dumps(imap, indent=2) + '\n  </script>', s, flags=re.S)
s = re.sub(r'src="js/app\.js[^"]*"', f'src="js/app.js?v={version}"', s)
s = re.sub(r'href="css/style\.css[^"]*"', f'href="css/style.css?v={version}"', s)
s = re.sub(r'Version [0-9A-Za-z-]+', f'Version {version}', s)
open(path, 'w', encoding='utf-8').write(s)
print(f'Stamped version {version} on {len(mods)} scripts')
