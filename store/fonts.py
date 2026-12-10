"""
Makes "Atkinson Next Tab": Atkinson Hyperlegible Next (SIL OFL 1.1, The
Atkinson Hyperlegible Next Project Authors; no Reserved Font Name) cut
into four static weights, with its tabular figures made the default, so
every digit is the same width on screen, in text fields and in the PDF,
and a column of quantities lines up. The family is renamed because the
font is modified.

Run from the repo root:

    pip install fonttools
    python3 store/fonts.py

Reads store/fonts-src/AtkinsonHyperlegibleNext-VF.ttf (Google Fonts),
writes assets/fonts/AtkinsonNextTab-*.ttf.
"""
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

WEIGHTS = {400: "Regular", 600: "SemiBold", 700: "Bold", 800: "ExtraBold"}
FAMILY = "Atkinson Next Tab"


def tnum_map(font):
    gsub = font["GSUB"].table
    out = {}
    for fr in gsub.FeatureList.FeatureRecord:
        if fr.FeatureTag != "tnum":
            continue
        for li in fr.Feature.LookupListIndex:
            lookup = gsub.LookupList.Lookup[li]
            for st in lookup.SubTable:
                if lookup.LookupType == 7:
                    st = st.ExtSubTable
                mapping = getattr(st, "mapping", None)
                if mapping:
                    out.update(mapping)
    return out


for wght, style in WEIGHTS.items():
    vf = TTFont("store/fonts-src/AtkinsonHyperlegibleNext-VF.ttf")
    f = instancer.instantiateVariableFont(vf, {"wght": wght})
    m = tnum_map(f)
    for table in f["cmap"].tables:
        for cp in range(0x30, 0x3A):
            g = table.cmap.get(cp)
            if g in m:
                table.cmap[cp] = m[g]
    ps = f"AtkinsonNextTab-{style}"
    for rec in list(f["name"].names):
        if rec.nameID in (1, 16):
            rec.string = FAMILY
        elif rec.nameID in (2, 17):
            rec.string = style
        elif rec.nameID == 4:
            rec.string = f"{FAMILY} {style}"
        elif rec.nameID in (3, 6):
            rec.string = ps
    f["OS/2"].usWeightClass = wght
    f.save(f"assets/fonts/{ps}.ttf")
    widths = {f["hmtx"][f.getBestCmap()[cp]][0] for cp in range(0x30, 0x3A)}
    print(style, "digit widths", sorted(widths))
