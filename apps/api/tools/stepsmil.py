"""Convert continuous linear SMIL <animate> (repeatCount=indefinite) in an SVG into stepped <set> chains.

<set> holds a constant value for its interval, so Chrome only wakes the SVG's animation timer at interval
boundaries instead of on every frame (an <animate> repaints every element showing the image 60x/s)."""
import re

def _num(x):
    s = ('%.3f' % x).rstrip('0').rstrip('.')
    if s.startswith('0.'): s = s[1:]
    if s.startswith('-0.'): s = '-' + s[2:]
    return s or '0'

def piecewise(values, key_times, dur):
    vals = [float(v) for v in values.split(';')]
    kts = [float(k) for k in key_times.split(';')] if key_times else [i / (len(vals) - 1) for i in range(len(vals))]
    def f(t):
        u = (t % dur) / dur
        for i in range(len(kts) - 1):
            if kts[i] <= u <= kts[i + 1]:
                span = kts[i + 1] - kts[i]
                w = 0 if span == 0 else (u - kts[i]) / span
                return vals[i] + (vals[i + 1] - vals[i]) * w
        return vals[-1]
    return f

def steps(f, dur, h, digits=2):
    n = max(1, round(dur / h)); h = dur / n
    out = []
    for i in range(n):
        t0, t1 = i * h, (i + 1) * h
        v = round(f((t0 + t1) / 2), digits)
        if out and out[-1][2] == v:
            out[-1][1] = t1
        else:
            out.append([t0, t1, v])
    return out

ANIM = re.compile(r"<animate attributeName='([\w-]+)' values='([^']+)'(?: keyTimes='([^']+)')? dur='([\d.]+)s' repeatCount='indefinite'/>")

def convert(svg, step_for):
    """step_for(attr, dur) -> step seconds. Returns the new SVG text."""
    clocks = {}
    def clock_id(dur):
        key = _num(dur)
        if key not in clocks:
            clocks[key] = 'k%d' % len(clocks)
        return clocks[key]
    # one animate per parent element in these images; handle element attribute rewriting via a two-pass approach
    out = []
    pos = 0
    for m in ANIM.finditer(svg):
        attr, values, kts, dur = m.group(1), m.group(2), m.group(3), float(m.group(4))
        f = piecewise(values, kts, dur)
        segs = steps(f, dur, step_for(attr, dur))
        cover = {}
        for t0, t1, v in segs: cover[v] = cover.get(v, 0) + (t1 - t0)
        base = max(cover, key=cover.get)
        cid = clock_id(dur)
        sets = ''.join("<set attributeName='%s' to='%s' begin='%s.begin+%ss' dur='%ss'/>" % (attr, _num(v), cid, _num(t0), _num(t1 - t0))
                       for t0, t1, v in segs if v != base)
        out.append(svg[pos:m.start()])
        out.append('\x00BASE:%s:%s\x00' % (attr, _num(base)) + sets)
        pos = m.end()
    out.append(svg[pos:])
    res = ''.join(out)
    # apply each base value to the element that owns the animation (the nearest preceding opening tag)
    while '\x00BASE:' in res:
        i = res.index('\x00BASE:'); j = res.index('\x00', i + 1)
        _, attr, base = res[i + 1:j].split(':')
        res = res[:i] + res[j + 1:]
        k = res.rfind('<', 0, i)
        while res[k + 1] in '/!':           # skip closing tags / comments
            k = res.rfind('<', 0, k)
        end = res.index('>', k)
        tag = res[k:end]
        if re.search(r"\s%s='[^']*'" % re.escape(attr), tag):
            tag2 = re.sub(r"(\s%s=')[^']*(')" % re.escape(attr), lambda mm: mm.group(1) + base + mm.group(2), tag, count=1)
        else:
            tag2 = tag + " %s='%s'" % (attr, base)
        res = res[:k] + tag2 + res[end:]
    clock_els = ''.join("<rect width='0' height='0'><set id='%s' attributeName='x' to='0' begin='0s;%s.end' dur='%ss'/></rect>" % (cid, cid, dur)
                        for dur, cid in clocks.items())
    res = res.replace('</svg>', clock_els + '</svg>', 1)
    return res

def encode(svg):
    return svg.replace('%', '%25').replace('<', '%3C').replace('>', '%3E').replace('#', '%23').replace('(', '%28').replace(')', '%29')

def decode(enc):
    import urllib.parse
    return urllib.parse.unquote(enc)
