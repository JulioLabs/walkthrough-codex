#!/usr/bin/env python3
"""Generate the demo presentation: demo/presentations/crumb-and-co-q3-plan.pptx

A short, fictional pitch deck with a few deliberate problems for a walkthrough
to find: an overloaded slide, an inconsistent font, a typo, and a chart slide
with no takeaway.

    python3 -m venv .venv && .venv/bin/pip install python-pptx
    .venv/bin/python demo/scripts/make_deck.py
"""
from pathlib import Path

from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE
from pptx.util import Inches, Pt

OUT = Path(__file__).resolve().parents[1] / "presentations" / "crumb-and-co-q3-plan.pptx"
INK = RGBColor(0x2B, 0x21, 0x18)
CRUST = RGBColor(0xC8, 0x74, 0x2F)
CREAM = RGBColor(0xFB, 0xF6, 0xEE)

prs = Presentation()
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
BLANK = prs.slide_layouts[6]


def slide(bg=CREAM):
    s = prs.slides.add_slide(BLANK)
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = bg
    return s


def text(s, x, y, w, h, body, size=24, bold=False, color=INK, font="Georgia"):
    box = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    for i, line in enumerate(body if isinstance(body, list) else [body]):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = line
        p.font.size, p.font.bold, p.font.color.rgb, p.font.name = Pt(size), bold, color, font
        p.space_after = Pt(size * 0.4)
    return box


# 1. Title
s = slide(INK)
text(s, 0.9, 2.3, 11, 1.4, "Crumb & Co.", 66, True, CREAM)
text(s, 0.9, 3.7, 11, 1, "Q3 plan: from one shop to pre-orders and wholesale", 28, False, RGBColor(0xF3, 0xC9, 0x8B))
text(s, 0.9, 6.4, 11, 0.5, "A fictional bakery, created for the Walkthrough demo", 14, False, RGBColor(0xB9, 0xAA, 0x98))

# 2. Where we are (clean)
s = slide()
text(s, 0.9, 0.6, 11, 1, "Where we are", 44, True)
text(s, 0.9, 1.9, 11, 4, [
    "• ~420 customers a week, 60% on Saturdays",
    "• Sell-out by 11am most weekends",
    "• 18% of bread donated at closing",
    "• No way to order ahead",
], 28)

# 3. Overloaded slide (deliberately too dense)
s = slide()
text(s, 0.9, 0.5, 11, 1, "Strategy", 44, True)
text(s, 0.9, 1.5, 11.6, 5.6, [
    "Launch online pre-orders for Saturday collection with a 9pm Friday cut-off and Stripe payments, "
    "integrate with the existing till, add SMS reminders, and offer a 10% loyalty discount after five orders.",
    "Start wholesale to three cafés on Station Road with a fixed weekly order, invoiced monthly, delivered by "
    "bike before 7am, priced at 35% below retail with a minimum order of 20 loaves.",
    "Hire a part-time baker for Friday nights, extend opening to 3pm on Saturdays, reduce waste below 8% using "
    "the pre-order data, and run the monthly bread class twice a month from October.",
], 17)

# 4. Inconsistent font + typo
s = slide()
text(s, 0.9, 0.6, 11, 1, "Pre-orders: how it works", 44, True, font="Arial")
text(s, 0.9, 1.9, 11, 4, [
    "1. Customers order online untill 9pm Friday",
    "2. We bake to the order count",
    "3. Collection 7–10am Saturday, no queue",
], 28, font="Arial")

# 5. Chart with no takeaway
s = slide()
text(s, 0.9, 0.5, 11, 1, "Sales", 44, True)
data = CategoryChartData()
data.categories = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]
data.add_series("Bread", (3.1, 3.0, 3.4, 3.6, 3.9, 4.4))
data.add_series("Pastry", (2.2, 2.1, 2.5, 2.4, 2.9, 3.3))
data.add_series("Cakes", (0.9, 0.8, 1.0, 1.1, 1.0, 1.2))
chart = s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(0.9), Inches(1.6), Inches(11.5), Inches(5.4), data).chart
chart.has_legend = True

# 6. Ask
s = slide(INK)
text(s, 0.9, 2.2, 11, 1.2, "The ask", 54, True, CREAM)
text(s, 0.9, 3.5, 11, 2, ["£12k for the ordering system, a second oven deposit and 3 months of Friday-night hours."], 28, False, RGBColor(0xF3, 0xC9, 0x8B))

cp = prs.core_properties
cp.title = "Crumb & Co. — Q3 plan (Walkthrough demo)"
cp.author = cp.last_modified_by = "PresenceWave team"
cp.comments = "Fictional sample deck for the Walkthrough demo: https://github.com/JulioLabs/walkthrough-codex"
cp.revision = 1

OUT.parent.mkdir(parents=True, exist_ok=True)
prs.save(OUT)
print(OUT)
