"""
An unslashed zero from Atkinson Hyperlegible Next's slashed one, for
store/fonts.py (build 2: Brian read the slashed zero in the big numbers
as another character).

The zero is three outlines: the outside, and the inside (the counter) cut
in two by the slash. The plain zero is the outside minus one whole
counter, made from the two halves without drawing anything new: the upper
half's quarter on its side, the lower half's quarter on its side, both
mirrored left to right, so every seam meets its own mirror image, and the
middle where the slash crossed filled from inside. Needs fonttools and
skia-pathops.
"""
from fontTools.pens.basePen import BasePen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
import pathops


class Points(BasePen):
    def __init__(self, gs):
        super().__init__(gs)
        self.pts = []
    def _moveTo(self, p):
        self.pts.append(p)
    def _lineTo(self, p):
        self.pts.append(p)
    def _qCurveToOne(self, p1, p2):
        p0 = self._getCurrentPoint()
        for i in range(1, 17):
            t = i / 16
            self.pts.append(((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]))
    def _curveToOne(self, p1, p2, p3):
        p0 = self._getCurrentPoint()
        for i in range(1, 17):
            t = i / 16; u = 1 - t
            self.pts.append((u**3*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t**3*p3[0], u**3*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t**3*p3[1]))
    def _closePath(self):
        pass


def hull(points):
    pts = sorted(set((round(x, 3), round(y, 3)) for x, y in points))
    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


def split(gs, name):
    rp = RecordingPen()
    gs[name].draw(rp)
    out, cur = [], []
    for op, args in rp.value:
        cur.append((op, args))
        if op in ('closePath', 'endPath'):
            out.append(cur)
            cur = []
    return out


def path_of(contours, transform=None):
    p = pathops.Path()
    pen = p.getPen()
    if transform:
        pen = TransformPen(pen, transform)
    rp = RecordingPen()
    rp.value = [x for c in contours for x in c]
    rp.replay(pen)
    return p


def plain_zero(font, name='zero'):
    """Replaces glyph `name` (outer + two half counters) with the same outline and one whole counter."""
    gs = font.getGlyphSet()
    cs = split(gs, name)
    if len(cs) != 3:
        raise SystemExit(f'{name}: expected 3 contours (outline and two half counters), found {len(cs)}')
    # The outer outline is the one with the largest extent.
    def extent(c):
        pp = Points(gs)
        rp = RecordingPen()
        rp.value = c
        rp.replay(pp)
        xs = [p[0] for p in pp.pts]; ys = [p[1] for p in pp.pts]
        return (max(xs) - min(xs)) * (max(ys) - min(ys)), pp.pts
    ranked = sorted(cs, key=lambda c: -extent(c)[0])
    outer, halves = ranked[0], ranked[1:]
    pa, pb = extent(halves[0])[1], extent(halves[1])[1]
    pts = pa + pb
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    cx = (min(xs) + max(xs)) / 2
    cy = (min(ys) + max(ys)) / 2
    # The slash splits the counter into an upper half and a lower half, each leaning to one side.
    mean = lambda ps, i: sum(p[i] for p in ps) / len(ps)
    (up, upts), (lo, lpts) = ((halves[0], pa), (halves[1], pb)) if mean(pa, 1) > mean(pb, 1) else ((halves[1], pb), (halves[0], pa))
    up_right = mean(upts, 0) > cx
    def rect(x0, y0, x1, y1):
        r = pathops.Path(); q = r.getPen()
        q.moveTo((x0, y0)); q.lineTo((x1, y0)); q.lineTo((x1, y1)); q.lineTo((x0, y1)); q.closePath()
        return r
    big = 5000
    # Each quarter of the counter from one half: the upper quarter on the upper half's side, the lower on the lower's,
    # and the other two as their mirror images, so every seam meets itself.
    # The upper quarter on the upper half's side, the lower quarter on the lower half's side.
    tl = pathops.op(path_of([up]), rect(cx, cy, big, big) if up_right else rect(-big, cy, cx, big), pathops.PathOp.INTERSECTION)
    br = pathops.op(path_of([lo]), rect(-big, -big, cx, cy) if up_right else rect(cx, -big, big, cy), pathops.PathOp.INTERSECTION)
    mx = (-1, 0, 0, 1, 2 * cx, 0)
    def mirrored(path):
        out = pathops.Path()
        path.draw(TransformPen(out.getPen(), mx))
        return out
    counter = pathops.Path()
    for p in (tl, br, mirrored(tl), mirrored(br)):
        counter = pathops.op(counter, p, pathops.PathOp.UNION)
    # The cross where the slash met the middle: the hull of the counter, shrunk well inside it.
    hp = pathops.Path(); pen = hp.getPen()
    h = [(cx + (x - cx) * 0.6, cy + (y - cy) * 0.6) for x, y in hull(pts)]
    pen.moveTo(h[0])
    for q in h[1:]:
        pen.lineTo(q)
    pen.closePath()
    counter = pathops.op(counter, hp, pathops.PathOp.UNION)
    whole = pathops.op(path_of([outer]), counter, pathops.PathOp.DIFFERENCE)
    tt = TTGlyphPen(None)
    whole.draw(Cu2QuPen(tt, max_err=1.0, reverse_direction=False))
    g = tt.glyph()
    g.recalcBounds(font['glyf'])
    font['glyf'][name] = g
    return g
