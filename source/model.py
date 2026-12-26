"""Shirt surface as a signed distance field -> trimmed mesh. Units: inches. y to the head, z out of the chest."""
import numpy as np, json, trimesh
from skimage import measure
def cr(ys,vs,y):
    from scipy.interpolate import PchipInterpolator
    return PchipInterpolator(ys,vs)(np.clip(y,ys[0],ys[-1]))
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def ell(p,c,r):
    q=(p-np.array(c)); r=np.array(r); k0=np.linalg.norm(q/r,axis=-1); k1=np.linalg.norm(q/(r*r),axis=-1)
    return k0*(k0-1)/np.maximum(k1,1e-6)
def cone(p,a,b,ra,rb):
    a=np.array(a,float);b=np.array(b,float);ba=b-a;t=np.clip(((p-a)@ba)/(ba@ba),0,1)
    return np.linalg.norm(p-a-t[...,None]*ba,axis=-1)-(ra+(rb-ra)*t)
ARM0,ARM1=np.array([6.9,8.6,-.5]),np.array([14.6,3.4,-1.0])
def sdf(p):
    p=p.copy(); sx=p[...,0].copy(); p[...,0]=np.abs(p[...,0]); y=p[...,1]
    ys=[-17,-12,-7,-3,1,5,8,10.5]
    a=cr(ys,[6.7,6.35,6.0,6.35,7.15,7.7,7.3,5.6],y); b=cr(ys,[4.5,4.25,4.0,4.25,4.75,4.95,4.4,3.1],y); zc=cr(ys,[0,.1,.15,.1,0,-.1,-.4,-.9],y)
    n=2.35; q=(np.abs(p[...,0]/a)**n+np.abs((p[...,2]-zc)/b)**n)**(1/n)
    d=(q-1)*np.minimum(a,b)
    d=np.maximum(d,y-10.6)
    d=smin(d,ell(p,(3.55,5.0,3.05),(4.0,3.0,2.15)),1.5)              # chest
    d=smin(d,ell(p,(7.3,8.3,-.5),(2.9,2.9,2.75)),1.6)                  # shoulder
    d=smin(d,cone(p,ARM0,ARM1,2.55,2.15),1.5)                          # upper arm
    d=smin(d,cone(p,(1.2,10.4,-1.4),(6.4,9.1,-.9),1.75,1.7),1.8)       # trapezius
    d=smin(d,cone(p,(0,9,-1.2),(0,15,-.4),2.9,2.65),1.3)               # neck
    d=smin(d,ell(p,(5.2,2.6,-2.7),(3.0,5.2,2.1)),1.6)                  # back muscle
    d=smin(d,ell(p,(3.6,6.6,-3.6),(2.7,3.1,1.35)),1.3)                 # shoulder blade
    d=d+.32*np.exp(-(p[...,0]/.75)**2)*np.exp(-((y-1)/9)**4)*(p[...,2]<0)*np.clip(-p[...,2]/3,0,1)  # spine
    d=d+.20*np.exp(-(p[...,0]/.6)**2)*np.exp(-((y-4.6)/2.6)**2)*np.clip(p[...,2]/3,0,1)
    # cloth: pulls from the armpit and loose folds at the waist (not symmetric)
    s=np.sign(sx)
    dx,dy=p[...,0]-7.0,y-4.4; r=np.hypot(dx,dy); th=np.arctan2(dy,-dx)
    d=d-.085*np.sin(th*13+s*.9+.5*np.sin(r*1.1+s))*np.exp(-((r-2.6)/1.9)**2)*np.clip(1.2-np.abs(th+.45),0,1)
    w=np.exp(-((y+8.0)/3.8)**2)
    d=d-.075*w*np.sin(y*2.1+1.1*np.sin(sx*.42+.6)+.9*np.sin(p[...,2]*.55+s*.8))*(.35+.65*np.clip(np.abs(sx)/6,0,1))
    d=d-.03*w*np.sin(y*4.3+sx*.8+p[...,2]*.7)
    return d
def grad(p,e=.02):
    g=np.stack([sdf(p+np.eye(3)[i]*e)-sdf(p-np.eye(3)[i]*e) for i in range(3)],-1); return g/np.linalg.norm(g,axis=-1,keepdims=True)
def front(x,y,side=1):
    """z of the surface seen from the front (side=1) or the back (-1)."""
    x,y=np.broadcast_arrays(np.asarray(x,float),np.asarray(y,float)); z=np.full(x.shape,9.*side)
    for _ in range(60):
        z=z-side*np.clip(sdf(np.stack([x,y,z],-1)),-.5,.9)*.8
    return z
if __name__=='__main__':
    h=.27; X=[np.arange(-15,15.01,h),np.arange(-16,15.5,h),np.arange(-8,8.01,h)]
    G=np.stack(np.meshgrid(*X,indexing='ij'),-1)
    V=np.concatenate([sdf(G[i:i+12]) for i in range(0,len(X[0]),12)])
    v,f,_,_=measure.marching_cubes(V,0,spacing=(h,)*3); v+=[X[0][0],X[1][0],X[2][0]]
    for _ in range(4): v-=sdf(v)[:,None]*grad(v)*.9
    m=trimesh.Trimesh(v,f,process=True)
    ax=(ARM1-ARM0)/np.linalg.norm(ARM1-ARM0); sl=ARM0+ax*6.6
    cuts=[('neck',np.array([0,11.75,0.]),np.array([0,-.92,-.40])),('hem',np.array([0,-14.2,0.]),np.array([0,1.,0])),
          ('sl',sl,-ax),('sr',sl*[-1,1,1],-ax*[-1,1,1])]
    loops={}
    for n,o,nn in cuts:
        nn=nn/np.linalg.norm(nn)
        c=m.triangles_center; k=np.ones(len(c),bool)
        if n[0]=='s': k=(c[:,0]*np.sign(o[0])>8.2)&(c[:,1]>-2)
        if n=='neck': k=c[:,1]>6
        a=m.submesh([np.where(k)[0]],append=True).slice_plane(o,nn); r=np.where(~k)[0]
        m=trimesh.util.concatenate([a,m.submesh([r],append=True)]) if len(r) else a
        m.merge_vertices(digits_vertex=5)
    comp=m.split(only_watertight=False); m=max(comp,key=lambda c:len(c.faces))
    if np.mean(np.sum(m.vertex_normals*grad(m.vertices),1))<0: m.invert()
    for n,o,nn in cuts:
        nn=nn/np.linalg.norm(nn); s=trimesh.Trimesh(v,f).section(plane_origin=o,plane_normal=nn)
        L=[np.asarray(e) for e in s.discrete]
        if n=='neck': c=np.array([0,11.7,0])
        elif n=='hem': c=np.array([0,-14.2,0])
        else: c=o
        loops[n]=min(L,key=lambda e:np.linalg.norm(e.mean(0)-c))
    # seams: raglan (neck to armpit), side
    def seam(o,nn,keep):
        S=trimesh.Trimesh(v,f).section(plane_origin=o,plane_normal=nn); out=[]
        for e in [S.vertices[q.points] for q in S.entities]:
            k=keep(e)
            if k.sum()<8: continue
            if not k.all(): r=np.where(~k)[0][0]; e=np.roll(e,-r,0); k=np.roll(k,-r)
            run=[]
            for pt,ok in list(zip(e,k))+[(None,False)]:
                if ok: run.append(pt)
                else:
                    if len(run)>8: out.append(np.array(run))
                    run=[]
        return out
    nk=np.array([0,-.92,-.40]);nk/=np.linalg.norm(nk)
    seams=[]
    for s in (1,-1):
        o=np.array([s*2.6,11.6,0]); d2=np.array([s*7.6,3.9,0])-o; nn=np.cross(d2,[0,0,1]); nn/=np.linalg.norm(nn)
        seams+=seam(o,nn,lambda e,s=s:(e[:,0]*s>2.2)&(((e-[0,11.75,0])@nk)>.02)&(e[:,1]>4.3))
        seams+=seam(np.array([0,0,-.6]),np.array([0,0,1.]),lambda e,s=s:(e[:,0]*s>1)&(e[:,1]<4.2)&(e[:,1]>-14.2)&(np.abs(e[:,0])<8.6))
    V3=np.asarray(m.vertices); N=grad(V3)
    ao=np.ones(len(V3)); 
    for dd,w in ((.5,.5),(1.2,.35),(2.4,.25)): ao-=w*np.clip(1-sdf(V3+N*dd)/dd,0,1)
    # outside weight of a sensor: smooth
    out=dict(nv=len(V3),nf=len(m.faces))
    import struct
    q=lambda a,lo,hi:np.round((a-lo)/(hi-lo)*65535).astype('<u2')
    lo,hi=-16.,16.
    F=np.asarray(m.faces)
    # locality for gzip
    open('site/data/shirt.bin','wb').write(struct.pack('<II',len(V3),len(F))+q(V3,lo,hi).tobytes()+np.round(N*127).astype('i1').tobytes()+np.round(np.clip(ao,0,1)*255).astype('u1').tobytes()+(b'\0'*((4-(len(V3)*10)%4)%4))+F.astype('<u4').tobytes())
    rs=lambda e,n:[[round(float(c),3) for c in pt] for pt in trimesh.path.traversal.resample_path(e,count=n)]
    # chest + back height maps under the grids
    gx=np.linspace(-4.9,4.9,50); gy=np.linspace(-1,10,56)
    hm={k:[[round(float(z),3) for z in r] for r in front(gx[None,:],gy[:,None],s)] for k,s in (('f',1),('b',-1))}
    from scipy.ndimage import gaussian_filter1d as gf
    def soft(e):
        e=trimesh.path.traversal.resample_path(e,count=160); q=gf(e,7,axis=0,mode='nearest'); q[0],q[-1]=e[0],e[-1]
        for _ in range(4): q=q-sdf(q)[:,None]*grad(q)*.8
        return q+grad(q)*.02
    seams=[soft(e) for e in seams if len(e)>12]
    json.dump(dict(loops={k:rs(e,120) for k,e in loops.items()},seams=[rs(e,60) for e in seams],h=dict(x0=-4.9,x1=4.9,nx=50,y0=-1,y1=10,ny=56,**hm)),open('site/data/shirt.json','w'))
    print(out,m.bounds,len(seams),{k:len(e) for k,e in loops.items()})
