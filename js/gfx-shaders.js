// ─── VOID RUNNER — SHADERY ──────────────────────────────────────────────────
// Šest technik vzhledu: procedurální šum, normálové mapy, mapa drsnosti,
// odrazy žhavého disku na kovu, prosvítání (SSS) krystalů a volumetrická mlha.

const Shaders = (() => {
  const HEAD = `#version 300 es
precision highp float; precision highp sampler2DArray;
`;

  const QUAD_VS = HEAD + `
out vec2 uv;
void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); uv=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;

  // ── Procedurální textury (dlaždicové) ─────────────────────────────────────
  // Vrstva 0 = pláty trupu, 1 = kámen: rg normála, b výška, a drsnost
  // Vrstva 2 = šumy pro mlhu a malbu: r fbm, g jiný fbm, b tahy štětce, a jemné zrno
  const TEX_FS = HEAD + `
in vec2 uv; out vec4 o; uniform int uLayer;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p,vec2 per){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h1(mod(i,per)),h1(mod(i+vec2(1,0),per)),f.x),mix(h1(mod(i+vec2(0,1),per)),h1(mod(i+vec2(1,1),per)),f.x),f.y); }
float fbm(vec2 p,float per,int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*vn(p,vec2(per)); p=p*2.; per*=2.; a*=.5; } return s; }
float hull(vec2 p){
  float h=1.;
  for(int i=0;i<3;i++){ float s=i==0?3.:i==1?6.:12.; vec2 g=p*s; vec2 id=mod(floor(g),s); float r=h1(id+float(i)*17.3);
    vec2 k=vec2(1.); if(r>.62) k.x=2.; else if(r<.3) k.y=2.;
    vec2 f=fract(g*k); vec2 e2=min(f,1.-f)/k; float e=min(e2.x,e2.y);
    float on=i==0?1.:step(.45,h1(id+3.1+float(i)));
    h-=on*(1.-smoothstep(.012*s*.33,.03*s*.33,e))*(i==0?.6:.34);
    h+=on*(r-.5)*(i==0?.16:.1); }
  vec2 rv=fract(p*24.)-.5; h+=(1.-smoothstep(.1,.2,length(rv)))*step(.82,h1(mod(floor(p*24.),24.)))*.22;
  h+=(vn(p*vec2(64.,8.),vec2(64.,8.))-.5)*.05;
  return h*.6;
}
float rock(vec2 p){
  float r=0.,a=.5,per=4.; vec2 q=p*4.;
  for(int i=0;i<5;i++){ r+=a*(1.-abs(2.*vn(q,vec2(per))-1.)); q*=2.; per*=2.; a*=.5; }
  float c=0.;
  for(int l=0;l<2;l++){ float s=l==0?5.:11.; vec2 g=p*s,i=floor(g),f=fract(g);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 n=vec2(x,y),id=mod(i+n,s); vec2 k=n+vec2(h1(id+7.),h1(id+13.))-f;
      float rr=.18+.3*h1(id+21.),d=length(k)/rr; if(h1(id+31.)>.5) c+=(smoothstep(1.,.7,d)*-.5+smoothstep(.75,.95,d)*smoothstep(1.35,.95,d)*.32)*(l==0?1.:.6); } }
  return clamp(r*.75+c*.42,0.,1.);
}
float H(vec2 p){ return uLayer==0?hull(p):rock(p); }
void main(){
  if(uLayer==2){
    vec2 w=vec2(fbm(uv*3.+9.,3.,4),fbm(uv*3.+4.,3.,4));
    float a=fbm(uv*4.+floor(w*0.)+w*1.0,4.,6);
    float b=fbm(uv*6.+13.,6.,5);
    float s=0.; for(int i=0;i<3;i++){ float f=float(i); float t=vn(uv*vec2(6.+f*5.,46.+f*30.)+f*5.,vec2(6.+f*5.,46.+f*30.)); s+=t*(.5-.12*f); }
    o=vec4(a,b,clamp(s*1.05,0.,1.),h1(uv*917.)); return; }
  float e=1./512.,h=H(uv);
  vec2 g=vec2(H(uv+vec2(e,0.))-H(uv-vec2(e,0.)),H(uv+vec2(0.,e))-H(uv-vec2(0.,e)))*(uLayer==0?5.:3.6);
  float rough=uLayer==0?clamp(.42+(fbm(uv*8.,8.,4)-.45)*.9+(.6-h)*.5,.15,1.):clamp(.75+(.5-h)*.4,.4,1.);
  o=vec4(clamp(-g*.5+.5,0.,1.),h,rough);
}`;

  // ── Pozadí: černá díra s ohybem světla, disk a mlhovina ───────────────────
  const BG_FS = HEAD + `
in vec2 uv; out vec4 o;
uniform sampler2DArray uT; uniform vec2 uRes; uniform vec4 uBH; uniform float uTime,uScroll,uBoss,uSteps;
uniform vec3 uC0,uC1,uC2; uniform float uDisk,uSpin,uSph; uniform mat3 uO; uniform vec2 uOff;
// Beztíže: směr pohledu do hvězdné koule a jeho stěna krychle
vec3 ray(vec2 px){ return uO*normalize(vec3((px-uRes*.5)/(uRes.y*.9),1.)); }
vec4 tn(vec2 p){ return texture(uT,vec3(p,2.)); }
vec3 disk(vec3 p,float r,out float a){
  float x=(r-2.7)/5.6; float edge=smoothstep(0.,.05,x)*smoothstep(1.,.35,x);
  float an=atan(p.z,p.x)/6.28318;
  float T=uTime*.05, f1=fract(T), f2=fract(T+.5), w=abs(f1*2.-1.), sp=4.2/pow(r,1.5);
  float n1=tn(vec2(an*2.+f1*sp*2.,r*.16)).r*.6+tn(vec2(an*5.+f1*sp*5.,r*.42)).b*.55;
  float n2=tn(vec2(an*2.+f2*sp*2.+.37,r*.16)).r*.6+tn(vec2(an*5.+f2*sp*5.+.61,r*.42)).b*.55;
  float n=mix(n1,n2,w);
  float hot=pow(2.9/r,1.7);
  float dop=1.+.55*p.x/r;
  n=smoothstep(.34,.74,n); float i=edge*(.06+n*1.05)*(.16+.95*hot)*dop;
  a=clamp(edge*(.35+n*.6),0.,.92);
  vec3 c=mix(vec3(.85,.22,.1),vec3(1.,.55,.2),smoothstep(.05,.5,i)); c=mix(c,vec3(1.,.86,.62),smoothstep(.6,1.5,i));
  return c*i*1.25;
}
vec3 nebula(vec2 m,vec2 nf,float sc,float lit){
  vec2 wv=vec2(tn(m*.35+vec2(0.,-sc*.4)).g,tn(m*.35+.5+vec2(0.,-sc*.4)).g)-.45;
  float a=tn(m*.42+wv*.35+vec2(.1,-sc)).r, b=tn((m+nf)*.95+wv*.5+vec2(.7,-sc*1.6)).g;
  float br=tn(m*vec2(1.1,1.1)+wv*1.2).b;
  float d=smoothstep(.34,.72,a*.75+b*.32+(br-.5)*.16);
  vec3 neb=mix(uC0,uC1,d); neb=mix(neb,uC2,smoothstep(.6,1.,d)*lit*.8);
  neb*=.3+.75*d; neb+=uC2*lit*(.1+d*.9)*.42;
  // Temné prachové pásy dávají hloubku
  neb*=mix(1.,.32,smoothstep(.5,.68,tn((m+nf)*.6+wv*.6+vec2(.3,-sc*2.2)).r));
  return neb;
}
void main(){
  vec2 px=vec2(uv.x,1.-uv.y)*uRes; vec2 p=(px-uBH.xy)/uBH.z; p=vec2(p.x*cos(uSpin)+p.y*sin(uSpin),p.y*cos(uSpin)-p.x*sin(uSpin));
  float R=length(p); vec3 col=vec3(0.); float tr=1.; vec2 def=vec2(0.);
  if(R<11.5 && uBH.w>.001){
    float ti=.24,ct=cos(ti),st=sin(ti),ro=.32,cr=cos(ro),sr=sin(ro);
    vec2 q=mat2(cr,-sr,sr,cr)*p;
    vec3 P=vec3(q.x,q.y*ct+12.*st,q.y*st-12.*ct), D=normalize(vec3(0.,-st,ct));
    P=vec3(q.x,0.,0.)+vec3(0.,ct,st)*q.y-D*12.;
    vec3 h=cross(P,D); float h2=dot(h,h); vec3 D0=D; int N=int(uSteps);
    for(int i=0;i<90;i++){ if(i>=N) break;
      float r=length(P); if(r<1.02){ tr=0.; break; } if(r>13.&&dot(P,D)>0.) break;
      float dt=clamp((r-.8)*.17*70./uSteps,.03,1.4);
      vec3 P0=P; D+=-1.5*h2*P/pow(r,5.)*dt; P+=D*dt;
      if(P0.y*P.y<0.){ vec3 c=mix(P0,P,P0.y/(P0.y-P.y)); float rr=length(c.xz);
        if(rr>2.7&&rr<8.3){ float a; vec3 e=disk(c,rr,a); col+=tr*e; tr*=1.-a*.75; } } }
    def=(normalize(D)-D0).xy*3.;
    float fo=smoothstep(11.5,9.,R); col*=fo*uBH.w*uDisk; tr=mix(1.,tr,fo*uBH.w);
    def*=fo;
  }
  // Mlhovina — dvě měřítka šumu, zkroucená tahy štětce, ať působí malovaně
  vec2 m=(px+def*uBH.z*.6+uOff*.05)/uRes.y; float sc=uScroll; vec2 nf=uOff*.06/uRes.y;   // uOff = kam loď odletěla; bližší vrstva ujíždí rychleji
  float lit=exp(-R*.2)*uBH.w; vec3 neb=nebula(m,nf,sc,lit);
  if(uSph>0.){ vec3 D=ray(px),w=pow(abs(D),vec3(5.)); w/=w.x+w.y+w.z; vec2 l=def*uBH.z*.6/uRes.y; vec3 n=vec3(0.);
    if(w.x>.03) n+=w.x*nebula(D.yz*1.1+l+3.7,vec2(0.),0.,lit); if(w.y>.03) n+=w.y*nebula(D.zx*1.1+l+1.3,vec2(0.),0.,lit); if(w.z>.03) n+=w.z*nebula(D.xy*1.1+l,vec2(0.),0.,lit);
    float bd=dot(D,normalize(vec3(.35,.8,.45))), bn=exp(-bd*bd*14.), dk=tn(D.xy*1.7+D.z*.9).r;   // mléčná dráha: podle ní je vidět, jak se obloha překlápí
    n=n*(.7+1.1*bn)+mix(vec3(.20,.30,.36),vec3(.62,.44,.27),smoothstep(-.9,.9,D.x+D.z))*bn*(.10+.55*smoothstep(.35,.75,dk));
    neb=mix(neb,n,uSph); }
  if(uBoss>0.){ vec2 k=(px-uRes*vec2(.5,.4))/uRes.y; float rr=length(k)+.02, an=atan(k.y,k.x)/6.28318;
    float v=tn(vec2(an*2.+uTime*.012+rr*.5,.16/rr+uTime*.045)).r*.65+tn(vec2(an*4.-uTime*.01,.3/rr+uTime*.08)).b*.4;
    vec3 tun=mix(uC0*.6,mix(uC1,uC2,smoothstep(.4,.9,rr)),smoothstep(.42,.72,v))*(.25+rr*1.1);
    neb=mix(neb,tun,uBoss*.8); }
  o=vec4(col+neb*tr,tr);
}`;

  // Zvětšené pozadí + ostré hvězdy do hlavní scény
  const SKY_FS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uBG; uniform vec2 uRes; uniform float uScroll,uTime,uWarp,uMute,uSph,uGloom; uniform mat3 uO; uniform vec2 uOff; uniform vec4 uTone;
// Beztíže: směr pohledu do hvězdné koule a jeho stěna krychle
vec3 ray(vec2 px){ return uO*normalize(vec3((px-uRes*.5)/(uRes.y*.9),1.)); }
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec4 b=texture(uBG,uv); vec2 px=vec2(uv.x,1.-uv.y)*uRes; vec3 s=vec3(0.);
  for(int l=0;l<3;l++){ float f=float(l),g=52.+f*34.; vec2 p=px+uOff*(.1+f*.14); p.y-=uScroll*(700.+f*900.); vec2 id=floor(p/g),c=fract(p/g)-.5;
    float r=h1(id+f*31.7); vec2 of=(vec2(h1(id+5.3),h1(id+8.9))-.5)*.7; vec2 d=(c-of)*g; d.y/=1.+uWarp*f*f*2.;
    float sz=.5+r*r*1.0; float i=smoothstep(sz+.7,sz-.4,length(d))*step(.55,r)*(.55+.45*sin(uTime*2.+r*90.));
    s+=mix(vec3(.62,.82,1.),vec3(1.,.8,.58),h1(id+2.2))*i*(.25+r*.75); }
  if(uSph>0.){ vec3 q=ray(vec2(uv.x,1.-uv.y)*uRes),a=abs(q),z=vec3(0.); float k=max(a.x,max(a.y,a.z)), fc=k==a.x?sign(q.x)*1.:k==a.y?sign(q.y)*2.:sign(q.z)*3.; vec2 e=(k==a.x?q.yz:k==a.y?q.zx:q.xy)/k*uRes.y*.9;
    for(int l=0;l<3;l++){ float f=float(l),g=52.+f*34.; vec2 p=e+fc*vec2(7919.,3571.)*(1.+f); vec2 id=floor(p/g),c=fract(p/g)-.5; float r=h1(id+f*31.7);
      vec2 d=(c-(vec2(h1(id+5.3),h1(id+8.9))-.5)*.7)*g; float sz=.6+r*r*1.3, i=smoothstep(sz+.8,sz-.4,length(d))*step(.5,r)*(.6+.4*sin(uTime*2.+r*90.)); z+=mix(vec3(.62,.82,1.),vec3(1.,.8,.58),h1(id+2.2))*i*(.3+r*.8); }
    s=mix(s,z,uSph); }
  // V boji pozadí ustoupí: tmavší, chladnější a méně sytá, ať vyniknou lodě a střely
  float l=dot(b.rgb,vec3(.35,.5,.15)); vec3 bg=mix(b.rgb,l*uTone.rgb,uMute*uTone.a)*(1.-uMute*uGloom);
  o=vec4(bg+s*b.a*b.a*(1.-uMute*.3),0.);
}`;

  // ── Modely ────────────────────────────────────────────────────────────────
  const MESH_VS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in float aM;
layout(location=3) in vec3 iX; layout(location=4) in vec3 iY; layout(location=5) in vec3 iZ; layout(location=6) in vec3 iT;
layout(location=7) in vec4 iA; layout(location=8) in vec4 iB; layout(location=9) in vec4 iC;
uniform vec4 uV; uniform float uK,uDeep,uLens; uniform float uTime; out vec3 vW,vO,vN; flat out vec3 fX,fY,fZ; flat out vec4 fA,fB,fC; flat out float fM;
void main(){
  // Živá těla se hýbou přímo tady: 7 mává křídly, 8 vlní chapadla, 9 stahuje zvon
  vec3 P=aP,Nn=aN; float kd=iC.x, ph=iB.w*40.;
  if(kd>6.5&&kd<7.5){ float ax=abs(P.x), w=uTime*2.3-ax*1.7+ph, a=.24*pow(ax,1.5), dz=a*cos(w); P.z+=a*sin(w); P.x*=1.-.07*ax*abs(cos(w)); Nn=normalize(vec3(Nn.x-sign(P.x)*(.36*sqrt(ax)*sin(w)-1.7*dz)*Nn.z,Nn.yz));
    P.x+=sin(P.y*3.2-uTime*3.)*.14*smoothstep(.8,2.2,P.y); }
  else if(kd>7.5&&kd<8.5){ float a=.2*P.y; P.x+=sin(P.y*6.-uTime*2.7+ph)*a; P.z+=cos(P.y*5.-uTime*2.1+ph)*a*.8; }
  else if(kd>8.5&&kd<9.5){ float k=sin(uTime*2.4)*smoothstep(-1.,.2,P.y); P.xz*=1.-.09*k; P.y+=.07*k; }
  vec3 l=iX*P.x+iY*P.y+iZ*P.z; vW=iT+l; vO=aP; vN=Nn; fX=normalize(iX); fY=normalize(iY); fZ=normalize(iZ);
  fA=iA; fB=iB; fC=iC; fM=aM;
  // Lehká perspektiva: vyšší části se od středu obrazovky vyklánějí ven
  vec2 s=(vW.xy+l.z*(iT.xy-uV.xy*.5)*.0009)*uK+uV.zw;
  if(uLens>0.){ s=vW.xy*uK+uV.zw; s+=(s-uV.xy*.5)*l.z*uK*uLens; }   // filmový záběr: perspektiva podle skutečné vzdálenosti
  gl_Position=vec4(s.x/uV.x*2.-1.,1.-s.y/uV.y*2.,-vW.z/(1400.*uDeep),1.);
}`;

  // Stíny od bosse: stejná (i vlnící se) těla viděná od světla, ukládá se jen hloubka
  const SHADOW_VS = MESH_VS.replace('uniform float uTime;', 'uniform float uTime; uniform mat4 uSM;').replace(/gl_Position=.*\n/, 'gl_Position=uSM*vec4(vW,1.);\n');
  const SHADOW_FS = HEAD + `void main(){}`;

  const mesh = LN => HEAD + `
uniform highp sampler2DShadow uSh; uniform mat4 uSM; uniform float uSun;
#define LN ${LN}
in vec3 vW,vO,vN; flat in vec3 fX,fY,fZ; flat in vec4 fA,fB,fC; flat in float fM; out vec4 o;
uniform sampler2DArray uT; uniform vec4 uKey; uniform vec3 uKeyC,uShC,uRimC,uFogC; uniform float uTime; uniform vec2 uRes;
uniform vec4 uLP[LN]; uniform vec3 uLC[LN]; uniform int uLN; uniform float uPix;
float hs(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
// 1 = na světle, 0 = ve stínu. drop: boss se vznáší nad ostatními, jeho stín na ně padá z výšky
float shade(vec3 p,float drop,float wide){
  vec3 c=(uSM*vec4(p-vec3(0.,0.,drop),1.)).xyz*.5+.5; if(any(greaterThan(abs(c-.5),vec3(.495)))) return 1.;
  float a=6.283*fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5), s=0.; vec2 r=vec2(cos(a),sin(a));
  for(int i=0;i<8;i++){ s+=texture(uSh,vec3(c.xy+r*sqrt((float(i)+.5)/8.)*wide,c.z)); r=mat2(-.7374,.6755,-.6755,-.7374)*r; }
  return s*.125; }
// Tělo bosse je okno do vesmíru: mlhovina, drobné hvězdy a sem tam planetka. Obraz uvnitř stojí, i když se tělo hýbe
vec3 cosmos(vec2 n,vec3 tint){
  vec2 q=gl_FragCoord.xy/uPix+n*.10; float a=textureLod(uT,vec3(q*.55+uTime*.003,2.),1.).r,b=textureLod(uT,vec3(q*1.3-a*.3,2.),1.).g,u=textureLod(uT,vec3(q*.37+.4,2.),2.).b;
  vec3 c=mix(vec3(.004,.009,.017),vec3(.020,.085,.115),smoothstep(.40,.66,a*.65+b*.35)); c+=tint*.20*pow(smoothstep(.44,.74,b*.55+u*.45),1.5);
  for(int i=0;i<2;i++){ float f=float(i); vec2 g=q*(34.+f*30.)+f*7.3,k=floor(g); float h=hs(k+f*3.1); vec2 d=g-k-.3-.4*vec2(hs(k+7.1),hs(k+3.9)); c+=mix(vec3(1.,.84,.62),vec3(.72,.90,1.),hs(k+1.7))*step(.66,h)*smoothstep(.13,.0,length(d))*(.7+.5*sin(uTime*2.+h*60.))*1.3; }
  vec2 g=q*4.2+2.6,k=floor(g); float h=hs(k+11.3); if(h>.80){ float R=.05+.07*hs(k+5.); vec2 d=(g-k-.3-.4*vec2(hs(k+2.1),hs(k+8.2)))/R; float r=length(d);
    vec3 pc=mix(vec3(.75,.48,.30),vec3(.40,.68,.70),hs(k+4.4)); if(r<1.){ float z=sqrt(1.-r*r); c=pc*(.05+.75*max(dot(vec3(d,z),normalize(vec3(-.6,.6,.5))),0.))*(.8+.25*sin(d.y*9.+d.x*2.)); }
    if(h>.91){ vec2 e=mat2(.94,-.34,.34,.94)*d; float rr=length(vec2(e.x,e.y*3.6)); if((r>1.||e.y<0.)&&rr>1.35&&rr<2.0) c=mix(c,pc*.8,.7); } }
  return c; }
// fA = barva doplňku + záblesk zásahu; fB = základní barva + semínko; fC = druh, žár v prasklinách, vzdálení do mlhy, zářivost
void main(){
  int kind=int(fC.x+.5), m=int(fM+.5); bool rocky=kind==1||kind==3, live=kind>=7;
  float ly=rocky||live?1.:0., sc=rocky?.42:live?.7:.3; vec3 q=vO*sc+fB.w*3.7;
  vec3 an=pow(abs(vN),vec3(4.)); an/=an.x+an.y+an.z;
  vec4 tx=texture(uT,vec3(q.yz,ly)),ty=texture(uT,vec3(q.xz,ly)),tz=texture(uT,vec3(q.xy,ly));
  vec4 t=tx*an.x+ty*an.y+tz*an.z;
  vec3 bump=vec3(0.,tx.xy*2.-1.)*an.x+vec3(ty.x*2.-1.,0.,ty.y*2.-1.)*an.y+vec3(tz.xy*2.-1.,0.)*an.z;
  float str=rocky?1.15:kind==2?.0:(m==3?.05:m==4?.1:.38);
  vec3 on=normalize(vN+bump*str), N=normalize(fX*on.x+fY*on.y+fZ*on.z);
  float br=texture(uT,vec3(vO.xy*.55+fB.w,2.)).b-.5, soft=texture(uT,vec3(vO.yz*.4+vO.x*.3+fB.w,2.)).r;
  float hgt=t.b, rough=t.a;

  vec3 alb=fB.rgb; float metal=.35, emi=0.; vec3 ec=fA.rgb;
  if(m==1){ alb=vec3(.10,.12,.14); metal=.8; }
  else if(m==2){ alb=fA.rgb*.78; metal=.15; rough=min(1.,rough+.12); }
  else if(m==3){ alb=vec3(.02,.05,.07); metal=1.; rough=.12; }
  else if(m==4){ alb=fA.rgb*.5; emi=.6*fC.w; if(kind==6){ float er=length(vO.xy), ea=atan(vO.y,vO.x)/6.28318; float hot=0.; vec2 e=mat2(.95,-.3,.3,.95)*vO.xy; float dk=length(vec2(e.x,e.y*3.4)), ir=texture(uT,vec3(ea*2.+er*1.2-uTime*.05,er*.8,2.)).b; alb=vec3(.004,.006,.008); metal=0.; rough=1.; hot=smoothstep(.045,.0,abs(er-.44))*1.6+smoothstep(.95,.5,er)*smoothstep(.40,.50,er)*(.18+ir*.9); hot=max(hot,smoothstep(.98,.62,dk)*smoothstep(.40,.60,dk)*(.35+ir*1.2)*step(e.y,.02)); if(er<.42&&!(e.y<.02&&dk>.40)) hot=0.; emi=hot*fC.w*step(0.,vO.z); } }
  else if(m==5){ alb=vec3(.1); ec=vec3(1.,.55,.2); emi=2.*fC.w; }
  if(rocky){ metal=0.; alb*=.55+hgt*.8; alb=mix(alb,alb*vec3(1.25,.95,.75),soft); }
  if(kind==2){ // planeta: pásy a mraky podle šumu
    float w=texture(uT,vec3(vO.xy*.3+fB.w,2.)).r; float b=texture(uT,vec3(vec2(vO.y*.55+w*.22+fB.w,.3+vO.x*.05),2.)).g;
    alb=mix(fB.rgb,fA.rgb,smoothstep(.35,.62,b+br*.12)); alb*=.75+soft*.5; metal=0.; rough=.95; }
  float cos1=0.;
  if(live){ // kůže: skvrny, světlejší hřbetní kresba a žilky, kterými běží světlo
    metal=.06; rough=mix(.5,.85,hgt); float n1=texture(uT,vec3(vO.xy*.5+vO.z*.2+fB.w,2.)).g, n2=texture(uT,vec3(vO.yx*1.1+vO.z*.35+fB.w,2.)).r;
    float run=pow(.5+.5*sin(vO.y*4.+uTime*2.6+fB.w*30.),4.);
    if(m==0){ alb=mix(fB.rgb*.35,fB.rgb*.95,smoothstep(.38,.62,n1))*(.5+hgt*.7); cos1=1.;
      emi=smoothstep(.035,.0,abs(n1-.5))*(.12+run*.75)*fC.w; }
    else if(m==1){ alb=vec3(.050,.062,.075)*(.5+hgt*.9); metal=.3; rough=.55+hgt*.25; }   // obsidián
    else if(m==2){ float rib=smoothstep(.55,1.,abs(sin((abs(vO.x)*1.3+vO.y)*13.))); alb=mix(fA.rgb*.10,fB.rgb*.8,rib*.75)*(.6+soft*.7); emi=pow(1.-rib,3.)*(.05+run*.22)*fC.w; rough=.6; cos1=.8; }
    else if(m==4){ emi=(.35+run*1.5)*fC.w; } }
  float win=0.;
  if(kind==10){ // loděnka: perleťová ulita s rezavými plameny, v komorách svítí spolykané hvězdy
    float n1=texture(uT,vec3(vO.xy*.9+fB.w,2.)).r, n2=texture(uT,vec3(vO.yx*2.3+vO.z*.7,2.)).g; metal=.05; rough=mix(.45,.8,hgt);
    if(m==0){ float r=max(length(vO.xy),.012), a=atan(vO.y,vO.x)-3.665, T=(log(r)/.13933-a)/6.28318, j=ceil(T-.012), f=clamp(j-T,0.,1.), q=a+6.28318*j;
      float c=q*2.07+(f-.5)*(f-.5)*1.5, id=floor(c), cu=c-id-.5, wall=max(abs(cu)*1.02-.36,abs(f-.44)-.31); win=smoothstep(.055,-.02,wall)*smoothstep(-1.9,-2.3,q)*smoothstep(.12,.5,vN.z);
      float fl=smoothstep(-.15,.55,sin(q*9.+(n1-.5)*7.+f*2.4)+.25*sin(q*4.+1.))*smoothstep(1.,.35,f); alb=mix(fB.rgb*(.75+n2*.5),vec3(.24,.085,.030)*(.7+n1),fl*.88);
      alb*=(.80+.20*sin(q*64.+n1*4.))*(.42+.58*smoothstep(.0,.09,f))*(.35+.65*smoothstep(1.02,.86,f))*(.62+hgt*.6); alb*=mix(1.,.45,smoothstep(.10,.0,abs(wall))*step(q,-2.));
      float h=hs(vec2(id,3.7)); vec2 e=vec2(cu*1.2,f-.44); float star=exp(-dot(e,e)*(34.+h*40.)), on=.30+.70*pow(.5+.5*sin(id*.85+uTime*2.1),3.);
      ec=mix(fA.rgb,vec3(.62,.90,1.),step(.62,h)); alb=mix(alb,vec3(.006,.010,.016),win); emi=win*(star*2.1+.16*exp(-dot(e,e)*7.)+.22*smoothstep(-.10,.0,wall))*on*fC.w; cos1=win; rough=mix(rough,.95,win); }
    else if(m==2){ float sp=smoothstep(.46,.62,n1*.6+n2*.4); alb=mix(vec3(.17,.078,.040),vec3(.50,.36,.24),sp)*(.6+hgt*.7); emi=0.; cos1=0.; rough=.7; } }
  if(kind==0){ // odřené hrany a zatekliny v drážkách
    alb*=mix(.3,1.,smoothstep(.2,.5,hgt)); alb*=.72+smoothstep(.42,.68,hgt)*.34; alb*=.8+soft*.4; }

  // Hlavní světlo = disk černé díry; tři malované tóny s okrajem tahaným štětcem
  vec3 Ld=uKey.xyz-vW; float dist=length(Ld); vec3 L=Ld/dist; float att=1./(1.+dist*dist/(uKey.w*uKey.w));
  float nl=dot(N,L), d=nl*.5+.5+br*.2;
  float sh=1.; if(uSun>.01&&kind!=2&&kind!=4&&kind!=5&&kind!=6&&fC.z<.5) sh=1.-(1.-(live?shade(vW+normalize(fX*vN.x+fY*vN.y+fZ*vN.z)*4.,0.,.0022):shade(vW,120.,.005)))*uSun*(live?.9:.8);
  float t1=smoothstep(.4,.56,d), t2=smoothstep(.7,.84,d);
  vec3 lit=mix(uShC,uKeyC*.5*(.4+att),t1); lit=mix(lit,uKeyC*1.15*(.35+att),t2); lit=mix(uShC*.8,lit,sh);
  vec3 col=alb*lit;
  // Lesk podle mapy drsnosti + odraz disku (vodorovný žhavý pruh v odraženém směru)
  vec3 H=normalize(L+vec3(0.,0.,1.)); float gl=1.-rough;
  float sp=pow(max(dot(N,H),0.),mix(8.,110.,gl*gl))*(.15+gl*1.5)*att*(.3+metal);
  vec3 R=reflect(vec3(0.,0.,-1.),N); vec2 toB=normalize(Ld.xy+.001);
  float al=dot(R.xy,toB), side=dot(R.xy,vec2(-toB.y,toB.x));
  float refl=smoothstep(.25,.75,al)*exp(-pow((R.z-.25)*3.2,2.))*exp(-side*side*1.6)*metal*gl;
  col+=sh*uKeyC*(sp+refl*1.5*(.3+att))*mix(vec3(1.),alb*2.,.35);
  // Studená obrysová záře z odvrácené strany
  float fr=pow(1.-clamp(N.z,0.,1.),2.6);
  col+=uRimC*fr*(.35+.65*clamp(-dot(N.xy,toB),0.,1.))*(kind==2?1.6:.85);
  // Bodová světla: výstřely, výbuchy, motory
  for(int i=0;i<LN;i++){ if(i>=uLN) break; vec3 k=uLP[i].xyz-vW; float r2=dot(k,k), a=max(0.,1.-r2/(uLP[i].w*uLP[i].w)); if(a<=0.) continue; a*=a;
    k*=inversesqrt(r2); float nd=dot(N,k); vec3 h=normalize(k+vec3(0.,0.,1.));
    col+=uLC[i]*a*(alb*smoothstep(-.15,.75,nd+br*.2)*1.6+pow(max(dot(N,h),0.),mix(8.,60.,gl))*gl*.8);
    if(kind==4) col+=uLC[i]*a*fA.rgb*.5; }
  if(!live) col*=mix(.32,1.,sh);
  // Prosvítání (SSS): krystal vede světlo skrz, tenké hrany žhnou
  if(kind==4){ float th=pow(clamp(1.-abs(N.z),0.,1.),1.5); float back=pow(clamp(dot(normalize(-L+N*.45),vec3(0.,0.,1.))*.5+.5,0.,1.),2.);
    if(m==4){ emi=.42*fC.w; col+=fA.rgb*(back*.9*(.4+att)+th*.75); } }
  if(live&&(m==0||m==2)){ float th=pow(clamp(1.-abs(N.z),0.,1.),1.6); col+=fA.rgb*th*(kind==10?.16:m==2?.55:.5)*(.45+att*.5); }   // tenká kůže prosvítá
  if(cos1>0.) col=col*.75+cosmos(N.xy,fA.rgb)*cos1*(.25+.75*smoothstep(.1,.6,N.z));
  // Žár v prasklinách — poškozené kameny a boss
  if(fC.y>.01){ vec3 cq=vO*(kind==3?.55:.4)+fB.w*5.; float c1=texture(uT,vec3(cq.xy+cq.z*.37,2.)).r, c2=texture(uT,vec3(cq.yx*1.7+cq.z*.61+.3,2.)).g;
    float wd=.012+.03*fC.y; float cr=max(smoothstep(wd,wd*.25,abs(c1-.46)),smoothstep(wd*.8,wd*.2,abs(c2-.45))*.8)*(.6+.8*smoothstep(.3,.6,soft)); float pu=.75+.25*sin(uTime*3.+soft*12.);
    col=mix(col,vec3(1.,.36,.1)*2.2*pu,cr*fC.y); col+=vec3(1.,.75,.4)*pow(cr,4.)*fC.y*1.4*pu; }
  col+=ec*emi*(.8+.2*sin(uTime*5.+fB.w*20.));
  col=mix(col,vec3(1.,.95,.86)*1.5,fA.w*.8);
  col=mix(col,uFogC,fC.z);
  if(kind==5){ float rr=length(vO.xy); float g=texture(uT,vec3(rr*1.3,.5,2.)).g*.7+texture(uT,vec3(rr*4.,.2,2.)).r*.4; if(g+br*.08<.5) discard; col=mix(fB.rgb,fA.rgb,g)*(.25+att)*uKeyC; col=mix(col,uFogC,fC.z); }
  if(fC.z<0.){ float k=smoothstep(.12,.55,vO.y); o=vec4(mix(vec3(.012,.006,.004),col,k),.12+k*.5); return; }   // chapadlo z trhliny: kořen se ztrácí ve tmě
  o=vec4(col,kind==5?.12:fC.z>.3?.12:.4+.6*fract(fB.w*7.13));
}`;

  // ── Výbuchy, plameny, štíty (obdélníky ke kameře) ─────────────────────────
  const FX_VS = HEAD + `
layout(location=0) in vec4 iP; layout(location=1) in vec4 iK; layout(location=2) in vec4 iC; uniform vec4 uV; uniform float uK;
out vec2 q; flat out vec4 fK; flat out vec4 fC;
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; q=c; fK=iK; fC=iC;
  float s=sin(iK.w),k=cos(iK.w); vec2 p=c*iP.zw; p=vec2(p.x*k-p.y*s,p.x*s+p.y*k)+iP.xy; p=p*uK+uV.zw;
  gl_Position=vec4(p.x/uV.x*2.-1.,1.-p.y/uV.y*2.,0.,1.); }`;
  const FX_FS = HEAD + `
in vec2 q; flat in vec4 fK; flat in vec4 fC; out vec4 o; uniform sampler2DArray uT; uniform float uTime;
void main(){
  int k=int(fK.x+.5); float life=fK.y,seed=fK.z,r=length(q); vec3 c=vec3(0.); float a=0.;
  if(k==0){ float e=exp(-r*r*5.)-.007; c=fC.rgb*max(e,0.)*fC.a*life; }                                   // záře
  else if(k==1){ // ohnivá koule → kouř
    float an=atan(q.y,q.x)/6.28318; vec2 u=vec2(an+seed,r*.35-(1.-life)*.35+seed);
    float n=texture(uT,vec3(u,2.)).r*.55+texture(uT,vec3(q*.42+seed*3.,2.)).g*.55; float ed=smoothstep(1.,.45,r+ (n-.5)*.9);
    float heat=clamp((1.05-r)*life*.95+(n-.5)*1.5-(1.-life)*.35,0.,1.);
    vec3 f=mix(vec3(.5,.09,.03),vec3(1.,.42,.1),smoothstep(.15,.45,heat)); f=mix(f,vec3(1.,.86,.6),smoothstep(.55,.9,heat));
    float hot=smoothstep(.12,.3,heat); a=ed*smoothstep(0.,.35,life)*.72*fC.a; c=mix(vec3(.035,.045,.055),f*1.25,hot)*a; }
  else if(k==2){ float w=.05+.1*life; float e=smoothstep(w,0.,abs(r-.88)); float n=texture(uT,vec3(atan(q.y,q.x)*.6,seed,2.)).b; c=fC.rgb*e*life*(.4+n)*1.4*fC.a; }  // tlaková vlna
  else if(k==3){ // plamen motoru, q.y -1 tryska → 1 konec
    float y=q.y*.5+.5; float n=texture(uT,vec3(q.x*.25+seed,y*.55-uTime*2.2,2.)).r-.45; float w=mix(.55,.08,pow(y,.75))*(1.+n*.9);
    float b=smoothstep(w,w*.15,abs(q.x+n*y*.6))*smoothstep(1.,.35,y+n*.5)*smoothstep(0.,.05,y);
    float core=smoothstep(w*.5,0.,abs(q.x))*smoothstep(.62,.05,y); float dia=.75+.25*cos(y*26.);
    c=(fC.rgb*b*1.5+vec3(1.,.95,.85)*core*dia*1.6)*life; }
  else if(k==4){ // štít: tenká malovaná bublina, silnější u okraje, po ní putuje odlesk
    if(r>1.) discard; float z=sqrt(1.-r*r), f=pow(1.-z,2.6); float n=texture(uT,vec3(q*.35+vec2(uTime*.05,-uTime*.08),2.)).g;
    float sw=smoothstep(.22,0.,abs(fract(uTime*.3)*2.8-1.4-q.y-q.x*.4)); float edge=smoothstep(.9,.96,r)*smoothstep(1.,.97,r);
    c=fC.rgb*(f*(.6+n*.9)+edge*(.5+n)+sw*(.05+f*.7))*life; }
  else if(k==5){ c=fC.rgb*smoothstep(1.,.8,r)*(.6+.4*smoothstep(.5,.95,r))*fC.a; }   // rozostřený prach před kamerou
  o=vec4(c,a);
}`;

  // ── Volumetrická mlha a paprsky (čtvrtinové rozlišení) ────────────────────
  const FOG_FS = LN => HEAD + `
#define LN ${LN}
uniform highp sampler2DShadow uSh; uniform mat4 uSM; uniform float uSun;
uniform vec3 uCam,uFoc;
in vec2 uv; out vec4 o; uniform sampler2D uS; uniform sampler2DArray uT; uniform vec2 uRes; uniform vec4 uBH; uniform vec3 uKeyC,uFogC;
uniform float uTime,uScroll,uRays,uDens,uBoss; uniform vec2 uOff; uniform vec4 uLP[LN]; uniform vec3 uLC[LN]; uniform int uLN;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float dens(vec2 m){ float a=texture(uT,vec3(m*.5+vec2(uTime*.006,-uScroll*3.),2.)).r, b=texture(uT,vec3(m*1.15-vec2(uTime*.011,uScroll*5.),2.)).g;
  return smoothstep(.36,.78,a*.72+b*.42); }
void main(){
  vec2 px=vec2(uv.x,1.-uv.y)*uRes, m=px/uRes.y; float D=dens(m+uOff*.3/uRes.y);
  // Pochod k černé díře: co stojí v cestě, vrhá do mlhy stín
  vec2 to=uBH.xy-px; float len=length(to); float st=1./uRays, j=h1(gl_FragCoord.xy+fract(uTime)*61.); vec3 ray=vec3(0.); float open=0.;
  for(int i=0;i<32;i++){ float f=(float(i)+j)*st; if(f>=1.) break; vec2 s=px+to*f*.96; vec2 u=vec2(s.x,uRes.y-s.y)/uRes;
    vec4 c=texture(uS,u); float vis=1.-smoothstep(.2,.45,c.a); float w=exp(-(1.-f)*len/(uRes.y*.55)); open+=vis; ray+=max(c.rgb-.55,0.)*vis*w; }
  open*=st; ray*=st;
  float fall=exp(-len/(uRes.y*.38));
  vec3 L=uKeyC*vec3(1.,.72,.5)*(fall*.13*open*open)+ray*.42*uKeyC;
  vec3 s=L*(.12+D*1.2)*uBH.w+uFogC*D*.24;
  for(int i=0;i<LN;i++){ if(i>=uLN) break; float r=length(uLP[i].xy-px)/(uLP[i].w*.8); s+=uLC[i]*exp(-r*r*5.)*(.01+D*.1); }
  // Stín bosse v mlze: pruh, který se od něj táhne pryč od světla
  float dark=0.; if(uSun>.01){ float lit=0.; for(int i=0;i<20;i++){ float z=-40.-560.*(float(i)+j)/20.; vec3 c=(uSM*vec4((px-uCam.xy)/uCam.z,z,1.)).xyz*.5+.5;
      lit+=any(greaterThan(abs(c-.5),vec3(.495)))?1.:texture(uSh,c); } lit/=20.; dark=(1.-lit)*uSun;
    s*=1.-dark*.85; float q=length(px-uFoc.xy)/uFoc.z; s+=uKeyC*vec3(1.,.74,.5)*uSun*(.034+D*.30)*exp(-q*q*.055)*lit*lit;
    dark*=1.-smoothstep(.05,.2,texture(uS,uv).a); }
  o=vec4(s*uDens,D*.2*uDens+dark*.7);
}`;

  const DOWN_FS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uS; uniform vec2 uPx; uniform float uTh;
void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; vec3 s=min(texture(uS,uv+d*uPx).rgb,vec3(6.)); if(uTh>0.){ float l=max(s.r,max(s.g,s.b)); s*=smoothstep(uTh,uTh+.7,l); } c+=s; } o=vec4(c*.25,1.); }`;
  const UP_FS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uS; uniform vec2 uPx;
void main(){ vec3 c=texture(uS,uv).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; c+=texture(uS,uv+d*uPx).rgb*2.; }
  c+=texture(uS,uv+vec2(uPx.x*2.,0.)).rgb+texture(uS,uv-vec2(uPx.x*2.,0.)).rgb+texture(uS,uv+vec2(0.,uPx.y*2.)).rgb+texture(uS,uv-vec2(0.,uPx.y*2.)).rgb; o=vec4(c/16.,1.); }`;

  // ── Závěr: kontury, mlha, záře, tisk, barvy ───────────────────────────────
  const OUT_FS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uS,uF,uB; uniform sampler2DArray uT; uniform vec2 uRes,uPx; uniform float uTime,uKick,uInk,uDim,uDof; uniform vec4 uHit,uMb;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){
  vec2 px=vec2(uv.x,1.-uv.y)*uRes; float hd=length(px-uHit.xy)/max(uHit.z,1.); float act=uHit.w*smoothstep(1.,.25,hd);
  // Posun barev jako u špatně sesazeného tisku — jen při zásahu
  vec2 ca=vec2(uPx.x*(uKick*5.+act*3.),0.);
  vec4 c=texture(uS,uv); vec3 col=ca.x>uPx.x*.2?vec3(texture(uS,uv+ca).r,c.g,texture(uS,uv-ca).b):c.rgb;
  if(uDof>0.&&c.a<.2){ vec3 acc=col; float ws=1.; float self=step(.06,c.a);
    for(int i=0;i<12;i++){ float fi=float(i)+.5, an=fi*2.39996, rr=sqrt(fi/12.)*uDof; vec4 t=texture(uS,uv+vec2(cos(an),sin(an))*rr*uPx);
      float far=step(.06,t.a)*step(t.a,.2), wt=max(far,self*step(t.a,.2)); acc+=t.rgb*wt; ws+=wt; }
    col=mix(col,acc/ws,min(1.,(ws-1.)*.25)); }
  float mb=0.; if(dot(uMb.xy,uMb.xy)>0.){ mb=smoothstep(60.,200.,distance(px,uMb.zw)); float j=fract(sin(dot(px,vec2(12.98,78.23)))*43758.5)-.5; vec3 acc=col;
    for(int i=0;i<8;i++) acc+=texture(uS,uv+uMb.xy*((float(i)+j+.5)/8.-.5)*mb).rgb; col=mix(col,acc/9.,mb); }
  // Kontura z masky objektů, tloušťku mění tah štětce
  float jit=.75+texture(uT,vec3(px/260.,2.)).b*.8; vec2 e=uPx*uInk*jit; float mn=c.a,mx=c.a;
  for(int i=0;i<4;i++){ vec2 d=i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1); float a=texture(uS,uv+d*e).a; mn=min(mn,a); mx=max(mx,a); }
  float ink=smoothstep(.1,.3,mx-mn)*step(.2,mx); col=mix(col,vec3(.012,.018,.026),ink*.88*(1.-mb*.7));
  vec4 f=texture(uF,uv); col=col*(1.-f.a)+f.rgb; col+=texture(uB,uv).rgb*.34;
  // Rastr v polostínech kolem zásahu
  if(act>.02){ vec2 g=mat2(.866,-.5,.5,.866)*px/5.; float l=dot(col,vec3(.3,.6,.1)); float dt=length(fract(g)-.5); float rad=.5*sqrt(clamp(1.-l*1.3,0.,1.));
    col=mix(col,col*mix(1.7,.25,smoothstep(rad+.08,rad-.08,dt)),act*.55*smoothstep(.02,.2,l)); }
  col=aces(col*1.32);
  float l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,1.1); col=mix(col,col*vec3(.86,1.02,1.1),(1.-smoothstep(0.,.35,l))*.5);
  vec2 v=uv-.5; col*=1.-dot(v,v)*.4; col+=(texture(uT,vec3(px/512.+fract(uTime*7.3),2.)).a-.5)*.028;
  o=vec4(col*uDim,1.);
}`;

  return { SHADOW_VS, SHADOW_FS, QUAD_VS, TEX_FS, BG_FS, SKY_FS, MESH_VS, mesh, FX_VS, FX_FS, FOG_FS, DOWN_FS, UP_FS, OUT_FS };
})();
