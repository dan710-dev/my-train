import csv,json,sys,datetime,os
src=sys.argv[1]; out=sys.argv[2]
R=lambda f:list(csv.DictReader(open(os.path.join(src,f),encoding='utf-8-sig')))
routes={r['route_id']:r for r in R('routes.txt')}
stops={s['stop_id']:s for s in R('stops.txt')}
trips={t['trip_id']:t for t in R('trips.txt')}
st={}
for r in R('stop_times.txt'):
    st.setdefault(r['trip_id'],[]).append(r)
SEC={'38187','38174'}; PENN='105'
def sec(h):
    h,m,s=map(int,h.split(':'));return h*3600+m*60+s
keep=[]
for tid,rows in st.items():
    t=trips[tid]; ids={r['stop_id'] for r in rows}
    if t['route_id']=='10' or (PENN in ids and ids&SEC):
        keep.append(tid)
cal={}
for c in R('calendar_dates.txt'):
    if c['exception_type']=='1': cal.setdefault(c['service_id'],[]).append(c['date'])
alld=sorted({d for v in cal.values() for d in v})
base=datetime.date(int(alld[0][:4]),int(alld[0][4:6]),int(alld[0][6:]))
def off(d): return (datetime.date(int(d[:4]),int(d[4:6]),int(d[6:]))-base).days
def nm(s):
    n=stops[s]['stop_name'].title().replace('Jct.','Jct').replace('Ave.','Ave')
    if s in SEC: return 'Secaucus Jct'
    if s==PENN: return 'New York Penn'
    n=n.replace('Transit Center','').replace('Railroad Station','').replace('Penn Station','Penn').replace(' Station','').strip()
    return {'Msu':'MSU','Edison':'Edison'}.get(n,n)
used={};stopl=[]
def sid(s):
    k='SEC' if s in SEC else s
    if k not in used:
        used[k]=len(stopl); x=stops[s]; stopl.append([nm(s),round(float(x['stop_lat']),5),round(float(x['stop_lon']),5)])
    return used[k]
pats={};patl=[];svcs={};svcl=[];rts={};rtl=[];tl=[]
for tid in keep:
    t=trips[tid]; rows=sorted(st[tid],key=lambda r:int(r['stop_sequence']))
    seq=tuple(sid(r['stop_id']) for r in rows)
    if seq not in pats: pats[seq]=len(patl); patl.append(list(seq))
    sv=t['service_id']
    if sv not in svcs: svcs[sv]=len(svcl); svcl.append(sorted(off(d) for d in cal.get(sv,[])))
    rid=t['route_id']
    if rid not in rts: rts[rid]=len(rtl); r=routes[rid]; rtl.append([r['route_long_name'],'#'+r['route_color']])
    t0=sec(rows[0]['departure_time'])
    tl.append([pats[seq],svcs[sv],rts[rid],t['block_id'],t0//60]+[ (sec(r['departure_time'])-t0)//60 for r in rows])
tl.sort(key=lambda x:x[4])
data={'v':1,'base':base.isoformat(),'end':alld[-1],'built':datetime.date.today().isoformat(),'stops':stopl,'routes':rtl,'pats':patl,'svc':svcl,'trips':tl}
json.dump(data,open(out,'w'),separators=(',',':'))
print(len(keep),'trips',len(patl),'patterns',len(svcl),'services',os.path.getsize(out),'bytes', base, alld[-1])
