from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
r=Path(__file__).resolve().parents[1]
d=r/'checks';d.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel="msedge",headless=True)
 p=b.new_page(viewport=dict(width=1350,height=832))
 p.on("pageerror",lambda e:print(e.stack,flush=True))
 p.on('console',lambda m: print(m.text[:165]) if m.type=='error' else None)
 p.set_default_timeout(5500)
 p.goto((r/'index.html').as_uri())
 p.wait_for_function('!!window.lab')
 for scene in sys.argv[1:] or ['mix','books','cases','cloth','glass','pens']:
  p.click('[data-scene='+scene+']')
  p.wait_for_timeout(290)
  p.screenshot(path=d/(scene+'.png'))
  print(scene,flush=True)
 p.set_viewport_size(dict(width=390,height=844))
 if p.is_visible('#scrim'):p.click('#close')
 p.click('[data-scene=mix]');p.wait_for_timeout(430);p.screenshot(path=d/'phone.png')
 b.close()
