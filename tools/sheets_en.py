"""한글 연습지 9장에서 글자만 영어로 바꿔 en/files/brain-draw/ 에 넣는다.
그림과 번호는 건드리지 않는다. 쓰는 법: python3 tools/sheets_en.py  (Pillow, Carlito 글꼴)
좌표는 원본(3508x2480)의 절반 크기 기준이다."""
import pathlib, sys
from PIL import Image, ImageDraw, ImageFont
ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, DST = ROOT/'files/brain-draw', ROOT/'en/files/brain-draw'
FD = '/usr/share/fonts/truetype/crosextra/Carlito-%s.ttf'
INK, GREY, BLUE = (26,26,26), (107,101,88), (28,52,148)
def font(size, bold=False): return ImageFont.truetype(FD % ('Bold' if bold else 'Regular'), int(size*2))
class Sheet:
    def __init__(s, name):
        s.name=name; s.im=Image.open(SRC/f'{name}.png').convert('RGB'); s.d=ImageDraw.Draw(s.im)
    def wipe(s, x0,y0,x1,y1): s.d.rectangle([x0*2,y0*2,x1*2,y1*2], fill=(255,255,255))
    def put(s, x, y, text, size=21, bold=False, col=GREY, anchor='lm', maxw=None):
        """y는 글줄의 가운데. maxw를 넘으면 멈춘다."""
        f=font(size,bold); w=s.d.textlength(text,font=f)/2
        if maxw and w>maxw: sys.exit(f'{s.name}: 너무 길다 ({w:.0f}>{maxw}) {text}')
        s.d.text((x*2,y*2), text, font=f, fill=col, anchor=anchor)
    def para(s, x, y, text, width, size=23, lead=31, lines=3):
        f=font(size); out=['']
        for w in text.split():
            t=(out[-1]+' '+w).strip()
            if s.d.textlength(t,font=f)/2>width: out.append(w)
            else: out[-1]=t
        if len(out)>lines: sys.exit(f'{s.name}: 줄이 많다 {text}')
        for i,t in enumerate(out): s.put(x,y+i*lead,t,size,col=INK)
    def title(s, text, sub=None, right=1700):
        s.wipe(50,38,right,118); s.put(60,62,text,34,True,INK,maxw=right-60)
        if sub: s.put(60,101,sub,21.5,maxw=1640)
    def foot(s): 
        s.wipe(1190,1178,1700,1210); s.put(1694,1194,'A diagram for memorising. Box sizes and gaps are not real measurements.',19.5,anchor='rm')
    def save(s): DST.mkdir(parents=True,exist_ok=True); s.im.save(DST/f'{s.name}.png',optimize=True)
T='Draw the brain by hand · '

s=Sheet('1-first-sheet-finished'); s.title(T+'First sheet, finished'); s.foot(); s.save()

s=Sheet('2-first-sheet-steps')
s.title(T+'First sheet, step by step','For each box, draw the front face and then the depth lines at once. Every depth line has the same slope: 3 to the right, 4 up.')
for (x,y,t) in [(57,174,'1  Thalamus, Midbrain, Pons, Medulla (film 1)'),(612,174,'2  Spinal cord, Cerebellum (film 1)'),
  (1167,174,'3  EC·PHC, Hippocampus, Amygdala, Hypothalamus (film 2)'),(57,644,'4  ACC and PCC, RSC, Corpus callosum (film 2)'),
  (612,644,'5  Frontal, Parietal · Occipital (film 3)'),(1167,644,'6  ATL, NAc (film 3)')]:
    s.wipe(x-4,y-20,x+536,y+20); s.put(x,y,t,21.5,True,INK,maxw=531)
s.foot(); s.save()

s=Sheet('3-first-sheet-blank'); s.title(T+'First sheet, blank labels','The numbers follow the drawing order.'); s.foot(); s.save()

s=Sheet('4-second-sheet-finished')
s.title(T+'Second sheet, finished','One side of a cut, seen from above. Draw in this order: Internal capsule, Caudate, Thalamus, Putamen, GP.')
s.wipe(840,190,915,222); s.put(877,206,'Lateral',22,anchor='mm')
s.wipe(175,645,215,680); s.put(195,663,'Front',22,anchor='mm')
s.wipe(1540,645,1580,680); s.put(1559,663,'Back',22,anchor='mm')
s.wipe(218,1095,350,1124); s.put(224,1109,'Midline of the brain',22)
s.foot(); s.save()

s=Sheet('5-second-sheet-blank'); s.title(T+'Second sheet, blank labels','The numbers follow the drawing order.')
s.wipe(1080,272,1150,304); s.put(1115,288,'Lateral',22,anchor='mm')
s.wipe(500,666,540,702); s.put(520,684,'Front',22,anchor='mm')
s.wipe(1690,666,1730,702); s.put(1709,684,'Back',22,anchor='mm')
s.wipe(543,1060,675,1090); s.put(549,1074,'Midline of the brain',22)
s.foot(); s.save()

s=Sheet('6-test-front')
s.title(T+'Blank test sheet (front)','Set a timer for 2 minutes.   0:00 column, 6 boxes   0:40 ring, 8 boxes   1:20 outer plates and the other boxes, 4   1:50 count them. Write the names after you finish drawing.',1300)
s.wipe(1340,40,1640,80); s.put(1355,60,'Date',21); s.put(1607,60,'Boxes right',21,anchor='rm')
s.wipe(70,145,110,182); s.put(80,164,'Front',22)
s.wipe(1640,145,1684,182); s.put(1674,164,'Back',22,anchor='rm')
s.wipe(50,1178,560,1210); s.put(60,1194,'The timing is only a suggestion. You can draw without a timer at first.',19.5)
s.save()

s=Sheet('7-test-back'); s.title(T+'Blank test sheet (back, checklist)')
L=['A flat plate, a little above the middle of the page','Below the Thalamus, with a small gap','Right under the Midbrain. It bulges forward a little','Right under the Pons',
 'Long and narrow, down from the Medulla','Behind the Pons and Medulla','Runs across the brainstem and covers it, at the height of the Pons','Right above the strip (EC · PHC)','Right in front of the Hippocampus']
R=['Right under the Thalamus','A long plate above the Thalamus, at the front','Continues behind the ACC','Down from the back end of the PCC','A long thin plate right under ACC and PCC',
 'The outermost layer at the front. It runs forward, then turns down','The outermost layer at the back. Its end turns down','The lowest part at the front, ahead of the Amygdala','A small box in front of the Thalamus']
for x,col in ((110,L),(940,R)):
    for i,t in enumerate(col):
        y=168+75*i; s.wipe(x-6,y-15,x+690,y+18); s.put(x,y,t,22,maxw=690)
s.wipe(50,832,700,876); s.put(60,853,'When you have finished, check five things',26,True,INK)
for i,t in enumerate(['The brainstem sits a little behind, below the Thalamus.','The strip passes over the brainstem. No hidden lines are left.','The Corpus callosum is right under ACC and PCC.','The Cerebellum is behind the Pons and Medulla.','All depth lines have the same slope.']):
    y=901+45*i; s.wipe(94,y-20,700,y+20); s.put(100,y,t,23,col=INK)
s.foot(); s.save()

CARDS=['Feeling is normal, but the face, arm and leg on the opposite side all went weak at once. The blocked spot is very small.',
 'They recognise the buildings, but do not know which way to go from there.',
 'Fully aware, but the whole body and face are still. They answer by moving their eyes up and down.',
 'They see the object, but the hand misses it and does not turn to match it.',
 'Strength is gone on the injured side. Pain and temperature are gone on the opposite side.',
 'They remember the country lane, but see the sheep in the field and ask what those are.',
 'New experiences do not stay. The rest of their thinking is as before.',
 'The strength is there, but a fast reach overshoots the target and a slow one falls short.',
 'They know whose face it is, but cannot easily read that the face is afraid.',
 'Intelligence is fine, but real-life decisions keep falling apart. They follow only the gain in front of them.',
 'They cannot hold on to being awake. The cells that make orexin were greatly reduced.',
 'Movement has become slow. By calculation, about half of the cells that make dopamine were already gone when symptoms began.']
ANS=[('Internal capsule','Film 3, Internal capsule'),('RSC','Film 2, RSC'),('Pons (front part, both sides)','Film 1, Pons'),('Parietal cortex','Film 3, Parietal cortex and Occipital cortex'),
 ('Spinal cord (one half)','Film 1, Spinal cord'),('ATL','Film 3, ATL'),('Hippocampus','Film 2, Hippocampus'),('Cerebellum','Film 1, Cerebellum'),('Amygdala (both sides)','Film 2, Amygdala'),
 ('vmPFC (Frontal cortex)','Film 3, Frontal cortex'),('Hypothalamus','Film 2, Hypothalamus and Mammillary body'),('Midbrain (SN)','Film 1, Midbrain')]
for name,tt in (('8-patient-cards-questions','Patient cards, questions'),('9-patient-cards-answers','Patient cards, answers')):
    s=Sheet(name); s.title(T+tt,'Read the text and name the box. These shorten stories told in the films. They are not for diagnosis.')
    for i,t in enumerate(CARDS):
        x,y=60+552*(i%3),141+257*(i//3)
        s.wipe(x+58,y+12,x+520,y+152); s.para(x+62,y+32,t,440)
        if name[0]=='8': s.wipe(x+14,y+190,x+62,y+222); s.put(x+20,y+205,'Box',21)
        else:
            s.wipe(x+58,y+158,x+520,y+228); s.put(x+62,y+178,ANS[i][0],27,True,BLUE); s.put(x+62,y+211,ANS[i][1],20,maxw=450)
    s.save()
print('영어 연습지 9장:', DST)
