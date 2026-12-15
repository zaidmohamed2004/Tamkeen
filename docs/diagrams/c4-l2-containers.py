# Source of Figure 1 (C4 Level 2: containers of Daleelna Careers).
# Run: python3 docs/diagrams/c4-l2-containers.py  ->  writes c4-l2-containers.svg next to this file.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svgkit import Canvas, CONT, PERS, EXT

c = Canvas(900, 860)
member = c.box(20, 14, 200, 62, 'Member', ('[Person]', 'job seeker with a disability'), PERS)
hr = c.box(240, 14, 180, 62, 'Company HR', '[Person]', PERS)
ver = c.box(440, 14, 160, 62, 'Verifier', '[Person]', PERS)
adm = c.box(620, 14, 200, 62, 'Platform Admin', '[Person, background]', PERS)

c.group(20, 150, 640, 560, 'Daleelna Careers system boundary', dashed=True)
web = c.box(170, 190, 340, 96, 'Web App', ('[Container: React + Vite SPA, on Vercel]', 'Arabic and English (RTL), text size,', 'high contrast, Draft Store in the browser'), CONT)
api = c.box(170, 400, 340, 96, 'Daleelna API', ('[Container: Node.js 22 + Express 5, on Render]', 'modular monolith, REST /v1,', 'outbox, quota rules, report'), CONT)
db = c.box(50, 590, 250, 96, 'Main Database', ('[Container: MongoDB 8, Atlas Free]', 'database daleelna'), CONT, cyl=True)
vault = c.box(370, 590, 270, 96, 'Sensitive Store', ('[Container: MongoDB 8, Atlas Free]', 'database daleelna_vault, own user,', 'AES-256-GCM encrypted fields'), CONT, cyl=True)

fb = c.box(690, 190, 200, 62, 'Firebase Authentication', ('[External system]', 'identity provider'), EXT)
mon = c.box(690, 330, 200, 50, 'Uptime Monitor', '[External system]', EXT)
aud = c.box(690, 430, 200, 62, 'Auditor Tools', ('[External system]', 'read the exported report'), EXT)
mail = c.box(690, 600, 200, 62, 'Brevo Email API', ('[External system]', 'transactional email'), EXT)

c.route([(member['cx'], member['b']), (member['cx'], 150), (250, 150), (250, web['t'])], 'network, jobs, applies\n(HTTPS)', lx=120, ly=118)
c.route([(hr['cx'], hr['b']), (hr['cx'], web['t'])], 'posts jobs, quota\n(HTTPS)', lx=330, ly=118)
c.route([(ver['cx'], ver['b']), (ver['cx'], 160), (440, 160), (440, web['t'])], 'checks cards\n(HTTPS)', lx=520, ly=118)
c.route([(adm['cx'], adm['b']), (adm['cx'], 172), (480, 172), (480, web['t'])], 'roles, quota rules\n(HTTPS)', lx=760, ly=118, dashed=True)
c.route([(web['r'], 215), (fb['l'], 215)], 'signs in (HTTPS,\nFirebase SDK)', lx=600, ly=232)
c.route([(web['cx'], web['b']), (api['cx'], api['t'])], 'REST/JSON over HTTPS, Bearer ID token', lx=340, ly=343)
c.route([(api['r'], 410), (650, 410), (650, 240), (fb['l'], 240)], 'verifies ID tokens\n(HTTPS)', lx=585, ly=330)
c.route([(mon['l'], mon['cy']), (670, mon['cy']), (670, 425), (api['r'], 425)], 'GET /health every 5 min', lx=790, ly=398)
c.route([(aud['l'], 462), (api['r'], 462)], 'reads exported report', lx=600, ly=447, dashed=True)
c.route([(api['cx'] - 90, api['b']), (api['cx'] - 90, 560), (db['cx'], 560), (db['cx'], db['t'])], 'MongoDB wire protocol, TLS', lx=200, ly=548)
c.route([(api['cx'] + 90, api['b']), (api['cx'] + 90, vault['t'])], 'Consent Module only,\nown DB user, TLS', lx=505, ly=540)
c.route([(api['r'], 485), (680, 485), (680, 620), (mail['l'], 620)], 'HTTPS POST\n/v3/smtp/email', lx=790, ly=560)

c.legend(760, [(PERS, 'person'), (CONT, 'container we build'), (EXT, 'external system')],
         'solid arrow = call or use, label = purpose (protocol); dashed arrow = background or offline use')
c.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'c4-l2-containers.svg'))
print('wrote c4-l2-containers.svg')
