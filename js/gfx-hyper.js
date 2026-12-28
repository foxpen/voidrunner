// ─── VOID RUNNER — HYPERSKOK: PILOTOVA HELMA A TUNEL ────────────────────────
// Jeden celoobrazovkový shader místo pozadí. uMode 0 = detail helmy (kreslí se
// cestou paprsku, v hledí se odráží díra a hvězdy), 1 = zakroucený tunel.
// Dráha tunelu PATH musí sedět s Flight.path().

Shaders.HYPER_FS = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 uv; out vec4 o; uniform sampler2DArray uT; uniform vec2 uRes; uniform float uTime,uMode,uJ,uStretch,uS,uStab; uniform vec4 uCam; uniform vec4 uGeo;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec4 tx(vec2 p,float l){ return textureLod(uT,vec3(p,2.),l); }
// ── Tunel ──
vec2 path(float s){ return vec2(620.*sin(s/2500.)+260.*sin(s/1130.+2.),330.*sin(s/1900.+1.)+150.*sin(s/970.)); }
vec2 slope(float s){ return vec2(620./2500.*cos(s/2500.)+260./1130.*cos(s/1130.+2.),330./1900.*cos(s/1900.+1.)+150./970.*cos(s/970.)); }
vec3 tunnel(vec2 px){
  float B=uGeo.x,R=uGeo.y,k0=uCam.z; vec2 p0=path(uS),sl=slope(uS)*uGeo.w; float pz=-B*.7,pf=-1.,Z=-1.; vec2 ctr=vec2(0.),d=vec2(0.);
  for(int i=0;i<34;i++){ float z=-B+B*.3*exp(float(i)*.142); float k=B/(z+B)*k0; ctr=uRes*vec2(.5,uGeo.z)+(path(uS+z)-p0-sl*z-uCam.xy)*k; d=px-ctr; float f=length(d)-R*k;
    if(f>0.){ Z=mix(pz,z,clamp(-pf/(f-pf),0.,1.)); break; } pz=z; pf=f; }
  vec3 core=vec3(1.5,1.32,1.02);
  if(Z<-B) return core;
  if(Z<0.&&Z>-1.5&&pf<-.99) Z=0.;
  float k=B/(Z+B)*k0; ctr=uRes*vec2(.5,uGeo.z)+(path(uS+Z)-p0-sl*Z-uCam.xy)*k; d=px-ctr;
  float a=atan(d.y,d.x)/6.28318,s=uS+Z,l=clamp(log2(1.+max(Z,0.)/420.),0.,4.5),tw=s*.00022;
  float n=tx(vec2(a*2.+tw,s*.00042),l).r*.65+tx(vec2(a*3.-tw,s*.00095+.3),l).g*.45;
  float br=tx(vec2(s*.00034,a*2.+tw*1.3),l).b, br2=tx(vec2(s*.0009+.4,a*4.+tw*2.),l).b;
  vec3 c=mix(vec3(.006,.03,.045),vec3(.04,.26,.31),smoothstep(.34,.72,n));
  c+=vec3(.10,.55,.60)*pow(smoothstep(.45,.85,br),3.)*.9;                       // proudy podél letu
  c+=vec3(1.25,.80,.38)*pow(smoothstep(.55,.9,br2*.6+n*.45),4.)*1.6;            // jantarové žíly
  float rp=abs(fract(s/900.+n*.18)-.5)*2.; c+=vec3(.75,.95,.85)*smoothstep(.93,1.,rp)*.35;   // vlny napříč tunelem
  c*=.55+.45*smoothstep(-B,B*2.,Z);
  float low=1.-uStab; c=mix(c,vec3(dot(c,vec3(.4)))*vec3(1.7,.62,.42),low*.65*(.75+.25*sin(uTime*18.)));
  float fg=1.-exp(-max(Z,0.)/3300.); return mix(c,core,fg*fg*.95);
}
// ── Helma ──
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float visor(vec3 n){ float x=atan(n.x,-n.z)/1.28,y=(asin(clamp(n.y,-1.,1.))-.02)/.60; x*=x; y*=y; return pow(x*x*x+y*y*y,1./6.); }   // <1 = sklo
vec2 mp(vec3 p){
  vec3 q=p/vec3(1.,1.08,1.04); vec3 n=normalize(q); float v=visor(n);
  float r=.955+.05*smoothstep(.98,1.03,v)+.035*smoothstep(.98,1.02,v)*smoothstep(1.17,1.12,v);
  r+=.022*smoothstep(.2,.17,abs(n.x))*step(1.2,v)*step(0.,n.y);
  vec2 d=vec2((length(q)-r)*.55,1.);
  vec3 e=vec3(abs(p.x)-.98,p.y+.05,p.z-.12); float cy=max(length(e.yz)-.34,abs(e.x)-.13)-.03; if(cy<d.x) d=vec2(cy,2.);
  vec2 t=vec2(length(p.xz)-.78,p.y+1.10); float co=length(t)-.20; if(co<d.x) d=vec2(co,3.);
  float sh=(length((p-vec3(0.,-2.25,.1))/vec3(2.1,1.,1.05))-1.)*.8; if(sh<d.x) d=vec2(sh,4.);
  vec3 s=abs(vec3(p.x,p.y-.02,p.z-1.32))-vec3(.86,.98,.10); float se=(length(max(s,0.))+min(max(s.x,max(s.y,s.z)),0.)-.14)*.8; if(se<d.x) d=vec2(se,5.);   // opěrka sedačky
  return d; }
vec3 env(vec3 r){
  vec3 H=normalize(vec3(.0,.10,-1.)),U=normalize(cross(vec3(0.,1.,0.),H)),V=cross(H,U); float a=acos(clamp(dot(r,H),-1.,1.)); vec2 t=vec2(dot(r,U),dot(r,V)); t=t/max(length(t),1e-4)*a;
  vec3 c=vec3(.010,.028,.038)+vec3(.05,.13,.15)*pow(tx(t*.16+.2,1.).r,2.)*1.3;
  float an=atan(t.y,t.x)/6.28318;
  for(int l=0;l<3;l++){ float f=float(l),N=70.+f*46.,id=floor(an*N),h=h1(vec2(id,f*7.+1.)),r0=.62+fract(h*7.3+uJ*(.05+uStretch*1.6)*(.6+h))*2.1,w=abs(fract(an*N)-.5)/N*6.28*a;
    float ln=.012+uStretch*1.1*(.5+h); float s=smoothstep(.016,.004,w)*smoothstep(r0-.012,r0,a)*smoothstep(r0+ln,r0+ln*.4,a); c+=mix(vec3(.75,.92,1.),vec3(1.,.82,.55),step(.7,h))*s*(1.1+uStretch*1.6); }
  vec2 q=rot(.32)*t; float dk=length(vec2(q.x,q.y*4.6)),lt=length(q);
  float tex=.55+.8*tx(vec2(dk*.5,atan(q.y*4.6,q.x)/6.283+uTime*.02),1.).b;
  float arc=smoothstep(.53,.57,lt)*smoothstep(.86,.6,lt); c=mix(c,vec3(0.),smoothstep(.56,.53,lt)); c+=vec3(.95,.46,.15)*arc*tex;
  float ring=smoothstep(.56,.72,dk)*smoothstep(1.75,.8,dk)*smoothstep(.50,.60,lt),front=smoothstep(.075,.03,abs(q.y+.13-lt*lt*.12))*smoothstep(.62,.5,lt);
  c+=vec3(.95,.50,.18)*max(ring*(.7+.5*smoothstep(1.2,.6,dk)),front*1.15)*tex;
  c+=vec3(1.6,1.7,1.7)*uStretch*uStretch*exp(-a*a/(.03+uStretch*.35))*1.1;
  return c; }
float bx(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
// Kabina za pilotem: žebra trupu, boční okna do vesmíru a panely s přístroji (podle směru paprsku, takže se s kamerou posouvá)
vec3 cabin(vec3 rd){
  vec2 q=vec2(atan(rd.x,rd.z),rd.y/length(rd.xz)); float br=tx(q*.55,1.).b,ci=floor(q.x/.46+.5); vec2 c=vec2(q.x-ci*.46,q.y);
  vec3 wall=vec3(.030,.052,.062)*(.6+.8*br); float lamp=smoothstep(.75,.0,abs(q.y-.62)); wall+=vec3(.16,.085,.03)*lamp*lamp*(.5+br);
  vec3 col=wall; float px=.004;
  // okno
  float w=bx(c-vec2(0.,.20),vec2(.165,.20),.06); vec2 sp=q*34.,id=floor(sp); float st=step(.86,h1(id))*smoothstep(.16,.05,length(fract(sp)-.5));
  vec3 sky=vec3(.010,.035,.05)+vec3(.05,.17,.19)*pow(tx(q*.5+.3,1.).r,2.)+vec3(.8,.95,1.)*st*(.4+uStretch);
  col=mix(col,vec3(.075,.085,.09)*(.6+.8*br),smoothstep(px,-px,w-.035)); col+=vec3(.55,.30,.10)*smoothstep(.006,.0,abs(w-.034))*smoothstep(-.1,.5,q.y)*.7; col=mix(col,sky,smoothstep(px,-px,w));
  // panel s přístroji
  float p=bx(c-vec2(0.,-.30),vec2(.185,.17),.025); if(p<0.){ col=vec3(.022,.030,.036)*(.7+.6*br);
    vec2 g=(c-vec2(0.,-.30))*vec2(26.,22.),gi=floor(g),f=fract(g)-.5; float h=h1(gi+ci*7.); float on=step(.52,h)*(.55+.45*step(.3,fract(h*9.+uTime*.35*h)));
    col+=(h>.86?vec3(1.1,.52,.14):h>.62?vec3(.10,.72,.70):vec3(.55,.62,.55)*.5)*on*smoothstep(.05,-.05,bx(f,vec2(.30,.22),.08));
    float sc=bx(c-vec2(-.07*sign(ci+.5),-.21),vec2(.075,.055),.012); if(sc<.008) col=vec3(.01,.02,.024); if(sc<0.){ float y=c.y+.21-.022*sin(c.x*90.+uTime*5.+ci); col=vec3(.012,.085,.09)+vec3(.12,.9,.82)*smoothstep(.007,.0,abs(y)); } }
  col=mix(col,vec3(.006,.010,.013),smoothstep(.006,.0,abs(p)));
  // žebra trupu
  float rb=abs(abs(c.x)-.23); col=mix(col,vec3(.055,.066,.072)*(.6+.8*br),smoothstep(.036,.032,rb)); col+=vec3(.05,.22,.24)*smoothstep(.006,.0,abs(rb-.031));
  return col*(.62+.5*smoothstep(-.8,.7,q.y)); }
vec4 helmet(vec2 px){
  // Filmový profil: helma vyplní obraz a zadní část uteče ze záběru; kamera pomalu najíždí k hledí
  float m=min(uRes.y,uRes.x*1.15),e=uJ*uJ*(3.-2.*uJ); vec2 p=(px-uRes*.5)/m; p.y=-p.y; p.x-=mix(max(uRes.x/m*.5-.56,.12),max(uRes.x/m*.22,.14),e);
  vec3 ro=vec3(0.,.04,mix(-2.85,-2.05,e)),rd=normalize(vec3(p,1.15)); float yaw=mix(-1.20,-1.02,e),pit=mix(.07,.02,e);
  ro.xz=rot(yaw)*ro.xz; rd.xz=rot(yaw)*rd.xz; ro.yz=rot(pit)*ro.yz; rd.yz=rot(pit)*rd.yz;
  vec3 bg=cabin(rd);
  float t=0.; vec2 h=vec2(1.,0.); for(int i=0;i<90;i++){ h=mp(ro+rd*t); if(h.x<.0015||t>7.) break; t+=h.x; }
  if(t>7.||h.x>.02) return vec4(bg,0.);
  vec3 q=ro+rd*t; vec2 E=vec2(.0025,-.0025); vec3 n=normalize(E.xyy*mp(q+E.xyy).x+E.yyx*mp(q+E.yyx).x+E.yxy*mp(q+E.yxy).x+E.xxx*mp(q+E.xxx).x);
  vec3 sn=normalize(q/vec3(1.,1.08,1.04)); float v=visor(sn); vec3 kd=normalize(vec3(-.45,.45,-.9)),rdn=normalize(vec3(.8,.15,.55));
  float br=tx(q.xy*.32+q.z*.11,1.).b,fb=tx(q.xy*.21+3.,1.).r;
  if(h.y<1.5&&v<1.){   // sklo: odraz okolí, uvnitř jen slabé světlo přístrojů
    vec3 g=normalize(q/vec3(1.,1.08,1.04)); float fr=pow(1.-max(dot(-rd,g),0.),3.); vec3 c=env(reflect(rd,g))*(.85+.5*fr)+vec3(.02,.05,.055)*(.6+fb);
    float ly=asin(clamp(g.y,-1.,1.)),lx=atan(g.x,-g.z); c+=vec3(.9,.5,.16)*smoothstep(.012,.004,abs(ly+.40))*step(.35,fract(lx*9.))*smoothstep(.5,.4,abs(lx))*.5;
    c*=.35+.65*smoothstep(1.,.86,v); c+=vec3(.2,.55,.6)*pow(max(dot(n,rdn),0.),4.)*.5; return vec4(c,.55); }
  vec3 alb; float id=h.y,al=.95;
  if(id<1.5){ alb=vec3(.62,.55,.43); if(v<1.17){ alb=vec3(.045,.055,.065); al=.8; } else if(abs(sn.x)<.17&&sn.y>0.){ alb=vec3(.50,.20,.035); al=.85; } else if(sn.y<-.42){ alb=vec3(.05,.20,.24); } }
  else if(id<2.5){ alb=length(vec2(q.y+.05,q.z-.12))<.2?vec3(.72,.34,.07):vec3(.06,.19,.23); al=.75; } else if(id<3.5){ alb=vec3(.05,.06,.07); al=.85; } else if(id<4.5){ alb=vec3(.52,.46,.36); al=.7; } else { float sx=abs(abs(q.x)-.42); alb=sx<.03?vec3(.02,.03,.035):abs(q.x)>.80?vec3(.42,.14,.07):vec3(.10,.13,.14); al=.45; }
  alb*=.62+.75*br*(.6+.6*fb);
  float df=max(dot(n,kd),0.),st=smoothstep(.08,.22,df)*.45+smoothstep(.45,.62,df)*.55; float oc=.45+.55*smoothstep(-1.4,.2,q.y);
  vec3 c=alb*(vec3(.09,.15,.17)+vec3(.30,.36,.36)*smoothstep(.15,.95,dot(n,-rd))+vec3(1.9,1.25,.75)*st*(1.+uStretch*1.3))*oc+vec3(.16,.62,.68)*pow(max(dot(n,rdn),0.),2.)*smoothstep(.55,.05,dot(-rd,n))*1.4;
  c+=vec3(1.4,1.1,.8)*pow(max(dot(reflect(rd,n),kd),0.),26.)*.35*br;
  return vec4(c,al); }
void main(){ vec2 px=vec2(uv.x,1.-uv.y)*uRes; o=uMode<.5?helmet(px):vec4(tunnel(px),0.); }`;
