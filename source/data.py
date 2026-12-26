"""Recorded sets -> one compact binary + the numbers the page quotes, with held-out calls per rep."""
"""Turns the recorded sets into site/data. Usage: python3 data.py path/to/tactile_shirt_kit"""
import sys,json,warnings; warnings.filterwarnings('ignore'); sys.path.insert(0,sys.argv[1]+'/analysis')
import numpy as np
from load import load_all
from reps import detect_reps,chest_signal,rest_levels,bottom_frame,window
import evaluate as E
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import confusion_matrix
S=[s for s in load_all()]; sets=[s for s in S if s['kind']=='set']
X,names,meta=E.build(robust=True); g=meta['_set']
RF=lambda:RandomForestClassifier(n_estimators=400,min_samples_leaf=2,random_state=0,n_jobs=4)
res={}
for task,y in (('grip',meta['_press']),('form',meta['_form'])):
    loso=E.run(X,y,g,[g==k for k in np.unique(g)],RF); m=meta['_setid']==1
    c=RF().fit(X[~m],y[~m]); ses=c.predict(X[m]); lab=E.PRESSES if task=='grip' else E.FORMS
    call=loso.copy(); call[m]=ses; res[task]=call
    v=E.vote(ses,g[m]); print(task,'loso rep',(loso==y).mean(),'session rep',(ses==y[m]).mean(),'set',np.mean([v[k]==y[g==k][0] for k in v]),v)
    print(confusion_matrix(y[m],ses,labels=lab).tolist())
P=E.PRESSES;F=E.FORMS
blob=[];ix=[];off=0; maps={}
GP={p:[] for p in P}; BU={f:[] for f in F}; swing={f:[] for f in F}
for s in sets:
    r=detect_reps(s); cr,br=rest_levels(s,r); med,drop=chest_signal(s)
    c=np.clip(cr-s['chest'],0,None); b=s['back']-br
    q=np.concatenate([np.clip(c/2.2*255,0,255).reshape(len(c),-1),np.clip(b/.2*127+128,0,255).reshape(len(c),-1)],1).round().astype('u1')
    t=((s['t']-s['t'][0])*1000).round().astype('<u2'); d=np.clip((drop+.4)/2.4*255,0,255).round().astype('u1')
    rows=np.where(g==s['name'])[0]; reps=[]
    for i,(a,e) in enumerate(r):
        k=bottom_frame(s,(a,e)); p=np.clip(cr-s['chest'][max(0,k-1):k+2].mean(0),0,None); GP[s['press']].append(p)
        wa,wb=window(s,(a,e)); BU[s['form']].append((s['back'][wa:wb]-br).max(0))
        fr=(p.sum(1)*np.arange(6)).sum()/p.sum(); lr=(p[:,:3].sum()-p[:,4:].sum())/p.sum()
        reps.append([a,e,k,round(float(fr),2),round(float(lr),2),P.index(res['grip'][rows[i]]),F.index(res['form'][rows[i]])])
    ix.append(dict(p=P.index(s['press']),f=F.index(s['form']),n=s['set_id'],off=off,len=len(c),t0=round(s['t0_ms']/60000,2),dur=round(float(s['t'][-1]-s['t'][0]),1),reps=reps))
    raw=t.tobytes()+d.tobytes()+q.tobytes(); raw+=b'\0'*(len(raw)%2); blob.append(raw); off+=len(raw)
open('site/data/sets.bin','wb').write(b''.join(blob))
al=np.concatenate([s['chest'].ravel() for s in sets]);print('v range',np.percentile(al,[.1,1,50,99,99.9]))
i=X[:,names.index('chest_abs_lr')]; w=X[:,names.index('chest_lr_swing')]
print({f:(round(i[meta['_form']==f].mean(),3),round(w[meta['_form']==f].mean(),3)) for f in F})
r3=lambda a:np.round(a,3).tolist()
json.dump(dict(sets=ix,grip=[r3(np.mean(GP[p],0)) for p in P],unload=[r3(np.mean(BU[f],0)) for f in F]),open('site/data/sets.json','w'),separators=(',',':'))
print(off,[np.mean(BU[f],0).mean(1).round(3).tolist() for f in F]); print(np.round([np.mean(GP[p],0).mean(1) for p in P],2))
# a real cell during a rep, for the divider page
s=[z for z in sets if z['name']=='DYLAN_close_good_set2' or (z['press']=='close' and z['form']=='good' and z['set_id']==2)][0]
r=detect_reps(s); k=bottom_frame(s,r[2]); c=s['chest'][k]; j=np.unravel_index(np.argmin(c),c.shape); print(j,s['chest'][:,j[0],j[1]].max(),c.min()); 
print(sum(len(z['t']) for z in sets), max(z['t'][-1] for z in sets), min(z['t0_ms'] for z in S)/6e4,max(z['t0_ms']/6e4 for z in S))
print([ (z['name'],len(detect_reps(z))) for z in sets if len(detect_reps(z))!=5])
