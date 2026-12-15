# Source of Figure 2 (C4 Level 3: components of the Daleelna API container).
# Run: python3 docs/diagrams/c4-l3-api-components.py  ->  writes c4-l3-api-components.svg next to this file.
# We draw this view with a fixed grid instead of Mermaid so it stays readable when printed on one A4 page.
# Every arrow is labelled with the interface it uses (a REST route, a service method or an event).
import os

W, H = 900, 1180
COMP = ('#85bbf0', '#5d82a8', '#000')     # component inside the API
CONT = ('#438dd5', '#2e6295', '#fff')     # container / data store we build
EXT = ('#8a8a8a', '#6b6b6b', '#fff')      # external system
out = []

def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

def box(x, y, w, h, title, sub='', kind=COMP, cyl=False):
    fill, stroke, fg = kind
    if cyl:
        out.append(f'<path d="M{x},{y+8} a{w/2},8 0 0,0 {w},0 a{w/2},8 0 0,0 {-w},0 v{h-16} a{w/2},8 0 0,0 {w},0 v{-(h-16)}" fill="{fill}" stroke="{stroke}"/>')
    else:
        out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="{fill}" stroke="{stroke}"/>')
    cy = y + h / 2 + (-6 if sub else 5)
    out.append(f'<text x="{x+w/2}" y="{cy}" text-anchor="middle" font-weight="bold" font-size="14" fill="{fg}">{esc(title)}</text>')
    if sub:
        out.append(f'<text x="{x+w/2}" y="{cy+17}" text-anchor="middle" font-size="12" fill="{fg}">{esc(sub)}</text>')
    return dict(x=x, y=y, w=w, h=h, cx=x + w / 2, cy=y + h / 2, l=x, r=x + w, t=y, b=y + h)

def group(x, y, w, h, label, dashed=False, bottom=False):
    st = 'stroke-dasharray="6 4"' if dashed else ''
    fill = 'none' if dashed else '#f4f8fc'
    col = '#438dd5' if dashed else '#9bb8d6'
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{fill}" stroke="{col}" {st}/>')
    ty = y + h - 8 if bottom else y + 18
    out.append(f'<text x="{x+10}" y="{ty}" font-size="13" fill="#333">{esc(label)}</text>')

def arrow(x1, y1, x2, y2, label='', lx=None, ly=None, dashed=False):
    st = 'stroke-dasharray="5 4"' if dashed else ''
    out.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#333" stroke-width="1.3" marker-end="url(#a)" {st}/>')
    if label:
        lx = (x1 + x2) / 2 if lx is None else lx
        ly = (y1 + y2) / 2 if ly is None else ly
        tw = 7.0 * len(label) + 8
        out.append(f'<rect x="{lx-tw/2}" y="{ly-10}" width="{tw}" height="18" fill="#ececec"/>')
        out.append(f'<text x="{lx}" y="{ly+4}" text-anchor="middle" font-size="12.5" fill="#111">{esc(label)}</text>')

# Outside the API
web = box(330, 14, 240, 54, 'Web App', '[Container: React SPA]', CONT)
idp = box(650, 14, 230, 54, 'Firebase Authentication', '[External system]', EXT)

# API boundary
group(20, 110, 860, 880, 'Daleelna API [Container: Node.js 22 + Express 5]', dashed=True)

# Request pipeline
group(40, 152, 820, 100, 'Request pipeline: every request passes these filters in this order (pipes and filters)', bottom=True)
rl = box(55, 165, 180, 50, 'Rate Limiter', 'per user / per IP')
ag = box(255, 165, 180, 50, 'Auth Guard', 'checks the ID token')
ap = box(455, 165, 180, 50, 'Access Policy', 'role + company, deny by default')
idf = box(655, 165, 190, 50, 'Idempotency Filter', 'Idempotency-Key on POST')
arrow(rl['r'], rl['cy'], ag['l'], ag['cy'])
arrow(ag['r'], ag['cy'], ap['l'], ap['cy'])
arrow(ap['r'], ap['cy'], idf['l'], idf['cy'])

# Business components grid (placed so that components that talk to each other are neighbours)
group(40, 270, 820, 470, 'Business components: each one owns its collections and offers a service interface')
cw, ch = 230, 52
X = [70, 335, 600]
Y = [310, 420, 530, 640]
net = box(X[0], Y[0], cw, ch, 'Network Module', 'feed, posts, connections')
match = box(X[0], Y[1], cw, ch, 'Matching Module', 'match % + reasons')
prof = box(X[0], Y[2], cw, ch, 'Profiles Module', 'skills, what helps me work')
acc = box(X[0], Y[3], cw, ch, 'Accounts Module', 'users, roles, preferences')
jobs = box(X[1], Y[0], cw, ch, 'Jobs Module', 'jobs, scam checks, reports')
appl = box(X[1], Y[1], cw, ch, 'Applications Module', 'apply, status, hire confirm')
comp = box(X[1], Y[2], cw, ch, 'Companies Module', 'company, headcount')
verif = box(X[2], Y[0], cw, ch, 'Verification Module', 'card checks, 2nd reviewer')
cons = box(X[2], Y[1], cw, ch, 'Consent Module', 'only door to the vault')
quota = box(X[2], Y[2], cw, ch, 'Quota Module', 'rules, hires, report')

def route(pts, label='', lx=None, ly=None):
    d = 'M' + ' L'.join(f'{x},{y}' for x, y in pts)
    out.append(f'<path d="{d}" fill="none" stroke="#333" stroke-width="1.3" marker-end="url(#a)"/>')
    if label:
        tw = 7.0 * len(label) + 8
        out.append(f'<rect x="{lx-tw/2}" y="{ly-10}" width="{tw}" height="18" fill="#ececec"/>')
        out.append(f'<text x="{lx}" y="{ly+4}" text-anchor="middle" font-size="12.5" fill="#111">{esc(label)}</text>')

arrow(net['cx'], net['b'], match['cx'], match['t'], 'topMatches()')
arrow(match['cx'], match['b'], prof['cx'], prof['t'], 'getProfile()')
arrow(match['r'], match['t'] + 10, jobs['l'], jobs['b'] - 10, 'findOpen()', lx=317, ly=392)
arrow(appl['cx'], appl['t'], jobs['cx'], jobs['b'], 'getJob()')
arrow(appl['l'], appl['b'] - 10, prof['r'], prof['t'] + 10, 'getSharedNeeds()', lx=317, ly=500)
arrow(verif['cx'], verif['b'], cons['cx'], cons['t'], 'storeCard()')
arrow(quota['cx'], quota['t'], cons['cx'], cons['b'], 'isVerifiedPwd()')
arrow(idf['cx'], idf['b'], idf['cx'], 270, '/v1 routes', ly=258)

# Shared components
group(40, 770, 820, 110, 'Shared components')
sw = 150
bus = box(55, 815, sw, 50, 'Event Bus', 'publish-subscribe')
cache = box(220, 815, sw, 50, 'Search Cache', '60 s TTL')
notif = box(385, 815, 160, 50, 'Notifications', 'outbox dispatcher')
audit = box(560, 815, sw, 50, 'Audit Module', 'audit + security log')
ph = box(725, 815, 125, 50, 'Problem Handler', 'RFC 9457')
# gutter lanes between the columns keep these links off the other boxes
route([(jobs['l'], jobs['cy'] + 12), (322, jobs['cy'] + 12), (322, 790), (330, 790), (330, cache['t'])], 'get() / set()', lx=322, ly=610)
route([(appl['cx'] - 60, appl['b']), (appl['cx'] - 60, 505), (575, 505), (575, 755), (150, 755), (150, bus['t'])], 'publish(event)', lx=575, ly=650)
route([(bus['cx'] - 40, bus['t']), (90, 762), (690, 762), (690, quota['b'])], 'hire.confirmed', lx=690, ly=640)
route([(bus['cx'], bus['b']), (130, 905), (465, 905), (465, notif['b'])])
route([(465, 905), (635, 905), (635, audit['b'])])
out.append('<rect x="250" y="896" width="90" height="18" fill="#ececec"/><text x="295" y="910" text-anchor="middle" font-size="12.5">all events</text>')

# Stores and externals below the API
db = box(70, 1030, 220, 70, 'Main Database', '[MongoDB Atlas]', CONT, cyl=True)
vault = box(360, 1030, 220, 70, 'Sensitive Store', '[own database + user]', CONT, cyl=True)
mail = box(650, 1040, 220, 54, 'Brevo Email API', '[External system]', EXT)
route([(55, 740), (55, 990), (180, 990), (180, 1030)], 'collection() via Repository', lx=180, ly=1010)
route([(cons['r'], cons['cy']), (870, cons['cy']), (870, 1000), (470, 1000), (470, 1030)], 'vault connection, own DB user', lx=660, ly=1000)
route([(notif['cx'] + 40, notif['b']), (505, 960), (760, 960), (760, mail['t'])], 'HTTPS send()', lx=640, ly=960)
arrow(web['cx'], web['b'], web['cx'], 143)
out.append('<path d="M450,140 V143 H145 V165" fill="none" stroke="#333" stroke-width="1.3" marker-end="url(#a)"/>')
out.append('<rect x="392" y="80" width="120" height="18" fill="#ececec"/><text x="452" y="94" text-anchor="middle" font-size="12.5">HTTPS REST /v1</text>')
route([(ag['r'] - 10, ag['t']), (ag['r'] - 10, 125), (765, 125), (765, idp['b'])], 'verifyIdToken()', lx=640, ly=125)

# Legend inside the figure
ly0 = 1120
out.append(f'<text x="20" y="{ly0+14}" font-size="13" font-weight="bold">Legend:</text>')
for i, (k, lab) in enumerate([(COMP, 'component inside the API'), (CONT, 'container / data store'), (EXT, 'external system')]):
    x = 85 + i * 205
    out.append(f'<rect x="{x}" y="{ly0}" width="22" height="18" fill="{k[0]}" stroke="{k[1]}"/><text x="{x+28}" y="{ly0+14}" font-size="13">{lab}</text>')
out.append(f'<text x="20" y="{ly0+40}" font-size="13">arrow label = the interface used: a REST route, a service method or an event. Problem Handler catches errors from every component.</text>')

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" font-family="Arial, Helvetica, sans-serif">'
       '<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#333"/></marker></defs>'
       f'<rect width="{W}" height="{H}" fill="#fff"/>' + ''.join(out) + '</svg>')
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'c4-l3-api-components.svg'), 'w').write(svg)
print('wrote c4-l3-api-components.svg')
