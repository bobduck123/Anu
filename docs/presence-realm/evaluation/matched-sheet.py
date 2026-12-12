"""Render a compact labelled contact sheet from matched browser evidence."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import sys

here=Path(__file__).resolve().parent
candidate=here/sys.argv[1]
baseline=here/"baseline-build/venues/doltone-hyde-park/evidence/benchmark/frozen"
views=[
    ("02-long-axis","Daylight, axial view"),
    ("04-bridal-table-florals","Bridal table"),
    ("05-table-setting-closeup","Guest table, evening"),
    ("06-chandelier-closeup","Chandelier detail"),
    ("08-evening-dinner","Evening, axial view"),
]
width,height=640,400
board=Image.new("RGB",(width*2,44+len(views)*(height+29)),"#181a18")
draw=ImageDraw.Draw(board)
font=ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf",18)
draw.text((12,8),"Doltone pilot baseline",font=font,fill="white")
draw.text((width+12,8),sys.argv[2] if len(sys.argv)>2 else candidate.name,font=font,fill="white")
for i,(view,label) in enumerate(views):
    top=44+i*(height+29)
    draw.text((12,top),label,font=font,fill="#ebdfca")
    for j,source in enumerate([baseline,candidate/"screens"]):
        with Image.open(source/(view+".jpg")) as frame:
            if frame.size!=(1600,1000):
                raise ValueError(f"Unexpected resolution at {view}: {frame.size}")
            board.paste(frame.resize((width,height),Image.Resampling.LANCZOS),(j*width,top+29))
board.save(candidate/"matched-views.jpg",quality=91)
