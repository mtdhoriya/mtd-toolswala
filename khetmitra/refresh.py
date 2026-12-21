"""Keep the newest validated quote for each market, commodity and variety."""
from pathlib import Path
from html.parser import HTMLParser
from datetime import datetime, timedelta, timezone
from urllib.request import Request, urlopen
import json, re, time
root=Path(__file__).parent
today=datetime.now(timezone(timedelta(hours=5,minutes=30))).date()
class Cards(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts=[]
        self.skip=False
    def handle_starttag(self, tag, attrs):
        if tag in ('script','style'): self.skip=True
        if tag=='h3': self.parts.append(' ')
    def handle_endtag(self,tag):
        if tag in ('script','style'): self.skip=False
    def handle_data(self,data):
        if self.parts and not self.skip: self.parts[-1]+=data+' '
def parse(src,slug):
    cards=Cards()
    cards.feed(src)
    for raw in cards.parts:
        s=' '.join(raw.split())
        m=re.search(r'^(.{1,110}?)\s*Grade\s*:.*?Variety\s*:\s*(.{1,100}?)\s*(?:🔍|View|₹).*?Min\s*₹\s*([\d,.]+)\s*Modal\s*₹\s*([\d,.]+)\s*Max\s*₹\s*([\d,.]+)\s*(?:📍)?\s*(.{1,120}?)\s*,\s*[^,]+,\s*Gujarat.*?Arrival Date\s*:\s*(\d{2}/\d{2}/\d{4})',s,re.I)
        if not m: continue
        crop,var,low,mid,high,yard,day=m.groups()
        try:
            dt=datetime.strptime(day,'%d/%m/%Y').date()
            prices=[float(x.replace(',','')) for x in (low,mid,high)]
        except ValueError: continue
        if 0<= (today-dt).days<=14 and 0<prices[0]<=prices[1]<=prices[2]<=1000000:
            yield [crop.strip(),re.sub(r'\s+APMC$','',yard.strip(),flags=re.I),var.strip(),*prices,dt.isoformat(),slug]
def update():
    slugs=json.loads((root/'index.html').read_text().split('kinds]=',1)[1].splitlines()[0])[3]
    out=root/'prices.json'
    rows={}
    def add(r):
        key=tuple(r[:3])
        if key not in rows or r[6]>=rows[key][6]: rows[key]=r
    if out.exists():
        for r in json.loads(out.read_text()):
            if (today-datetime.fromisoformat(r[6]).date()).days<=14: add(r)
    count=0
    for slug in dict.fromkeys(slugs):
        if not re.fullmatch('[a-z-]+',slug): continue
        try:
            url='https://www.livemandirates.com/mandi-rates/gujarat/'+slug
            with urlopen(Request(url,headers={'User-Agent':'MTD-KhetiMitra/1.0 (daily Gujarat price index)'}),timeout=12) as f:
                batch=list(parse(f.read(4000000).decode('utf8','replace'),slug))
            print(slug,len(batch),flush=True)
            for row in batch: add(row)
            count+=len(batch)
        except Exception as e:
            print(slug,str(e),flush=True)
            if getattr(e,'code',0) in (403,429): break
        time.sleep(2)
    if not count: raise SystemExit('No recent valid records; keeping last good file')
    out.write_text(json.dumps(sorted(rows.values()),ensure_ascii=False,indent=None))
if __name__=='__main__': update()
