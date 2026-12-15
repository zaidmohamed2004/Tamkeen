# Small helper for the diagrams we draw with a fixed layout (Figures 1 and 2 of the SAD),
# so they stay readable when printed on A4. Each figure's .py file is its source.
COMP = ('#85bbf0', '#5d82a8', '#000')     # component inside a container
CONT = ('#438dd5', '#2e6295', '#fff')     # container / data store we build
PERS = ('#08427b', '#052e56', '#fff')     # person
EXT = ('#8a8a8a', '#6b6b6b', '#fff')      # external system

def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

class Canvas:
    def __init__(self, w, h):
        self.w, self.h, self.out = w, h, []

    def box(self, x, y, w, h, title, sub=(), kind=COMP, cyl=False):
        fill, stroke, fg = kind
        o = self.out
        if cyl:
            o.append(f'<path d="M{x},{y+8} a{w/2},8 0 0,0 {w},0 a{w/2},8 0 0,0 {-w},0 v{h-16} a{w/2},8 0 0,0 {w},0 v{-(h-16)}" fill="{fill}" stroke="{stroke}"/>')
        else:
            o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="{fill}" stroke="{stroke}"/>')
        sub = [sub] if isinstance(sub, str) else list(sub)
        lines = 1 + len(sub)
        y0 = y + h / 2 - (lines - 1) * 8.5 + 5
        o.append(f'<text x="{x+w/2}" y="{y0}" text-anchor="middle" font-weight="bold" font-size="14" fill="{fg}">{esc(title)}</text>')
        for i, s in enumerate(sub):
            o.append(f'<text x="{x+w/2}" y="{y0+17*(i+1)}" text-anchor="middle" font-size="12" fill="{fg}">{esc(s)}</text>')
        return dict(x=x, y=y, w=w, h=h, cx=x + w / 2, cy=y + h / 2, l=x, r=x + w, t=y, b=y + h)

    def group(self, x, y, w, h, label, dashed=False, bottom=False):
        st = 'stroke-dasharray="6 4"' if dashed else ''
        fill = 'none' if dashed else '#f4f8fc'
        col = '#438dd5' if dashed else '#9bb8d6'
        self.out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{fill}" stroke="{col}" {st}/>')
        ty = y + h - 8 if bottom else y + 18
        self.out.append(f'<text x="{x+10}" y="{ty}" font-size="13" fill="#333">{esc(label)}</text>')

    def label(self, lx, ly, text):
        lines = text.split('\n')
        tw = max(7.0 * len(t) for t in lines) + 8
        hh = 16 * len(lines) + 2
        self.out.append(f'<rect x="{lx-tw/2}" y="{ly-10}" width="{tw}" height="{hh}" fill="#ececec"/>')
        for i, t in enumerate(lines):
            self.out.append(f'<text x="{lx}" y="{ly+4+16*i}" text-anchor="middle" font-size="12.5" fill="#111">{esc(t)}</text>')

    def route(self, pts, text='', lx=None, ly=None, dashed=False):
        st = 'stroke-dasharray="5 4"' if dashed else ''
        d = 'M' + ' L'.join(f'{x},{y}' for x, y in pts)
        self.out.append(f'<path d="{d}" fill="none" stroke="#333" stroke-width="1.3" marker-end="url(#a)" {st}/>')
        if text:
            if lx is None:
                (x1, y1), (x2, y2) = pts[0], pts[-1]
                lx, ly = (x1 + x2) / 2, (y1 + y2) / 2
            self.label(lx, ly, text)

    def legend(self, y, items, note):
        self.out.append(f'<text x="20" y="{y+14}" font-size="13" font-weight="bold">Legend:</text>')
        x = 85
        for k, lab in items:
            self.out.append(f'<rect x="{x}" y="{y}" width="22" height="18" fill="{k[0]}" stroke="{k[1]}"/><text x="{x+28}" y="{y+14}" font-size="13">{esc(lab)}</text>')
            x += 40 + 7.2 * len(lab)
        self.out.append(f'<text x="20" y="{y+40}" font-size="13">{esc(note)}</text>')

    def save(self, path):
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" font-family="Arial, Helvetica, sans-serif">'
               '<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#333"/></marker></defs>'
               f'<rect width="{self.w}" height="{self.h}" fill="#fff"/>' + ''.join(self.out) + '</svg>')
        open(path, 'w').write(svg)
