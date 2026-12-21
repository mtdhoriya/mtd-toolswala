"""Collect Gujarat reported modal rates from the public Agmarknet dashboard."""
from pathlib import Path
from datetime import datetime, timedelta, timezone
from urllib.request import Request, urlopen
import json, time
root=Path(__file__).parent
today=datetime.now(timezone(timedelta(hours=5,minutes=30))).date()
def api(path,body=None):
    req=Request('https://api.agmarknet.gov.in/v1/'+path,data=json.dumps(body).encode() if body else None,headers={'Content-Type':'application/json','Accept':'application/json','User-Agent':'MTD-KhetiMitra/1.0'})
    with urlopen(req,timeout=40) as f: return json.load(f)
def collect():
    masters=api('daily-price-arrival/filters')
    masters=masters.get('data',masters)
    print('filters',list(masters)[:20],flush=True)
    states=masters['state_data']
    print('state fields',list(states[0]),flush=True)
    state=next(x for x in states if 'gujarat' in str(x).lower())
    sid=state.get('state_id') or state.get('id')
    assert sid
    print('Gujarat',sid,flush=True)
    commodities=masters['cmdt_data']
    print('commodity',commodities[0],flush=True)
    ids=[r.get('cmdt_id') or r.get('id') for r in commodities]
    assert all(ids)
    for age in range(3):
        day=(today-timedelta(days=age)).isoformat()
        for page in range(1,16):
            time.sleep(3)
            obj=api('dashboard-data/',dict(dashboard='market_details_sp',date=day,commodity=ids,state=[sid],limit=500,page=page,format='json'))
            data=obj.get('data') or {}
            records=data.get('records',[])
            print(day,page,len(records),str(records[:1])[:850],str(obj.get('message',''))[:120],flush=True)
            for r in records:
                if 'gujarat' not in str(r.get('state') or r.get('state_name')).lower(): continue
                if 'non' in str(r.get('status')).lower(): continue
                crop=r.get('cmdt_name') or r.get('commodity') or r.get('commodity_name') or r.get('cmdt')
                market=r.get('mkt_name') or r.get('market')
                try: price=float(str(r.get('modal_price_wt') or r.get('modal_price')).replace(',',''))
                except ValueError: continue
                if not (0<price<=1000000 and crop and market): continue
                yield [str(crop),str(market).removesuffix(' APMC'),'યાર્ડનો પ્રચલિત ભાવ',None,price,None,day,'agmarknet']
            if page>=int((obj.get('pagination') or {}).get('total_pages') or 1): break
out=root/'prices.json'
rows={}
if out.exists():
    for a in json.loads(out.read_text()):
        if (today-datetime.fromisoformat(a[6]).date()).days<=14: rows[tuple(a[:3])]=a
count=0
for a in collect():
    k=tuple(a[:3])
    if k not in rows or a[6]>=rows[k][6]: rows[k]=a
    count+=1
if not count: raise SystemExit('No valid Gujarat prices')
print('Valid Gujarat records',count)
out.write_text(json.dumps(sorted(rows.values()),ensure_ascii=False))
