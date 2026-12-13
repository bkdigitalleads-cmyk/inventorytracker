"""
Makes "Atkinson Next Tab": Atkinson Hyperlegible Next (SIL OFL 1.1, The
Atkinson Hyperlegible Next Project Authors; no Reserved Font Name) cut
into four static weights, with its tabular figures made the default, so
every digit is the same width on screen, in text fields and in the PDF,
and a column of quantities lines up. Build 2: its zero is a plain zero
(no slash; store/plainzero.py), because in the big numbers the slashed
one read as another character.

And "Atkinson Next Code" (Regular only): the same, keeping the slashed
zero, for barcodes and SKU codes, where telling 0 from O matters most.

The families are renamed because the font is modified.

Run from the repo root:

    pip install fonttools skia-pathops
    python3 store/fonts.py

Reads store/fonts-src/AtkinsonHyperlegibleNext-VF.ttf (Google Fonts),
writes assets/fonts/AtkinsonNextTab-*.ttf and AtkinsonNextCode-Regular.ttf.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from plainzero import plain_zero

WEIGHTS = {400: "Regular", 600: "SemiBold", 700: "Bold", 800: "ExtraBold"}
FAMILY = "Atkinson Next Tab"
CODE_FAMILY = "Atkinson Next Code"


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


def tabular(wght):
    """One weight of the variable font, its tabular digits made the default."""
    f = instancer.instantiateVariableFont(TTFont("store/fonts-src/AtkinsonHyperlegibleNext-VF.ttf"), {"wght": wght})
    m = tnum_map(f)
    for table in f["cmap"].tables:
        for cp in range(0x30, 0x3A):
            g = table.cmap.get(cp)
            if g in m:
                table.cmap[cp] = m[g]
    return f


def save_as(f, family, style, wght, ps):
    for rec in list(f["name"].names):
        if rec.nameID in (1, 16):
            rec.string = family
        elif rec.nameID in (2, 17):
            rec.string = style
        elif rec.nameID == 4:
            rec.string = f"{family} {style}"
        elif rec.nameID in (3, 6):
            rec.string = ps
    f["OS/2"].usWeightClass = wght
    f.save(f"assets/fonts/{ps}.ttf")
    widths = {f["hmtx"][f.getBestCmap()[cp]][0] for cp in range(0x30, 0x3A)}
    print(ps, "digit widths", sorted(widths), "zero outlines", f["glyf"]["zero"].numberOfContours)


for wght, style in WEIGHTS.items():
    f = tabular(wght)
    # Every zero is drawn from the glyph "zero" (the tabular zero is a reference to it).
    plain_zero(f, "zero")
    save_as(f, FAMILY, style, wght, f"AtkinsonNextTab-{style}")

# Barcodes and SKU codes keep the slashed zero.
save_as(tabular(400), CODE_FAMILY, "Regular", 400, "AtkinsonNextCode-Regular")
