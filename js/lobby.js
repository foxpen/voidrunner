// ─── VOID RUNNER — HANGÁR, KDE SE CHODÍ ─────────────────────────────────────
// Šikmý pohled shora, vlastní WebGL plátno mezi hrou a HUD. Běží jen když je otevřený.
// Když 3D grafika není zapnutá, otevře se místo něj panel Hangar.

const Lobby = (() => {
  const { sin, cos, PI, hypot, min, max, abs, atan2, sqrt, acos, exp, floor } = Math;
  const clamp = Utils.clamp, B = LobbyModels.BODY, R = LobbyModels.ROOM, TAU = PI * 2;
  let gl, cv, prog = {}, vao = {}, count = {}, T = {}, ready = false, failed = false;
  let showing = false, onClose = null, W = 0, H = 0, bw = 0, bh = 0, last = 0, now = 0, dt = 0, shipId = '', winT = 0, q = 3, ui = null, leaving = 0, fade = 1;

  // ── Matice (po sloupcích) ───────────────────────────────────────────────────
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const rx = a => { const c = cos(a), s = sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
  const ry = a => { const c = cos(a), s = sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
  const rz = a => { const c = cos(a), s = sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
  const chain = (...m) => m.reduce(mul);
  const norm = v => { const l = hypot(...v) || 1; return v.map(k => k / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
  const look = (e, f, up) => { const s = norm(cross(f, up)), u = cross(s, f); return new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, e), -dot(u, e), dot(f, e), 1]); };
  const pt = (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);
  const MIRROR = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1]), ID = move(0, 0, 0);

  // ── Shadery ─────────────────────────────────────────────────────────────────
  const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DShadow;\n';
  const QUAD = HEAD + 'out vec2 v; void main(){ v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(v*2.-1.,0,1); }';
  const NOISE = HEAD + `in vec2 v; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p,float r){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(mod(i,r)),h(mod(i+vec2(1,0),r)),f.x),mix(h(mod(i+vec2(0,1),r)),h(mod(i+vec2(1,1),r)),f.x),f.y); }
void main(){ float a=0.,k=.5; for(int i=0;i<6;i++){ float r=4.*exp2(float(i)); a+=k*n(v*r,r); k*=.55; }
  float s=n(v*vec2(6,160),160.)*.6+n(v*vec2(14,320),320.)*.4;               // tahy štětcem
  float g=0.,m=.5; for(int i=0;i<4;i++){ float r=14.*exp2(float(i)); g+=m*n(v*r+a*2.,r); m*=.5; }
  o=vec4(a*1.05,s,g*1.06,h(floor(v*512.))); }`;
  const VS = HEAD + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in float aM;
uniform mat4 uVP,uM; uniform float uDmg; out vec3 vW,vN,vC,vL,vLN; flat out int vM;
void main(){ vec3 p=aP+uDmg*smoothstep(.5,1.2,aP.z)*vec3(.045*sin(aP.y*4.3+aP.z*3.),.03*sin(aP.x*5.1),.075*sin(aP.x*3.7+aP.y*2.9)); vec4 w=uM*vec4(p,1); vW=w.xyz; vN=mat3(uM)*aN; vL=aP; vLN=aN; vC=aC; vM=int(aM+.5); gl_Position=uVP*w; }`;
  const FS = HEAD + `in vec3 vW,vN,vC,vL,vLN; flat in int vM; layout(location=0) out vec4 o; layout(location=1) out vec4 oN;
uniform vec3 uEye,uFwd,uKey,uKeyC,uLP[9],uLC[9]; uniform float uLR[9]; uniform mat4 uSM; uniform sampler2DShadow uSh; uniform sampler2D uNo,uRe,uWin; uniform vec2 uRes; uniform float uT,uPass,uOut,uDmg; uniform vec2 uSeam; uniform vec4 uMark; uniform vec3 uSd,uUd; uniform vec4 uSk;
float shadow(vec3 p,vec3 n){ vec4 s=uSM*vec4(p+n*.045,1); vec3 q=s.xyz/s.w*.5+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) return 0.; q.z-=.0006; float a=0.;
  float r=.0011; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) a+=texture(uSh,vec3(q.xy+vec2(i,j)*r,q.z)); return a/9.; }
void main(){
  vec3 P=vW,N=normalize(vN),Ng; if(uPass>.5){ P.z=-P.z; N.z=-N.z; }
  vec3 E=uPass>.5?vec3(uEye.xy,-uEye.z):uEye, V=normalize(E-P); vec2 G=vec2(0);
  if(uPass>.5&&P.z<0.&&uOut<.5) discard;
  if(uOut>.5){ G=(E+(P-E)*((9.05-E.y)/(P.y-E.y))).xz; if(E.y<9.&&(P.y<9.1||G.x<-8.2||G.x>4.8||G.y<1.5||G.y>5.3)) discard; }   // venek jen skrz okno
  if(uPass<.5&&dot(N,V)<0.&&vM!=5) N=-N;
  Ng=N; vec3 an=abs(vLN); vec2 uv=an.z>.6?vL.xy:an.x>an.y?vL.yz:vL.xz; bool suit=vM==6;
  vec4 t=texture(uNo,uv*(suit?1.7:.23)), t2=texture(uNo,uv*(suit?.6:.061)+.3);
  vec3 c=vC; float ro=.62,me=0.,wet=0.; vec3 em=vec3(0);
  if(vM==2){                                               // podlaha: plechy, spáry, nýty, značení, olej
    vec2 g=P.xy/2.,f=fract(g),id=floor(g); float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y))*2.;
    float k=fract(sin(dot(id,vec2(12.9,78.2)))*437.5); c*=.62+.22*k; c=mix(c,c*vec3(.88,1.,1.06),step(.5,k));
    float seam=smoothstep(.012,.03,e); vec2 rv=abs(f-.5)*2.; float bolt=smoothstep(.055,.035,length(rv-vec2(.88)));
    float tread=step(.75,k)*smoothstep(.1,.0,abs(fract((P.x+P.y*(mod(floor(P.x*4.)+floor(P.y*4.),2.)*2.-1.))*4.)-.5)-.12)*.28; 
    c*=mix(.28,1.,seam); c=mix(c,c*1.9,bolt*.6); c*=1.+tread*.35;
    float d=length(P.xy-vec2(0.,.2)); float ang=atan(P.y-.2,P.x); float wear=smoothstep(.35,.62,t.r*.6+t.b*.5);
    float ring=smoothstep(.05,.0,abs(d-4.5)-.2), st=step(.5,fract(ang*36./6.2832)); vec3 pc=mix(vec3(.62,.25,.04),vec3(.03,.034,.04),st);
    float thin=smoothstep(.02,.0,abs(d-4.05)-.035); c=mix(c,pc,ring*wear*.92); c=mix(c,vec3(.6,.54,.42),thin*wear*.7);
    float lane=smoothstep(.02,.0,abs(abs(P.y-.1)-2.6)-.05)*step(5.2,P.x); c=mix(c,vec3(.62,.25,.04),lane*wear*.85);
    float arrow=step(abs(abs(P.y-.1)-(fract(P.x*.5)*1.1)),.16)*step(6.,P.x)*step(P.x,10.)*step(abs(P.y-.1),1.); c=mix(c,vec3(.6,.54,.42),arrow*wear*.55);
    float oil=smoothstep(.5,.68,t2.r*.75+t2.b*.4); c*=mix(1.,.45,oil); c*=.62+.7*t.r; c=mix(c,vec3(.16,.075,.035),smoothstep(.74,.92,t.b*.8+t2.r*.35)*.3);
    ro=mix(.5,.16,oil)+.18*(t.r-.4); wet=mix(.5,1.25,oil)*seam; me=.35;
    N=normalize(vec3((t.r-.5)*.07+(1.-seam)*(f.x>.5?.5:-.5)*step(rv.y,rv.x),(t.b-.5)*.07+(1.-seam)*(f.y>.5?.5:-.5)*step(rv.x,rv.y),1.));
    float mk=length(P.xy-uMark.xy); em+=vec3(.9,.36,.06)*uMark.z*(smoothstep(.03,.0,abs(mk-uMark.w)-.018)+.25*smoothstep(.12,.0,mk));   // cíl kliknutí
  } else if(vM==5){ vec3 D=-V; if(uPass>.5) D.z=-abs(D.z); float k=1./max(dot(D,uFwd),.2); vec2 w=uSk.xy+vec2(dot(D,uSd),dot(D,uUd))*k*uSk.zw; vec3 s=texture(uWin,1.-abs(1.-mod(w,2.))).rgb; em=s*s*1.35; c=vec3(.01); ro=.1; }
  else if(vM==3) em=vC;
  else if(vM==7){ float l=.75+.25*sin(P.z*60.+P.y*30.-uT*4.); float b=step(.42,texture(uNo,floor(uv*18.)/18.*.7+vec2(0,floor(uT*1.4)*.13)).r); em=vC*(.25+b*.9)*l; }
  else if(vM==4){ ro=.08; me=.7; c=vC; }
  else if(vM==8){                                          // trup lodi: pláty, spáry, nýty a lak odřený na kov
    float px=max(max(fwidth(uv.x),fwidth(uv.y)),.0005), fd=smoothstep(.02,.006,px);
    vec2 S=vec2(.66,.42); float row=floor(uv.y/S.y); vec2 q=vec2(uv.x+fract(sin(row*17.3)*91.7)*.4,uv.y); vec2 id=floor(q/S); float h=fract(sin(dot(id,vec2(127.1,311.7)))*4375.5);
    vec2 f=fract(q/S)*S,z=S; if(h>.45){ z.x*=.5; id.x+=step(z.x,f.x)*.5; f.x=mod(f.x,z.x); } if(h<.2){ z.y*=.5; id.y+=step(z.y,f.y)*.5; f.y=mod(f.y,z.y); }
    float h2=fract(sin(dot(id,vec2(12.9,78.2)))*437.5); vec2 g=min(f,z-f); float e=min(g.x,g.y);
    vec4 n1=texture(uNo,uv*.9),n2=texture(uNo,uv*2.7+.4);
    float gap=1.-smoothstep(.003,.006+px,e), lip=smoothstep(.022,.006,e)*(1.-gap);
    c*=.84+.32*h2; if(h2>.86) c=mix(c,vec3(dot(c,vec3(.33)))*.55,.7); c*=.72+.42*n1.r+.16*n2.g;
    float wear=smoothstep(.68,.76,n1.b*.35+n2.r*.45+lip*.24)*(.35+.65*fd); vec3 bare=vec3(.33,.32,.29)*(.6+.6*n2.g);
    vec2 rv=vec2(mod(f.x+.0,.066)-.033,g.y-.022), rw=vec2(g.x-.022,mod(f.y,.066)-.033); vec2 rr=length(rv)<length(rw)?rv:rw; float riv=smoothstep(.0085,.0055,length(rr))*fd;
    c=mix(c,vec3(.17,.12,.08)*(.5+n1.r),smoothstep(.62,.7,n1.b*.4+n2.r*.45+lip*.2)*.4); c=mix(c,bare,wear); c=mix(c,c*1.35+.012,riv*.6);
    c*=1.-.8*gap*mix(.5,1.,fd); c*=1.-.3*smoothstep(.05,.0,e)*(1.-lip)*n1.g; c*=mix(.62,1.,smoothstep(.7,1.5,P.z+n1.r*.3));
    me=mix(.32,.85,wear); ro=mix(.4+.28*n1.g,.3+.2*n2.r,wear);
    vec2 b2=(g.x<g.y?vec2(f.x<z.x*.5?-1.:1.,0.):vec2(0.,f.y<z.y*.5?-1.:1.))*lip*.4*fd+rr*riv*70.+(vec2(n2.r,n2.b)-.5)*.1;
    N=normalize(N+(an.z>.6?vec3(b2,0.):an.x>an.y?vec3(0.,b2):vec3(b2.x,0.,b2.y))); }
  else {                                                   // lak a kov: tahy štětcem, odřené hrany, špína zdola
    c*=.66+.5*t.r+.24*t.g; if(!suit){ float edge=smoothstep(.68,.8,t.b); c=mix(c,vec3(.2,.2,.19)*(.5+t.g),edge*.4); c*=mix(.5,1.,smoothstep(0.,1.1,P.z+t.r*.7)); float drip=smoothstep(.6,.85,texture(uNo,vec2(uv.x*.6,uv.y*.05)).b)*step(an.z,.6); c=mix(c,vec3(.1,.05,.025),drip*.45); }
    else { c*=mix(.8,1.,smoothstep(.0,.5,P.z)); c+=c*.25*(t.g-.5); }
    if(vM==1){ vec2 pg=uv/vec2(.85,.62); pg.x+=floor(pg.y)*.37; vec2 pf=abs(fract(pg)-.5)*2.; float pl=max(smoothstep(.955,.985,pf.x),smoothstep(.94,.98,pf.y)); c*=1.-.55*pl; c*=.86+.28*fract(sin(dot(floor(pg),vec2(12.9,78.2)))*437.5); }
    me=vM==1?.55:0.; ro=vM==1?.36+.3*t.r:.7;
  }
  if(uDmg>0.){                                             // rozbitá loď: saze, holý plech, žhavé okraje, mrtvá světla
    vec4 a=texture(uNo,vL.xy*.16+vL.z*.11+.37),b=texture(uNo,vL.yx*.6+vL.z*.35); float ct=vL.x+.2*(vL.y-.8)+.12*(vL.z-1.4)-uSeam.x, cl=smoothstep(1.5,0.,abs(ct));
    float s=(a.r*.6+a.b*.25+b.r*.35)+cl*.34-(1.-uDmg)*.75, bn=smoothstep(.5,.62,s), ed=smoothstep(.06,.0,abs(s-.8))*step(.2,cl);
    c=mix(c,vec3(.012,.011,.01)+c*.07,bn*.94); ro=mix(ro,.92,bn); me*=1.-bn; c=mix(c,vec3(.2,.17,.14)*(.5+b.g),smoothstep(.04,.0,abs(s-.49))*.8);
    em*=1.-uDmg*(.93-.5*step(.93,sin(uT*31.)*sin(uT*7.3))); em+=vec3(2.2,.55,.07)*ed*uDmg*(.35+.65*b.b)*(.6+.4*sin(uT*2.3+vL.y*9.)); }
  if(uSeam.y>0.){ float ct=abs(vL.x+.2*(vL.y-.8)+.12*(vL.z-1.4)-uSeam.x); em+=vec3(3.2,1.,.16)*uSeam.y*smoothstep(.045,.0,ct)*(.6+.4*t.b); }
  float br=(t.g-.5)*.16+(t.r-.5)*.14;                       // malířsky rozbitý přechod světla
  vec3 F0=mix(vec3(.04),c*1.6+.05,me), dif=c*(1.-me*.65), L,h3; vec3 lit=vec3(0); float a2=ro*ro*ro*ro+.0004;
  #define SPEC(l) (h3=normalize(l+V), a2/pow(pow(max(dot(N,h3),0.),2.)*(a2-1.)+1.,2.)*.08)
  L=uKey-P; float kd=length(L); L/=kd; float nl=dot(N,L), sh=nl>-.1?shadow(P,normalize(vN)*(uPass>.5?vec3(1,1,-1):vec3(1))):0.;
  vec3 ax=normalize(uKey-vec3(0,.2,0)); float cone=smoothstep(.86,.975,dot(L,ax)); vec3 K=uKeyC*cone*sh;
  lit+=K*(dif*smoothstep(-.05,.95,nl+br)+F0*SPEC(L)*max(nl,0.));
  for(int i=0;i<9;i++){ L=uLP[i]-P; float d=length(L); L/=d; float at=max(0.,1.-d/uLR[i]); at=at*at/(1.+.35*d*d); nl=dot(N,L); lit+=uLC[i]*at*(dif*smoothstep(-.25,1.,nl+br)*1.15+F0*SPEC(L)*max(nl,0.)); }
  vec3 amb=mix(vec3(.022,.017,.014),vec3(.02,.05,.066),N.z*.5+.5); lit+=dif*amb*1.5; lit+=F0*amb*(1.-ro)*1.4;
  if(uOut>.5){ vec3 S=normalize(vec3(-.75,.22,.5)); float fz=smoothstep(20.,66.,P.y); lit=dif*(vec3(3.2,1.9,1.)*(1.-.45*fz)*smoothstep(-.1,1.,dot(N,S)+br)+vec3(.03,.075,.1)*(1.5+N.z)+vec3(.35,.7,.8)*exp(-max(0.,P.y-9.6)*.6)); lit+=F0*vec3(3.,1.6,.7)*SPEC(S)*max(dot(N,S),0.); }
  float fr=pow(1.-max(dot(N,V),0.),3.); if(suit) lit+=vec3(.12,.36,.44)*fr*.55*(N.y*.5+.6); else lit+=vec3(.05,.13,.16)*fr*.25*(1.-ro);
  if(vM==2&&uPass<.5){ vec2 s=gl_FragCoord.xy/uRes+(vec2(t.r,t.b)-.45)*.012; float w=.0025+.012*ro; vec3 rf=vec3(0); for(int i=0;i<6;i++){ float g=float(i)*2.4+t.a*6.28; rf+=texture(uRe,s+vec2(cos(g),sin(g)*1.6)*w*sqrt(float(i+1)/6.)).rgb; } lit+=min(rf/6.,vec3(3))*wet*(.3+.7*fr); }
  if(uPass<.5) lit+=vec3(.004,.012,.016)*smoothstep(14.,34.,length(uEye-P));
  if(uOut>.5&&E.y<9.){                                     // sklo: šmouhy, šikmý lesk a odraz teplé podlahy, hýbou se s kamerou
    vec4 d=texture(uNo,G*.19); float sm=smoothstep(.5,.85,d.r*.7+d.b*.4), ed=smoothstep(.5,.0,min(fract((G.x+8.2)/3.25),1.-fract((G.x+8.2)/3.25))*3.25)+smoothstep(.45,.0,min(G.y-1.5,5.3-G.y));
    float b1=fract((G.x*.55+G.y*.8+E.x*.34-E.y*.2)*.23); float sh2=smoothstep(.0,.03,b1)*smoothstep(.2,.17,b1)+.6*smoothstep(.25,.27,b1)*smoothstep(.33,.31,b1);
    vec3 D=normalize(vec3(G.x,9.05,G.y)-E); vec2 fl=vec3(G.x,9.05,G.y).xy+vec2(D.x,-D.y)*(G.y/max(.05,-D.z)); vec3 gl=vec3(1.,.62,.3)*exp(-dot(fl,fl)*.03)*.05;
    lit=lit*.93; em=em*.93+vec3(.35,.62,.7)*(.012+.035*sh2+.035*sm+.05*ed)+gl; }
  o=vec4(lit+em,vM==3||vM==5||vM==7?1.:0.); oN=vec4(vM==5?-uFwd:vM==8?Ng:N,min(dot(P-uEye,uFwd),58.)); }`;
  const DEPTH_FS = HEAD + 'void main(){}';
  const FX_VS = HEAD + `layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; layout(location=2) in vec3 aU; uniform mat4 uVP; out vec4 c; out vec3 u; void main(){ c=aC; u=aU; gl_Position=uVP*vec4(aP,1); }`;
  const FX_FS = HEAD + `in vec4 c; in vec3 u; layout(location=0) out vec4 o; layout(location=1) out vec4 oN; uniform sampler2D uNo; uniform float uT;
void main(){ float d=length(u.xy),a; if(u.z<.5) a=pow(max(0.,1.-d),2.); else if(u.z<1.5) a=smoothstep(1.,.6,abs(u.x))*(1.-abs(u.y)); else if(u.z<2.5){ float n=texture(uNo,u.xy*.16+vec2(u.z*7.,uT*.02)).r; a=smoothstep(1.,.1,d)*smoothstep(.3,.75,n); } else { a=pow(max(0.,1.-abs(u.x)),1.6)*pow(max(0.,1.-u.y),1.7)*smoothstep(0.,.06,u.y); }
  o=vec4(c.rgb*c.a*a,u.z>1.5&&u.z<2.5?c.a*a*.5:0.); oN=vec4(0); }`;
  const DOWN = HEAD + `in vec2 v; out vec4 o; uniform sampler2D uA; uniform vec2 uP; uniform float uK; void main(){ vec3 s=vec3(0); for(int i=0;i<4;i++) s+=min(texture(uA,v+uP*vec2(i&1,i>>1)*2.-uP).rgb,vec3(12)); s*.25; s/=4.; if(uK>0.) s*=smoothstep(.5,1.7,max(s.r,max(s.g,s.b))); o=vec4(s,1); }`.replace(' s*.25;', '');
  const UP = HEAD + `in vec2 v; out vec4 o; uniform sampler2D uA; uniform vec2 uP; uniform float uK; void main(){ vec3 s=texture(uA,v).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; s+=texture(uA,v+uP*d).rgb*2.; } for(int i=0;i<4;i++){ float a=float(i)*1.5708; s+=texture(uA,v+uP*vec2(cos(a),sin(a))*2.).rgb; } o=vec4(s/16.*uK,1); }`;
  const OUT = HEAD + `in vec2 v; out vec4 o; uniform sampler2D uA,uN,uB,uSoft,uNo; uniform sampler2DShadow uSh; uniform mat4 uSM; uniform vec3 uEye,uFwd,uRt,uUp,uKey; uniform vec2 uP,uTan; uniform float uT,uFocus,uQ,uFade;
vec3 ray(vec2 q){ vec2 k=q*2.-1.; return uFwd+uRt*k.x*uTan.x+uUp*k.y*uTan.y; }
vec3 aces(vec3 x){ return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec4 A=texture(uA,v),N=texture(uN,v); vec3 c=A.rgb; float d=N.w<.1?60.:N.w; vec3 r=ray(v),P=uEye+r*d; float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
  // stíny v koutech
  float ao=0.; if(uQ>1.5){ float R=.55*.5/(uTan.y*d); for(int i=0;i<10;i++){ float a=float(i)*2.4+n*6.28,k=(float(i)+.5)/10.; vec2 q=v+vec2(cos(a)*uP.x/uP.y,sin(a))*R*k; float e=texture(uN,q).w; if(e<.1) continue; vec3 w=uEye+ray(q)*e-P; float l=length(w); ao+=max(0.,dot(N.xyz,w)/(l+.02)-.12)*smoothstep(1.1,.2,l); } c*=mix(1.,1.-clamp(ao*.24,0.,.8),1.-min(A.a,1.)); }
  // inkoustové obrysy: skok hloubky a zlom normály
  vec2 w=uP*(uQ>1.5?1.25:1.); float e1=0.,e2=0.; for(int i=0;i<4;i++){ vec2 q=(i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1))*w; vec4 M=texture(uN,v+q); float md=M.w<.1?60.:M.w; e1+=max(0.,md-d); e2+=1.-max(0.,dot(M.xyz,N.xyz)); }
  float ink=max(smoothstep(.22,.6,e1),smoothstep(.55,1.3,e2)*.75)*(1.-min(A.a,1.)*.6); c*=1.-ink*.88;
  // hloubka ostrosti
  float co=smoothstep(3.5,13.,abs(d-uFocus))*.75; c=mix(c,texture(uSoft,v).rgb,co);
  // světlo ve vzduchu: průchod kuželem hlavní lampy
  if(uQ>2.5){ float s=0.; float m=min(d,40.); vec3 ax=normalize(uKey-vec3(0,.2,0)); float t0=max(0.,(uEye.z-8.5)/-r.z); for(int i=0;i<18;i++){ vec3 p=uEye+r*mix(t0,m,(float(i)+n)/18.); vec4 h=uSM*vec4(p,1); h.xyz=h.xyz/h.w*.5+.5; s+=texture(uSh,vec3(h.xy,h.z-.0005))*smoothstep(.88,.98,dot(normalize(uKey-p),ax)); } c+=vec3(1.,.72,.42)*s/18.*max(0.,m-t0)*.0052; }
  c+=texture(uB,v).rgb*.07;
  float l=dot(c,vec3(.3,.6,.1)); c=mix(c,c*vec3(.78,1.03,1.14),(1.-smoothstep(0.,.35,l))*.7); c=aces(c*1.25);
  vec2 k=v-.5; c*=1.-dot(k,k)*1.25; c=pow(c,vec3(1./2.2)); c+=(n-.5)*.028; o=vec4(c*uFade,1); }`;

  function compile(vs, fs) {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([t, s]) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a); }
    return { p, u };
  }
  function upload(name, data) {
    if (!vao[name]) { vao[name] = gl.createVertexArray(); vao[name].buf = gl.createBuffer(); }
    gl.bindVertexArray(vao[name]); gl.bindBuffer(gl.ARRAY_BUFFER, vao[name].buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); });
    count[name] = data.length / 10;
  }
  function tex(w, h, fi, f, ty, filt = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, fi, w, h, 0, f, ty, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt === gl.LINEAR ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return t;
  }
  function target(w, h, n = 1, depth = false) {
    const f = gl.createFramebuffer(), t = []; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    for (let i = 0; i < n; i++) { t.push(tex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, i ? gl.NEAREST : gl.LINEAR)); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t[i], 0); }
    let rb = null; if (depth) { rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); }
    return { f, t, w, h, rb };
  }
  const kill = o => { if (!o) return; o.t.forEach(t => gl.deleteTexture(t)); gl.deleteFramebuffer(o.f); (o.rbs || [o.rb]).forEach(r => r && gl.deleteRenderbuffer(r)); };
  function resize() {
    W = innerWidth; H = innerHeight; q = min(cap, GFX.tier);
    const k = [0.75, 0.75, 1, min(devicePixelRatio || 1, 1.5)][q]; bw = max(2, floor(W * k)); bh = max(2, floor(H * k)); cv.width = bw; cv.height = bh; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ['main', 'ms', 'refl'].forEach(n => { kill(T[n]); T[n] = null; }); (T.mips || []).forEach(kill);
    T.main = target(bw, bh, 2, true); T.refl = target(bw >> 1, bh >> 1, 1, true);
    if (q > 1) {   // vyhlazené hrany
      const f = gl.createFramebuffer(), rbs = []; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.RGBA16F, gl.COLOR_ATTACHMENT1], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([fm, at]) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, fm, bw, bh); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); rbs.push(r); });
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) T.ms = { f, t: [], rbs }; else kill({ f, t: [], rbs });
    }
    T.mips = []; for (let i = 1; i <= 6; i++) T.mips.push(target(max(2, bw >> i), max(2, bh >> i)));
  }
  function init() {
    cv = document.createElement('canvas'); cv.id = 'lobby'; document.getElementById('game').before(cv);
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('WebGL2 with HDR is missing');
    gl.getExtension('OES_texture_float_linear');
    prog = { noise: compile(QUAD, NOISE), main: compile(VS, FS), depth: compile(VS, DEPTH_FS), fx: compile(FX_VS, FX_FS), down: compile(QUAD, DOWN), up: compile(QUAD, UP), out: compile(QUAD, OUT) };
    vao.none = gl.createVertexArray();
    upload('room', LobbyModels.room()); upload('out', LobbyModels.outside()); upload('meteor', LobbyModels.meteor()); [0, 1, 2, 3].forEach(i => upload('rock' + i, LobbyModels.rock(i * 2.7 + 1))); const P = LobbyModels.pilot(); Object.keys(P).forEach(k => upload(k, P[k])); upload('halo', LobbyModels.halo()); upload('torch', LobbyModels.torch()); ['stump', 'hoist', 'debris'].forEach(k => upload(k, LobbyModels[k]()));
    [['mech_', { suit: [0.5, 0.17, 0.03], pads: [0.05, 0.06, 0.07], stripe: [0.05, 0.06, 0.07], visor: [0.02, 0.03, 0.035], scarf: [0.05, 0.06, 0.07] }], ['navi_', { suit: [0.07, 0.085, 0.1], pads: [0.4, 0.09, 0.05], stripe: [0.5, 0.42, 0.3], visor: [0.32, 0.15, 0.035], scarf: [0.4, 0.09, 0.05] }]].forEach(([k, o]) => { const m = LobbyModels.pilot(o); Object.keys(m).forEach(n => upload(k + n, m[n])); });
    vao.fx = gl.createVertexArray(); vao.fx.buf = gl.createBuffer(); gl.bindVertexArray(vao.fx); gl.bindBuffer(gl.ARRAY_BUFFER, vao.fx.buf); gl.bufferData(gl.ARRAY_BUFFER, FXN * 240, gl.DYNAMIC_DRAW);
    [[0, 3, 0], [1, 4, 12], [2, 3, 28]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); });
    T.noise = tex(512, 512, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, gl.REPEAT); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.noise, 0);
    gl.viewport(0, 0, 512, 512); gl.useProgram(prog.noise.p); gl.bindVertexArray(vao.none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, T.noise); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    T.win = tex(2, 2, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    const S = 2048; T.sh = tex(S, S, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    T.shF = gl.createFramebuffer(); T.shS = S; gl.bindFramebuffer(gl.FRAMEBUFFER, T.shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, T.sh, 0); gl.drawBuffers([gl.NONE]);
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; failed = true; if (showing) close(); });
    ready = true;
  }

  // ── Chůze ───────────────────────────────────────────────────────────────────
  const me = { x: -2.6, y: -4.2, vx: 0, vy: 0, a: -2.3, w: 0, phase: 0, run: 0, lean: 0, head: 0, headT: 0, nod: 0, idleT: 2, breath: 0, bank: 0 }, FXN = 700, PAD = 0.34;
  const hero = me; let panel = '', shipDrop = 1, shipModels = {}, shipData = {};
  let path = [], goal = null, mark = { x: 0, y: 0, t: 0 }, scarf = [], hover = null, hull = () => false, stuck = 0, hadPanel = false;
  const free = (x, y) => x > R.x0 + 0.5 && x < R.x1 - 0.7 && y > R.y0 + 0.4 && y < R.y1 - 0.8 && !hull(x, y) && !onWing(x, y) && !LobbyModels.BLOCK.some(b => b.length === 3 ? hypot(x - b[0], y - b[1]) < b[2] + PAD : x > b[0] - PAD && x < b[2] + PAD && y > b[1] - PAD && y < b[3] + PAD);
  const clear = (a, b, F = free) => { const l = hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 0.08); for (let i = 1; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; if (!(t * l < 0.35 || (1 - t) * l < 0.35 ? free : F)(x, y)) return false; } return true; };
  const G = 0.4, GX = floor((R.x1 - R.x0) / G), GY = floor((R.y1 - R.y0) / G), cell = (i, j) => [R.x0 + (i + 0.5) * G, R.y0 + (j + 0.5) * G];
  const isFree = (x, y) => free(x, y), roomy = (x, y) => free(x, y) && [[-1, 0], [1, 0], [0, -1], [0, 1]].every(([a, b]) => free(x + a * 0.15, y + b * 0.15));
  function nearest(x, y, free = isFree) { if (free(x, y)) return [x, y]; let best = null, bd = 1e9; for (let i = 0; i < GX; i++) for (let j = 0; j < GY; j++) { const c = cell(i, j), d = hypot(c[0] - x, c[1] - y); if (d < bd && free(...c)) { bd = d; best = c; } } return best; }
  // Cesta po mřížce kolem překážek, pak vyhlazení na přímé úseky
  // Nejdřív s odstupem od překážek, těsně kolem jen když to jinak nejde
  function route(tx, ty) { const p = find(tx, ty, roomy); return p.length ? p : find(tx, ty, free); }
  function find(tx, ty, F) {
    const to = nearest(tx, ty), from = [me.x, me.y]; if (!to) return []; if (clear(from, to, F)) return [to];
    const key = (i, j) => j * GX + i, near = p => { let b = null, d = 1e9; for (let i = 0; i < GX; i++) for (let j = 0; j < GY; j++) { const c = cell(i, j), e = hypot(c[0] - p[0], c[1] - p[1]); if (e < d && F(...c)) { d = e; b = [i, j]; } } return b; };
    const s = near(from), e = near(to), dist = new Float32Array(GX * GY).fill(1e9), prev = new Int32Array(GX * GY).fill(-1), open = [[0, ...s]]; dist[key(...s)] = 0;
    while (open.length) {
      let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
      const [, i, j] = open.splice(m, 1)[0]; if (i === e[0] && j === e[1]) break;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const a = i + di, b = j + dj; if ((!di && !dj) || a < 0 || b < 0 || a >= GX || b >= GY || !F(...cell(a, b))) continue; const nd = dist[key(i, j)] + hypot(di, dj); if (nd < dist[key(a, b)] - 1e-4) { dist[key(a, b)] = nd; prev[key(a, b)] = key(i, j); open.push([nd + hypot(a - e[0], b - e[1]), a, b]); } }
    }
    const pts = [to]; let k = key(...e); if (dist[k] > 1e8) return []; while (k >= 0) { pts.unshift(cell(k % GX, floor(k / GX))); k = prev[k]; }
    const out = []; let cur = from, i = 0; while (i < pts.length) { let j = pts.length - 1; while (j > i && !clear(cur, pts[j], F)) j--; out.push(pts[j]); cur = pts[j]; i = j + 1; } return out;
  }
  // ── Rozbitá loď: po smrti leží křídlo na podlaze, oprava ho vrátí a přivaří ──
  const LIE = [3.9, -2.3], LAY = 0.55, FIX = [0.9, 3.1, 5.9];   // konec: hák dole, křídlo na místě, přivařeno
  let part = null, parts = {}, fix = -1, fixSaid = 0, told = 0;
  function onWing(x, y) { if (!Wreck.on || !part) return false; const c = cos(LAY), s = sin(LAY), a = x - LIE[0], b = y - LIE[1]; return abs(a * c + b * s) < part.half[0] + PAD && abs(b * c - a * s) < part.half[1] + PAD; }
  const harm = () => !Wreck.on ? 0 : fix < FIX[1] ? 1 : 1 - ease(clamp((fix - FIX[1]) / (FIX[2] - FIX[1]), 0, 1));
  const lift = () => clamp((fix - FIX[0]) / (FIX[1] - FIX[0]), 0, 1);
  function dress() {   // popisky a místa podle toho, jestli je loď celá
    const st = STATIONS.find(s => s.id === 'ship'), on = Wreck.on; part = null;
    if (on) { if (!parts[shipId]) { const p = parts[shipId] = LobbyModels.split(shipId, shipData[shipId]); upload('body_' + shipId, p.body); upload('wing_' + shipId, p.wing); } part = parts[shipId]; }
    st.name = on ? 'Repair ship' : 'Board and launch'; st.el.firstChild.textContent = st.name; st.at = on ? nearest(part.joint[0] + 0.05, part.joint[1] - 0.6, roomy) : nearest(-1.95, -1.7, roomy); st.face = on ? part.joint : [-0.3, -1]; st.act = on ? repair : launch;
    const pk = STATIONS.find(s => s.id === 'pick'); pk.off = on; pk.el.style.display = on ? 'none' : ''; [me.x, me.y] = nearest(me.x, me.y);
  }
  function repair() { if (fix < 0) { fix = 0; fixSaid = 0; } }
  function mend() {   // průběh opravy
    if (fix < 0) return; const was = fix; fix += dt; const hit = k => was < k && fix >= k;
    if (hit(0.12) || hit(FIX[0]) || hit(FIX[1] - 0.05)) stepSound(4);
    if (fix > FIX[1] && Math.random() < dt * 16) stepSound(0.4 + Math.random());
    if (fix < FIX[2]) return;
    fix = -1; Wreck.set(false); dress(); landed = 1; told = 4; stepSound(4); Audio.sfx('upgrade'); ui.querySelector('.lb-help').textContent = 'Board the ship when you are ready to fly';
  }
  function shipItems() {
    const at = move(0, 0, dropZ()); if (!Wreck.on || !part) return [['ship_' + shipId, at]];
    const d = harm(), up = 1 - ease(clamp(fix / FIX[0], 0, 1)), tilt = mul(at, ry(0.12 * up), rx(-0.03 * up)), k = lift(), e = ease(k), low = [LIE[0], LIE[1], part.low + 0.03], m = part.mid, hi = sin(PI * min(1, k * 1.02)) * 1.1;
    const p = low.map((v, i) => v + (m[i] - v) * (i === 2 ? ease(min(1, k * 1.7)) : ease(clamp((k - 0.25) / 0.75, 0, 1)))); p[2] += max(0, hi) * 0.8; const w = chain(k < 1 ? ID : tilt, move(...p), rz(LAY * (1 - e)), ry(0.12 * (1 - e)), move(-m[0], -m[1], -m[2])), out = [['body_' + shipId, tilt, 0, d], ['wing_' + shipId, w, 0, d]];
    if (k < 0.8) out.push(['stump', chain(tilt, move(part.joint[0] - 0.12, (part.joint[1] + part.end) / 2, 1.42)), 0, 0]);
    if (d > 0.5) out.push(['debris', ID, 0, 0]);
    if (fix >= 0 && fix < FIX[1] + 0.9) { const down = 5 * (1 - ease(clamp(fix / FIX[0], 0, 1))) + 5 * ease(clamp((fix - FIX[1]) / 0.9, 0, 1)); out.push(['hoist', move(p[0], p[1], p[2] + part.low * 0.6 + down)]); }
    return out;
  }
  // Místo, kde pilot zrovna svařuje; spára ujíždí dozadu
  const seamAt = () => { const k = clamp((fix - FIX[1]) / (FIX[2] - FIX[1]), 0, 1), y = part.joint[1] + 0.05 + k * min(0.7, part.end - part.joint[1]); return [part.cut - 0.2 * (y - 0.8), y, 1.42]; };
  const joining = () => fix >= FIX[1] && sin(fix * 5.3) > -0.55;

  const STATIONS = [
    { id: 'shop', name: 'Workshop', at: [8.2, 5.75], face: [8.9, 8], label: [9.1, 7.9, 3.55], act: openShop },
    { id: 'view', name: 'Look outside', at: [-3.3, 7.5], face: [-3.3, 10], label: [-3.3, 9, 2.1], act: () => { looking = true; } },
    { id: 'ship', name: 'Board and launch', at: [-1.95, -1.7], face: [-0.3, -1], label: [0, 0.6, 4.1], act: launch },
    { id: 'pick', name: 'Choose ship', at: [-9.3, -3.5], face: [-11, -3.1], label: [-11, -2.9, 2.0], act: () => openPanel('pick') },
    { id: 'trophy', name: 'Trophies', at: [-9.2, 2.45], face: [-10.9, 2.45], label: [-10.9, 2.45, 3.1], act: () => openPanel('trophy') },
  ];
  function walkTo(x, y, st) { if (fix >= 0) return; goal = st || null; path = route(x, y); const e = path[path.length - 1]; if (e && !st) mark = { x: e[0], y: e[1], t: 1 }; if (!path.length && st) arrive(); }
  function arrive() { const g = goal; goal = null; path = []; if (g) { me.want = atan2(g.face[1] - me.y, g.face[0] - me.x); g.act(); } }

  function step() {
    const mv = Input.getMove(); let dx = 0, dy = 0, busy = Hangar.showing || leaving || looking || panel || fix >= 0;
    if (!busy && hypot(mv.x, mv.y) > 0.2) { path = []; goal = null; const s = Math.SQRT1_2; dx = (mv.x - mv.y) * s; dy = (-mv.x - mv.y) * s; me.want = undefined; }
    else if (!busy && path.length) {
      const p = path[0], d = hypot(p[0] - me.x, p[1] - me.y); if (d < (path.length > 1 ? 0.3 : 0.07)) { path.shift(); if (!path.length && goal) arrive(); }
      else { const k = path.length > 1 ? 1 : min(1, 0.3 + d / 0.9); dx = (p[0] - me.x) / d * k; dy = (p[1] - me.y) / d * k; me.want = undefined; }
    }
    const SP = 3.9, acc = 1 - exp(-dt * (dx || dy ? 9 : 12)); me.vx += (dx * SP - me.vx) * acc; me.vy += (dy * SP - me.vy) * acc;
    let nx = me.x + me.vx * dt, ny = me.y + me.vy * dt; if (!free(nx, ny)) {   // klouže podél překážky: zkouší směr čím dál víc stočený
      const v = hypot(me.vx, me.vy), a = atan2(me.vy, me.vx); let ok = false;
      for (let k = 1; k <= 8 && !ok; k++) for (const s of [1, -1]) { const b = a + s * k * 0.19, c = cos(k * 0.19) * 0.92 + 0.08, x = me.x + cos(b) * v * c * dt, y = me.y + sin(b) * v * c * dt; if (free(x, y) && free(x + cos(b) * 0.05, y + sin(b) * 0.05)) { nx = x; ny = y; me.vx = cos(b) * v * c; me.vy = sin(b) * v * c; ok = true; break; } }
      if (!ok) { nx = me.x; ny = me.y; me.vx *= 0.5; me.vy *= 0.5; }
    }
    if (path.length) { stuck = hypot(nx - me.x, ny - me.y) < 0.6 * dt ? stuck + dt : 0; if (stuck > 0.25 && path.length === 1 && hypot(path[0][0] - nx, path[0][1] - ny) < 0.5) { stuck = 0; me.x = nx; me.y = ny; path = []; if (goal) arrive(); } else if (stuck > 0.25) { stuck = 0; path = route(...path[path.length - 1]); if (!path.length) goal = null; } } else stuck = 0;
    me.x = nx; me.y = ny; const v = hypot(me.vx, me.vy);
    // Natočení: hlava vede, tělo ji dohání, v zatáčce se nakloní dovnitř
    const want = me.want !== undefined ? me.want : v > 0.25 ? atan2(me.vy, me.vx) : me.a; let da = atan2(sin(want - me.a), cos(want - me.a));
    const turn = clamp(da * 11, -10, 10); me.w += (turn - me.w) * (1 - exp(-dt * 16)); me.a += me.w * dt; me.run += (min(1, v / SP) - me.run) * (1 - exp(-dt * 11));
    me.lean += ((0.17 * me.run + clamp((hypot(dx, dy) * SP - v) * 0.05, -0.12, 0.12)) - me.lean) * (1 - exp(-dt * 9)); me.bank += (clamp(-me.w * v * 0.012, -0.16, 0.16) - me.bank) * (1 - exp(-dt * 8));
    const old = me.phase; me.phase = (me.phase + v * dt / (1.25 + 0.95 * me.run)) % 1; if (v > 0.4 && (floor(old * 2) !== floor(me.phase * 2))) stepSound(me.run);
    me.idleT -= dt; if (v > 0.3) me.idleT = 1.5; else if (me.idleT < 0) { me.idleT = 1.8 + Math.random() * 3; me.headT = Math.random() < 0.35 ? 0 : (Math.random() - 0.5) * 1.5; me.nodT = (Math.random() - 0.6) * 0.3; }
    const ht = v > 0.3 ? clamp(da * 0.8, -0.9, 0.9) : me.headT + clamp(da, -0.8, 0.8); me.head += (ht - me.head) * (1 - exp(-dt * (v > 0.3 ? 14 : 4.5))); me.nod += ((v > 0.3 ? 0 : me.nodT || 0) - me.nod) * (1 - exp(-dt * 4)); me.breath += dt;
  }
  let actx = null; const stepSound = r => { try { if (!Audio.sfxEnabled) return; actx = actx || new AudioContext(); if (actx.state === 'suspended') actx.resume(); const t = actx.currentTime, n = floor(actx.sampleRate * 0.09), b = actx.createBuffer(1, n, actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * exp(-i / n * 7); const s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = 240 + Math.random() * 90; f.Q.value = 1.4; g.gain.value = 0.10 + 0.08 * r; s.connect(f).connect(g).connect(actx.destination); s.start(t); } catch (e) {} };

  // ── Póza: IK nohou s nohou pevně na zemi, protipohyb trupu a rukou ──────────
  const ease = t => t * t * (3 - 2 * t);
  function boneTo(a, b, side) { const z = norm([a[0] - b[0], a[1] - b[1], a[2] - b[2]]), y = norm(cross(z, side)), x = cross(y, z); return new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, a[0], a[1], a[2], 1]); }
  function pose(me = hero) {
    const r = me.run, out = [], root = chain(move(me.x, me.y, 0), rz(me.a - PI / 2)), p = me.phase, duty = 0.6 - 0.22 * r, cyc = 1.25 + 0.95 * r, half = cyc * duty / 2, go = clamp(r * 5, 0, 1), br = sin(me.breath * 1.7);
    const mid = duty / 2, bob = -cos((p - mid) * 2 * TAU) * (0.012 + 0.03 * r) * go, sway = cos((p - mid) * TAU) * 0.028 * go * (1 - r * 0.5), idle = 1 - go;
    const hipZ = B.hip - 0.012 - 0.075 * r * go + bob + br * 0.003 * idle, twist = cos(p * TAU) * 0.16 * go, hipX = -sway + sin(me.breath * 0.42) * 0.022 * idle;
    const pel = chain(move(hipX, 0, hipZ), rz(-twist), rx(-me.lean * 0.45), ry(me.bank + cos((p - mid) * TAU) * 0.05 * go)); out.push(['pelvis', pel]);
    [-1, 1].forEach((s, i) => {   // levá, pravá noha
      const f = (p + i * 0.5) % 1; let y, z, pitch;
      if (f < duty) { const t = f / duty; y = half - 2 * half * t; z = 0; pitch = t < 0.16 ? 0.28 * (1 - t / 0.16) : t > 0.62 ? -ease((t - 0.62) / 0.38) * (0.55 + 0.25 * r) : 0; }
      else { const t = (f - duty) / (1 - duty), e = ease(t); y = -half + 2 * half * e; z = sin(PI * Math.pow(t, 0.75)) * (0.11 + 0.25 * r); pitch = t < 0.55 ? -(0.55 + 0.25 * r) * (1 - t / 0.55) - 0.35 * r * sin(PI * t / 0.55) : 0.28 * ease((t - 0.55) / 0.45); }
      const lift = pitch < 0 ? -sin(pitch) * 0.17 - 0.09 * (1 - cos(pitch)) : sin(pitch) * 0.05; if (pitch < 0) y += 0.17 * (1 - cos(pitch)) - 0.09 * sin(pitch);   // odraz: noha se točí kolem špičky, ta zůstává na místě
      const foot = [s * (B.hipW + 0.012 * idle) * (1 - 0.35 * r), y * go + s * 0.05 * idle, B.ankle + (z + lift) * go]; pitch *= go;
      const hip = pt(pel, [s * B.hipW, 0, -0.02]), d = foot.map((k, j) => k - hip[j]); let L = hypot(...d); const mx = B.thigh + B.shin - 0.004; if (L > mx) { d.forEach((k, j) => { foot[j] = hip[j] + k * mx / L; }); L = mx; }
      const n = norm(foot.map((k, j) => k - hip[j])), a = acos(clamp((B.thigh ** 2 + L * L - B.shin ** 2) / (2 * B.thigh * L), -1, 1)), side = [1, -s * 0.12, 0], fw = norm(cross(side, n).map(k => -k)); const F = fw[1] < 0 ? fw.map(k => -k) : fw, knee = hip.map((k, j) => k + (n[j] * cos(a) + F[j] * sin(a)) * B.thigh);
      out.push(['thigh', boneTo(hip, knee, side)], ['shin', boneTo(knee, foot, side)], ['foot', chain(move(...foot), rz(-s * 0.14 * (1 - 0.6 * r)), rx(pitch))]);
    });
    const tor = chain(pel, move(0, 0, 0.13), rz(twist * 2.1), rx(-me.lean * 0.75 - br * 0.012 * idle), ry(-me.bank * 0.5 - cos((p - mid) * TAU) * 0.05 * go), move(0, 0, br * 0.004 * idle)); out.push(['torso', tor], ['collar', chain(tor, move(0, 0.005, 0.41))]);
    [-1, 1].forEach((s, i) => {   // ruce proti nohám, předloktí dobíhá o chlup později
      const c = -cos((p + i * 0.5 - 0.03) * TAU), c2 = -cos((p + i * 0.5 - 0.09) * TAU), sw = c * (0.42 + 0.33 * r) * go - 0.08 * r, el = (0.35 + 1.15 * r + c2 * 0.28) * go + (0.3 + 0.03 * br) * idle, A = fix >= 0 && me === hero ? [1.15 + sin(now * 21 + s) * 0.02, 0.75 + s * 0.12] : me.arms && me.arms(s);
      const up = chain(tor, move(s * B.shoulder, 0, B.shoulderZ), ry(-s * (0.17 + 0.05 * r + br * 0.01 * idle)), rx(A ? A[0] : sw + 0.04), rz(s * 0.25 * r)), fo = chain(up, move(0, 0, -B.upper), rx(A ? A[1] : el), rz(s * 0.35 * r)); out.push(['upper', up], ['fore', fo], ['hand', chain(fo, move(0, 0, -B.fore - 0.03), rx(0.15), rz(-s * (0.5 + PI * 0)))]);
    });
    const head = chain(tor, move(0, 0.01, B.neck), rx(me.lean * 1.0 + me.nod), rz(me.head - twist * 1.1), ry(me.bank * -0.6)); out.push(['head', head]);
    const res = out.map(([n, m]) => [(me.kit || '') + n, mul(root, m)]), T2 = mul(root, tor); if (me !== hero) { if (me.kit === 'mech_') res.push(['torch', res.filter(e => e[0] === 'mech_hand')[1][1]]); return res; } if (fix >= 0) res.push(['torch', res.filter(e => e[0] === 'hand')[1][1]]); cloth(T2);
    for (let i = 0; i < scarf.length - 1; i++) { const a = scarf[i], b = scarf[i + 1], m = boneTo([a.x, a.y, a.z], [b.x, b.y, b.z], [T2[0], T2[1], T2[2]]); const l = hypot(a.x - b.x, a.y - b.y, a.z - b.z); for (let k = 8; k < 11; k++) m[k] *= l; const w = 1 - i * 0.05; for (let k = 0; k < 3; k++) m[k] *= w; res.push(['cloth', m]); }
    return res;
  }
  // ── Posádka: mechanik svařuje v dílně, navigátor pracuje u mapy. Když přijdeš, podívají se na tebe. ──
  const person = (kit, x, y, a, o) => ({ kit, x, y, a, vx: 0, vy: 0, phase: 0.2, run: 0, lean: 0, bank: 0, head: 0, nod: 0, breath: x, look: 0, ...o });
  const crew = [
    person('mech_', 9.75, 6.1, 2.6, { arms: s => { const k = weld ? 0.015 : 0.05; return [0.5 + sin(now * (weld ? 23 : 1.4) + s) * k - (weld ? 0 : 0.22), 0.95 + sin(now * 1.9 + s * 2) * k]; }, say: () => Wreck.on ? 'Rough landing! Go and weld that wing back on. It costs you nothing.' : Hangar.affordable ? `You have ${Hangar.crystals} crystals. Come on, let me upgrade something!` : 'Bring me more crystals and I’ll upgrade your ship.' }),
    person('navi_', -9.35, -1.75, PI, { arms: s => [0.62 + 0.1 * sin(now * 1.1 + s * 1.7), 0.75 + 0.16 * sin(now * 2.3 + s * 2.2) * max(0, sin(now * 0.5 + s))], say: () => { const w = wins(); return !w.cruiser ? 'Nemesis waits after round 4. Watch out for beams and mines!' : !w.crystal ? 'Medusa waits after round 7. She vanishes and reappears elsewhere!' : !w.guardian ? 'Leviathan waits at the end. When it charges, dodge sideways!' : 'All three bosses are down. Great work!'; } }),
  ];
  function people() {
    return crew.flatMap(c => {
      const d = hypot(me.x - c.x, me.y - c.y), da = atan2(me.y - c.y, me.x - c.x) - c.a, busy = c.kit === 'mech_' && weld; c.near = d < 2.7; c.breath += dt;
      const see = c.near && !busy ? 1 : 0, yaw = clamp(atan2(sin(da), cos(da)), -1.15, 1.15) * see + (1 - see) * sin(now * 0.4 + c.x) * (busy ? 0.03 : 0.22), nod = see ? 0.05 : busy ? -0.42 : -0.3, lean = busy ? 0.34 : see ? 0.06 : 0.2;
      const k = 1 - exp(-dt * 5); c.head += (yaw - c.head) * k; c.nod += (nod - c.nod) * k; c.lean += (lean - c.lean) * k; return pose(c);
    });
  }

  // Konec šály: řetízek bodů, který vlaje za pohybem
  function cloth(t) {
    const top = pt(t, [0.06, -0.17, 0.42]), n = 7, seg = 0.095; if (scarf.length !== n || hypot(scarf[0].x - top[0], scarf[0].y - top[1]) > 1) scarf = Array.from({ length: n }, (_, i) => ({ x: top[0], y: top[1], z: top[2] - i * seg, ox: top[0], oy: top[1], oz: top[2] - i * seg }));
    const k = min(dt, 0.033), damp = Math.pow(0.05, k); scarf.forEach((s, i) => { if (!i) return; const vx = (s.x - s.ox) * damp, vy = (s.y - s.oy) * damp, vz = (s.z - s.oz) * damp; s.ox = s.x; s.oy = s.y; s.oz = s.z; const g = sin(now * 7 - i * 1.1) * me.run; s.x += vx - me.vx * k * k * 5 + sin(now * 1.3 + i) * 0.0002 - me.vy * g * k * k * 5; s.y += vy - me.vy * k * k * 5 + me.vx * g * k * k * 5; s.z += vz - 7.5 * k * k; });
    const back = pt(t, [0, -1, 0]), o = pt(t, [0, 0, 0]), bk = [back[0] - o[0], back[1] - o[1], back[2] - o[2]];
    for (let it = 0; it < 6; it++) { scarf[0].x = top[0]; scarf[0].y = top[1]; scarf[0].z = top[2]; for (let i = 1; i < n; i++) { const a = scarf[i - 1], b = scarf[i], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = hypot(dx, dy, dz) || 1, e = (l - seg) / l; if (i > 1) { a.x += dx * e / 2; a.y += dy * e / 2; a.z += dz * e / 2; } b.x -= dx * e / (i > 1 ? 2 : 1); b.y -= dy * e / (i > 1 ? 2 : 1); b.z -= dz * e / (i > 1 ? 2 : 1);
      const dep = (b.x - o[0]) * bk[0] + (b.y - o[1]) * bk[1] + (b.z - o[2]) * bk[2], lim = 0.335; if (dep < lim) { b.x += bk[0] * (lim - dep); b.y += bk[1] * (lim - dep); b.z += bk[2] * (lim - dep); } } }
  }

  // ── Částice: prach, pára, jiskry, kužele světla ─────────────────────────────
  const fxA = new Float32Array(FXN * 60); let fxN = 0, sparks = [], weld = 0, weldT = 1;
  const dust = Array.from({ length: 150 }, () => ({ x: (Math.random() - 0.5) * 22, y: (Math.random() - 0.5) * 16, z: Math.random() * 6, p: Math.random() * 9, s: 0.008 + Math.random() * 0.016 }));
  function quad(c, ax, ay, col, a, ty) { if (fxN >= FXN) return; let o = fxN++ * 60; [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(([u, v]) => { for (let i = 0; i < 3; i++) fxA[o++] = c[i] + ax[i] * u + ay[i] * v; fxA[o++] = col[0]; fxA[o++] = col[1]; fxA[o++] = col[2]; fxA[o++] = a; fxA[o++] = u; fxA[o++] = ty === 3 ? v * 0.5 + 0.5 : v; fxA[o++] = ty; }); }
  const sc = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
  function fx(cam) {
    fxN = 0; const r = cam.s, u = cam.u;
    for (let i = 0; i < 9; i++) { const t = (now * 0.13 + i / 9) % 1, s = 0.35 + t * 1.2, w = i % 3, x = [6.0, -8.8, 11.2][w], y = [8.3, 8.4, -7.6][w]; quad([x + sin(i * 9 + now * 0.4) * 0.2 * t, y - t * 0.3, 0.4 + t * 2.6], sc(r, s), sc(u, s), [0.16, 0.2, 0.22], (1 - t) * min(1, t * 6) * 0.55, 2); }
    LobbyModels.LIGHTS.slice(0, 4).forEach(L => { const [x, y, z] = L.p; quad([x, y - (y > 8 ? 0.35 : 0), z - 1.55], sc(r, 1.15), [0, 0, -1.5], [1, 0.45, 0.14], 0.17, 3); quad([x, y, z - 0.08], sc(r, 0.9), sc(u, 0.9), [1, 0.5, 0.18], 0.35, 0); });
    dust.forEach(d => { d.z += dt * 0.03; if (d.z > 6) d.z = 0; const x = d.x + sin(now * 0.12 + d.p) * 0.7, y = d.y + cos(now * 0.1 + d.p * 2) * 0.7, k = max(0, 1 - hypot(x, y) / 9); quad([x, y, d.z], sc(r, d.s), sc(u, d.s), [1, 0.75, 0.48], (0.12 + 0.6 * k) * (0.6 + 0.4 * sin(now + d.p * 5)), 0); });
    // Svařování v dílně: dávky, mezi nimi klid
    weldT -= dt; if (weldT < 0) { weld = weld ? 0 : 1; weldT = weld ? 0.5 + Math.random() * 1.6 : 1.5 + Math.random() * 4; }
    if (landed) { landed = 0; for (let i = 0; i < 26; i++) { const a = i * 0.7, p = [[0, -1.75], [0.85, 0.95], [-0.85, 0.95]][i % 3]; sparks.push({ x: p[0] + cos(a) * 0.3, y: p[1] + sin(a) * 0.3, z: 0.08, vx: cos(a) * 2.6, vy: sin(a) * 2.6, vz: 0.6 + Math.random() * 1.6, l: 0.8 }); } }
    if (weld) { const g = 0.5 + Math.random() * 0.7; quad([9, 6.65, 1.12], sc(r, 0.5 * g), sc(u, 0.5 * g), [0.55, 0.85, 1.4], 2.2, 0); for (let i = 0; i < 2; i++) if (sparks.length < 90) sparks.push({ x: 9, y: 6.65, z: 1.1, vx: (Math.random() - 0.6) * 3.4, vy: (Math.random() - 0.7) * 3.4, vz: 1 + Math.random() * 2.8, l: 1 }); }
    if (Wreck.on && part) {   // kouř z vraku a jiskry z přetržených kabelů, při opravě svařování
      const d = harm(), J = part.joint, src = [[J[0] - 0.15, (J[1] + part.end) / 2, 1.5], [0.25, 0.9, 1.75], [-0.35, -0.5, 1.8]];
      src.forEach(([x, y, z], i) => { for (let j = 0; j < 11; j++) { const t = (now * (0.2 + i * 0.03) + j / 11) % 1, s = 0.24 + t * (1.15 - i * 0.18), w = sin(now * 0.5 + i * 2 + t * 4) * 0.35 * t; quad([x + w + t * 0.5, y + w * 0.6 + t * 0.2, z + t * (3.6 - i * 0.5)], sc(r, s), sc(u, s), [0.34, 0.25, 0.18].map((k, c) => k * (1 - t) + [0.1, 0.115, 0.125][c] * t), d * [2.6, 2, 1.6][i] * (1 - t) ** 1.3 * min(1, t * 9), 2.2); } });
      if (fix < 0 && Math.random() < dt * 1.6) { const y = J[1] + Math.random() * (part.end - J[1]), n = 6 + Math.random() * 16; quad([J[0] + 0.1, y, 1.42], sc(r, 0.8), sc(u, 0.8), [0.6, 0.85, 1.3], 2.4, 0); for (let i = 0; i < n; i++) sparks.push({ x: J[0] + 0.1, y, z: 1.4, vx: Math.random() * 2.6, vy: (Math.random() - 0.5) * 2.6, vz: Math.random() * 2.4, l: 1 }); }
      if (fix >= 0 && joining()) { const p = seamAt(), g = 0.6 + Math.random() * 0.8; quad(p, sc(r, 0.6 * g), sc(u, 0.6 * g), [0.55, 0.85, 1.4], 2.6, 0); for (let i = 0; i < 3; i++) if (sparks.length < 170) sparks.push({ x: p[0], y: p[1], z: p[2], vx: (Math.random() - 0.5) * 3.6, vy: -Math.random() * 3, vz: 0.4 + Math.random() * 2.8, l: 1 }); }
    }
    if (Math.random() < dt * 0.5) for (let i = 0; i < 14; i++) sparks.push({ x: -0.8, y: 8.5, z: 5.95, vx: (Math.random() - 0.5) * 2, vy: -Math.random() * 1.6, vz: Math.random() * 1.2, l: 1 });
    sparks = sparks.filter(s => (s.l -= dt * 0.85) > 0); sparks.forEach(s => { s.vz -= 9 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.z < 0.02) { s.z = 0.02; s.vz *= -0.42; s.vx *= 0.7; s.vy *= 0.7; } const v = [s.vx, s.vy, s.vz], k = hypot(...v) + 0.01, ay = sc(v, (0.02 + k * 0.012) / k), ax = sc(norm(cross(v, cam.f)), 0.011); quad([s.x, s.y, s.z], ax, ay, [3.2, 1.35, 0.35], min(1, s.l * 2) * 1.6, 1); });
  }

  // ── Kamera ──────────────────────────────────────────────────────────────────
  const view = { x: -1, y: -1.5, z: 1 }, KEY = [-4.5, -6.5, 15.5];
  let cap = 3, fa = 0, fn = 0, slow = 0;   // vlastní hlídač plynulosti: ubírá jen v hangáru, nastavení hry nemění
  let cam = null, looking = false, lookK = 0; const gaze = { x: 0, y: 0 };
  let focusK = 0, landed = 0;
  function camera() {
    const mendK = fix >= 0 && !panel; focusK += ((panel || mendK ? 1 : 0) - focusK) * (1 - exp(-dt * 3.5));
    const tall = W < H, FC = panel === 'trophy' ? [-10.4, 2.3] : [0, 0.2], back = tall ? 3.4 : 1.5;   // panel leží dole, proto cíl posunutý ke kameře
    const tx = mendK ? (tall ? 0.7 : 1.5) : panel ? FC[0] - back * 0.7 : me.x * (tall ? 0.85 : 0.66) + 0.9, ty = mendK ? -0.5 : panel ? FC[1] - back * 0.7 : me.y * (tall ? 0.8 : 0.62) + 1.5, k = 1 - exp(-dt * 3.2); view.x += (tx - view.x) * k; view.y += (ty - view.y) * k;
    const pitch = tall ? 0.66 : 0.6, yaw = PI / 4 + sin(now * 0.07) * 0.006, dist = (tall ? 21 : 20.5) * (1 - focusK * (panel === 'trophy' ? (tall ? 0.3 : 0.42) : tall ? 0.12 : 0.36)), mix = (a, b, t) => a + (b - a) * t;
    // Pohled z okna: kamera přejede sklem ven, pak se dá rozhlížet myší
    lookK = clamp(lookK + (looking ? dt : -dt) / 1.7, 0, 1); const L = ease(lookK), aim = Input.getAim(), wx = aim && aim.x !== undefined ? aim.x / W * 2 - 1 : 0, wy = aim && aim.y !== undefined ? aim.y / H * 2 - 1 : 0;
    gaze.x += ((looking ? wx * 0.16 : 0) - gaze.x) * (1 - exp(-dt * 2.5)); gaze.y += ((looking ? -wy * 0.09 : 0) - gaze.y) * (1 - exp(-dt * 2.5));
    const f0 = [cos(pitch) * cos(yaw), cos(pitch) * sin(yaw), -sin(pitch)], e0 = [view.x - f0[0] * dist, view.y - f0[1] * dist, 1.1 - f0[2] * dist], e1 = [-3.3 + sin(now * 0.3) * 0.05, 13.4, 2.3 + sin(now * 0.23) * 0.05], f1 = [Math.tan(gaze.x), 1, -0.1 + gaze.y];
    const f = norm(f0.map((v, i) => mix(v, f1[i], L))), e = e0.map((v, i) => mix(v, e1[i], L)), fov = mix(tall ? 0.62 : 0.5, tall ? 1.15 : 0.95, L), s = norm(cross(f, [0, 0, 1])), u = cross(s, f);
    const vp = mul(persp(fov, W / H, mix(2, 0.3, L), 220), look(e, f, [0, 0, 1])), th = Math.tan(fov / 2), tw = th * W / H;
    const z = [0.86 / (2 * tw), 0.86 / (2 * th)]; cam = { e, f, s, u, vp, th, tw, dist, L, sky: [mix(0.77, 0.5 + gaze.x * z[0], L), mix(0.44, 0.5 + gaze.y * z[1], L), mix(1, z[0], L), mix(1.61, z[1], L)] };
  }
  const project = p => { const m = cam.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * 0.5 * W + W / 2, H / 2 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * 0.5 * H]; };
  function ground(px, py) { const a = (px / W * 2 - 1) * cam.tw, b = (1 - py / H * 2) * cam.th, d = [0, 1, 2].map(i => cam.f[i] + cam.s[i] * a + cam.u[i] * b); if (d[2] > -0.05) return null; const t = -cam.e[2] / d[2]; return [cam.e[0] + d[0] * t, cam.e[1] + d[1] * t]; }

  // ── Vykreslení ──────────────────────────────────────────────────────────────
  const bind = (P, n, t, i) => { if (P.u[n] === undefined) return; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.u[n], i); };
  function draw(P, items, pre) { items.forEach(([n, m, o, d]) => { gl.uniform1f(P.u.uDmg, d || 0); if (P.u.uSeam) gl.uniform2f(P.u.uSeam, part ? part.cut : 0, d !== undefined && fix > FIX[1] && /^(body|wing)/.test(n) ? min(1, (fix - FIX[1]) * 2) * min(1, (FIX[2] - fix) * 2) : 0); if (P.u.uOut) gl.uniform1f(P.u.uOut, o || 0); gl.uniformMatrix4fv(P.u.uM, false, pre ? mul(pre, m) : m); gl.bindVertexArray(vao[n]); gl.drawArrays(gl.TRIANGLES, 0, count[n]); }); }
  function pass(P, dst, fn) { gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : bw, dst ? dst.h : bh); gl.useProgram(P.p); fn(P.u); gl.bindVertexArray(vao.none); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  // Asteroidy letí pomalu a každý v jiné hloubce: blízké rychleji, vzdálené skoro stojí. Sem tam meteor.
  const belt = Array.from({ length: 34 }, (_, i) => { const h = k => { const v = sin(i * 12.99 + k * 78.2) * 43758.5; return v - floor(v); }, y = 21 + h(1) ** 1.3 * 42; return { y, w: y * 1.9, x: h(2), z: -0.12 * y + 4 - (h(3) - 0.28) * y * 0.75, s: (0.25 + 1.5 * h(4) ** 4) * (y / 34), v: 0.35 + 0.5 * h(5), a: h(6) * 6, b: (h(7) - 0.5) * 0.35, m: i % 4 }; });
  // Vybraná loď sjede shora, dosedne a zvedne prach
  function dropZ() { if (shipDrop >= 1) return 0; const was = shipDrop; shipDrop = min(1, shipDrop + dt / 0.75); const t = shipDrop, h = t < 0.62 ? 1 - (t / 0.62) ** 2 : 0.07 * sin(PI * (t - 0.62) / 0.38); if (was < 0.62 && t >= 0.62) { stepSound(4); landed = 1; } return h * 3.2; }
  function outdoors() {
    const o = [['out', ID, 1]]; belt.forEach(r => { const x = ((r.x + now * r.v / r.w) % 1 - 0.5) * r.w - 4, s = r.s; o.push(['rock' + r.m, chain(move(x, r.y, r.z + (x + 4) * 0.12), rz(r.a + now * r.b), rx(r.a * 2 + now * r.b * 0.7), new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1])), 1]); });
    const n = floor(now / 7), t = (now % 7) / 1.1; if (t < 1) { const h = abs(sin(n * 7.13)); o.push(['meteor', chain(move(-26 + t * 34 + h * 12, 46, 9 - h * 22 - t * 9), ry(0.26)), 1]); } return o;
  }
  function paintWindow() {   // nejvzdálenější vrstva je scéna z menu; čím dál ses dostal, tím je díra blíž
    winT -= dt; if (winT > 0) return; winT = lookK > 0 && q > 1 ? 0 : q > 2 ? 0.05 : q > 1 ? 0.15 : 9;
    const g = document.getElementById('gfx'), far = Utils.loadJSON('vr_scores', []).some(s => s.round >= 5 || s.system > 1);
    GFX.render(W, H, 0, 0, { k: 1, x: 0, y: 0, still: true, cine: far ? 'void' : 'signal' }); gl.bindTexture(gl.TEXTURE_2D, T.win); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, g); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }
  function render() {
    if (W !== innerWidth || H !== innerHeight || q !== min(cap, GFX.tier)) resize();
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); paintWindow(); camera(); const items = [['room', ID], ...shipItems(), ...trophies(), ...people(), ...pose()], all = [...items, ...outdoors()]; fx(cam);
    const kf = norm([0 - KEY[0], 0.2 - KEY[1], -KEY[2]]), sm = mul(persp(1.52, 1, 5, 32), look(KEY, kf, [0, 1, 0])), D = prog.depth, M = prog.main;
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.shF); gl.viewport(0, 0, T.shS, T.shS); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(D.p); gl.uniformMatrix4fv(D.u.uVP, false, sm); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); draw(D, items); gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.useProgram(M.p); const u = M.u; gl.uniformMatrix4fv(u.uVP, false, cam.vp); gl.uniformMatrix4fv(u.uSM, false, sm); gl.uniform3fv(u.uEye, cam.e); gl.uniform3fv(u.uFwd, cam.f); gl.uniform3fv(u.uSd, cam.s); gl.uniform3fv(u.uUd, cam.u); gl.uniform4fv(u.uSk, cam.sky); gl.uniform3fv(u.uKey, KEY); gl.uniform3f(u.uKeyC, 2.9, 2.0, 1.2); gl.uniform1f(u.uT, now); gl.uniform2f(u.uRes, bw, bh); gl.uniform4f(u.uMark, mark.x, mark.y, mark.t, 0.2 + 0.25 * mark.t);
    const Ls = LobbyModels.LIGHTS; const jn = fix >= 0 && Wreck.on && part && joining(); gl.uniform3fv(u.uLP, Ls.flatMap(l => l.weld && jn ? [part.joint[0] + 0.2, part.joint[1] - 0.35, 1.75] : l.p)); gl.uniform1fv(u.uLR, Ls.map(l => l.r)); gl.uniform3fv(u.uLC, Ls.flatMap((l, i) => { const k = l.weld ? (jn ? 0.9 + Math.random() * 1.2 : weld ? 0.4 + Math.random() * 1.1 : 0) : i === 2 && sin(now * 0.9) > 0.93 ? 0.35 + 0.65 * Math.random() : 1; return l.c.map(c => c * k); }));
    bind(M, 'uNo', T.noise, 0); bind(M, 'uWin', T.win, 1); bind(M, 'uSh', T.sh, 2);
    // zrcadlo pro mokrou podlahu
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.refl.f); gl.viewport(0, 0, T.refl.w, T.refl.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); bind(M, 'uRe', T.noise, 3); gl.uniform1f(u.uPass, 1); draw(M, all, MIRROR);
    const F = T.ms || T.main; gl.bindFramebuffer(gl.FRAMEBUFFER, F.f); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.viewport(0, 0, bw, bh); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); bind(M, 'uRe', T.refl.t[0], 3); gl.uniform1f(u.uPass, 0); draw(M, all);
    const X = prog.fx; gl.useProgram(X.p); gl.uniformMatrix4fv(X.u.uVP, false, cam.vp); gl.uniform1f(X.u.uT, now); bind(X, 'uNo', T.noise, 0); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); gl.colorMask(true, true, true, true);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]); gl.bindVertexArray(vao.fx); gl.bindBuffer(gl.ARRAY_BUFFER, vao.fx.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, fxA.subarray(0, fxN * 60)); gl.drawArrays(gl.TRIANGLES, 0, fxN * 6); gl.disable(gl.BLEND); gl.depthMask(true);
    if (T.ms) [0, 1].forEach(i => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms.f); gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.main.f); gl.drawBuffers(i ? [gl.NONE, gl.COLOR_ATTACHMENT1] : [gl.COLOR_ATTACHMENT0, gl.NONE]); gl.blitFramebuffer(0, 0, bw, bh, 0, 0, bw, bh, gl.COLOR_BUFFER_BIT, gl.NEAREST); });
    gl.disable(gl.DEPTH_TEST);
    // rozmazaná kopie (ostrost) v mips[0], záře v mips[1..5]
    const mp = T.mips, px = (o, k = 1) => [k / o.w, k / o.h]; pass(prog.down, mp[0], w => { bind(prog.down, 'uA', T.main.t[0], 0); gl.uniform2f(w.uP, 1 / bw, 1 / bh); gl.uniform1f(w.uK, 0); });
    for (let i = 1; i < 6; i++) pass(prog.down, mp[i], w => { bind(prog.down, 'uA', mp[i - 1].t[0], 0); gl.uniform2fv(w.uP, px(mp[i - 1])); gl.uniform1f(w.uK, i === 1 ? 1 : 0); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = 5; i > 1; i--) pass(prog.up, mp[i - 1], w => { bind(prog.up, 'uA', mp[i].t[0], 0); gl.uniform2fv(w.uP, px(mp[i])); gl.uniform1f(w.uK, 0.9); }); gl.disable(gl.BLEND);
    pass(prog.out, null, w => { const P = prog.out; bind(P, 'uA', T.main.t[0], 0); bind(P, 'uN', T.main.t[1], 1); bind(P, 'uB', mp[1].t[0], 2); bind(P, 'uSoft', mp[0].t[0], 3); bind(P, 'uSh', T.sh, 4); gl.uniformMatrix4fv(w.uSM, false, sm); gl.uniform3fv(w.uEye, cam.e); gl.uniform3fv(w.uFwd, cam.f); gl.uniform3fv(w.uRt, cam.s); gl.uniform3fv(w.uUp, cam.u); gl.uniform3fv(w.uKey, KEY); gl.uniform2f(w.uP, 1 / bw, 1 / bh); gl.uniform2f(w.uTan, cam.tw, cam.th); gl.uniform1f(w.uT, now); gl.uniform1f(w.uQ, cam.L > 0.4 ? min(q, 2) : q); gl.uniform1f(w.uFade, 1 - fade); gl.uniform1f(w.uFocus, cam.L > 0.5 ? 58 : ((panel === 'pick' ? 0 : panel ? -10.9 : me.x) - cam.e[0]) * cam.f[0] + ((panel === 'pick' ? 0 : panel ? 2.4 : me.y) - cam.e[1]) * cam.f[1] + (1 - cam.e[2]) * cam.f[2]); });
  }

  // ── Obsluha: popisky stanic, klikání, vstup a odchod ────────────────────────
  function buildUI() {
    ui = document.createElement('div'); ui.id = 'lobby-ui'; ui.innerHTML = '<button class="lb-back">← MENU</button><div class="lb-help">Click where the pilot should go, or use WASD</div><div class="lb-fix" role="status"><b></b><i><u></u></i></div><div class="lb-panel" role="dialog"></div>' + crew.map(() => '<div class="lb-say"></div>').join(''); document.body.appendChild(ui);
    ui.querySelector('.lb-back').addEventListener('click', () => { if (looking) looking = false; else if (panel) closePanel(); else close(); });
    STATIONS.forEach(s => { s.el = document.createElement('button'); s.el.className = 'lb-st'; s.el.innerHTML = `<b>${s.name}</b>`; s.el.addEventListener('click', e => { e.stopPropagation(); s.el.blur(); if (!Hangar.showing && !leaving) walkTo(s.at[0], s.at[1], s); }); ui.appendChild(s.el); });
    let down = null; addEventListener('pointerdown', e => { if (showing) down = [e.clientX, e.clientY, performance.now()]; });
    addEventListener('pointerup', e => { if (!showing || !down || Hangar.showing || leaving || panel || !cam || e.target.closest('button')) { down = null; return; } const tap = hypot(e.clientX - down[0], e.clientY - down[1]) < 14 && performance.now() - down[2] < 500; down = null; if (!tap) return; if (looking) { if (lookK > 0.9) looking = false; return; } const g = ground(e.clientX, e.clientY); if (g) walkTo(...g); });
    addEventListener('keydown', () => { hadPanel = Hangar.showing; }, true);   // Esc, který zavřel dílnu, nesmí zavřít i hangár
    addEventListener('keydown', e => { if (!showing || hadPanel || Hangar.showing || leaving || e.repeat) return; if (looking) { if (['Escape', 'Enter', ' '].includes(e.key)) looking = false; return; } if (panel) { if (e.key === 'Escape' || (e.key === 'Enter' && !e.target.closest?.('button'))) closePanel(); else if (e.key === 'ArrowLeft' || e.key === 'a') panelKey(-1); else if (e.key === 'ArrowRight' || e.key === 'd') panelKey(1); return; } if (e.key === 'Escape') { e.preventDefault(); close(); } if (e.key === 'Enter' || e.key === 'e' || e.key === 'E') useNear(); });
  }
  function useNear() { const s = STATIONS.filter(s => !s.off).sort((a, b) => hypot(a.at[0] - me.x, a.at[1] - me.y) - hypot(b.at[0] - me.x, b.at[1] - me.y))[0]; if (hypot(s.at[0] - me.x, s.at[1] - me.y) < 2.6) walkTo(s.at[0], s.at[1], s); }
  // Gamepad: A použije nejbližší místo, Start vrací zpět
  function padInput(p) { if (!showing || leaving) return; if (looking) { if (p.a || p.start) looking = false; } else if (panel) { if (p.left) panelKey(-1); if (p.right) panelKey(1); if (p.a || p.start) closePanel(); p.left = p.right = false; } else if (p.a) useNear(); else if (p.start) close(); p.a = p.start = false; }
  function layoutUI() { const put = []; ui.classList.toggle('busy', Hangar.showing || !!leaving); const away = looking || !!panel; if (ui.look !== away) { ui.look = away; ui.classList.toggle('look', away); ui.querySelector('.lb-back').textContent = away ? '← BACK TO HANGAR' : '← MENU'; } 
    const fx = ui.querySelector('.lb-fix'), say = fix >= 0 ? fix < FIX[1] ? 'Lifting the wing back' : 'Welding the wing' : told > 0 ? 'Ship repaired. Ready to fly!' : ''; told = max(0, told - dt); if (fx.said !== say) { fx.said = say; if (say) fx.firstChild.textContent = say; ui.classList.toggle('fixing', !!say); } if (say) fx.querySelector('u').style.width = (fix >= 0 ? fix / FIX[2] * 100 : 100) + '%';
    STATIONS.forEach(s => { if (s.off) return; const p = project(s.label), d = hypot(s.at[0] - me.x, s.at[1] - me.y); s.el.classList.toggle('near', d < 2.6); put.push({ el: s.el, w: s.el.offsetWidth / 2, h: 25, x: p[0], y: p[1] }); });
    ui.querySelectorAll('.lb-say').forEach((el, i) => { const c = crew[i], on = !!c.near && !away; if (on !== el.classList.contains('on')) { if (on) el.textContent = c.say(); el.classList.toggle('on', on); } if (on) { const p = project([c.x, c.y, 2.15]); put.push({ el, w: el.offsetWidth / 2, h: el.offsetHeight / 2, x: p[0], y: p[1] }); } });
    // Popisky se drží na obrazovce a nepřekrývají se
    put.forEach(p => { p.x = clamp(p.x, p.w + 8, W - p.w - 8); p.y = clamp(p.y, 84, H - 70); }); put.sort((a, b) => a.y - b.y).forEach((p, i) => { for (let j = 0; j < i; j++) { const o = put[j]; if (abs(o.x - p.x) < o.w + p.w + 6 && abs(o.y - p.y) < o.h + p.h) p.y = o.y + o.h + p.h; } p.el.style.transform = `translate(-50%,-50%) translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; }); }
  function openShop() { Hangar.show(() => {}); }
  function launch() { leaving = 1; onLeave = () => { hide(); onClose = null; startGame(); }; }
  let onLeave = null;
  function hide() { showing = false; cv.style.display = 'none'; ui.classList.remove('on'); UI.setCovered('lobby', false); }
  function close() { if (!showing || leaving) return; leaving = 1; onLeave = () => { hide(); const c = onClose; onClose = null; if (c) c(); }; }

  // ── Výběr lodi a trofeje ────────────────────────────────────────────────────
  // Čísla odpovídají tomu, co loď opravdu umí (player.js)
  const SHIPS = [
    { id: 'scout', name: 'Scout', text: 'The fastest one, great for dodging.', speed: 1.35, lives: 4, dash: 3 },
    { id: 'fighter', name: 'Fighter', text: 'A balanced ship that suits everyone.', speed: 1, lives: 4, dash: 2 },
    { id: 'tank', name: 'Fortress', text: 'Slow, but survives two more hits.', speed: 0.75, lives: 6, dash: 1 },
  ];
  const BOSSES = [
    { id: 'cruiser', name: 'Nemesis, the Living Ship', where: 'Waits after round 4' },
    { id: 'crystal', name: 'Medusa of the Void', where: 'Waits after round 7' },
    { id: 'guardian', name: 'Leviathan of the Horizon', where: 'Waits at the end of the story' },
    { id: 'nautilus', name: 'Nautilus, the Star Eater', where: 'Waits beyond the story and in Endless' },
  ];
  // Dřív se výhry neukládaly; kdo se dostal aspoň do 6. kola, první boss mu padnout musel
  function wins() { const w = Utils.loadJSON('vr_bosses', {}); if (!w.cruiser && Utils.loadJSON('vr_scores', []).some(s => s.round >= 6 && !s.system)) w.cruiser = 1; return w; }
  let trophyKey = '';
  function loadTrophies() { const w = wins(), k = BOSSES.map(b => w[b.id] ? 1 : 0).join(''); if (k === trophyKey) return; trophyKey = k; BOSSES.forEach(b => upload('trophy_' + b.id, LobbyModels.trophy(b.id, !!w[b.id]))); }
  function trophies() {
    return BOSSES.flatMap((b, i) => { const [x, y] = LobbyModels.TROPHY[i], won = trophyKey[i] === '1', at = move(x, y, 0.8 + (won ? 0.05 + sin(now * 1.1 + i * 2) * 0.03 : 0)); return [['trophy_' + b.id, chain(at, rz(-0.15 + (won ? sin(now * 0.35 + i * 1.7) * 0.5 : 0)))], ...(won ? [['halo', move(x, y, 0.785)]] : [])]; });
  }
  function setShip(id) {
    if (id === shipId) return; const L = { scout: [0.012, 0.2, 0.24], fighter: [0.012, 0.075, 0.36], tank: [0.03, 0.2, 0.07] }; if (!L[id]) id = 'fighter';
    if (!shipModels[id]) { const m = LobbyModels.ship(id, L[id], [0.68, 0.6, 0.47], 2.6, 1.35); upload('ship_' + id, m); shipData[id] = m; shipModels[id] = LobbyModels.footprint(m); }
    shipId = id; hull = shipModels[id]; shipDrop = 0; dress();
  }
  function pickShip(id) {
    setShip(id); const p = Utils.loadJSON('vr_player', {}); p.ship = shipId; try { localStorage.setItem('vr_player', JSON.stringify(p)); } catch (e) { /* soukromý režim */ }
    if (typeof refreshMenu === 'function') refreshMenu(); drawPanel();
  }
  function openPanel(kind) { panel = kind; drawPanel(); }
  function closePanel() { panel = ''; ui.querySelector('.lb-panel').className = 'lb-panel'; if (document.activeElement) document.activeElement.blur(); }
  function drawPanel() {
    const el = ui.querySelector('.lb-panel'), w = wins(); el.className = 'lb-panel on ' + panel;
    el.innerHTML = panel === 'pick' ? '<h2>Choose ship</h2><div class="lb-cards">' + SHIPS.map(s => `<button data-ship="${s.id}" class="lb-card${s.id === shipId ? ' sel' : ''}" aria-pressed="${s.id === shipId}"><b>${s.name}</b><span>${s.text}</span><i>Speed<u><s style="width:${Math.round(s.speed / 1.35 * 100)}%"></s></u></i><i>Lives<em>${'♥'.repeat(s.lives)}</em></i><i>Dash<em>${s.dash}×</em></i></button>`).join('') + '</div><button class="lb-ok">Done</button>'
      : '<h2>Trophies</h2><div class="lb-cards four">' + BOSSES.map(b => `<div class="lb-card${w[b.id] ? ' won' : ''}"><b>${w[b.id] ? b.name : 'Unknown boss'}</b><span>${w[b.id] ? `Defeated ${w[b.id]}×` : b.where}</span></div>`).join('') + '</div><button class="lb-ok">Done</button>';
    el.querySelectorAll('[data-ship]').forEach(c => c.addEventListener('click', () => pickShip(c.dataset.ship))); el.querySelector('.lb-ok').addEventListener('click', closePanel);
  }
  function panelKey(dir) { if (panel === 'pick' && dir) { const i = SHIPS.findIndex(s => s.id === shipId); pickShip(SHIPS[(i + dir + SHIPS.length) % SHIPS.length].id); } }

  function show(cb) {
    if (!GFX.on || failed) return Hangar.show(cb);
    try { if (!ready) { init(); buildUI(); } } catch (e) { console.error('The 3D hangar cannot start:', e); failed = true; Wreck.set(false); if (cv) cv.remove(); return Hangar.show(cb); }
    setShip(Utils.loadJSON('vr_player', {}).ship || 'fighter'); shipDrop = 1; fix = -1; told = 0; if (Wreck.on) { me.x = -2.6; me.y = -4.2; me.a = 0.6; } dress(); loadTrophies(); panel = ''; focusK = 0; ui.querySelector('.lb-panel').className = 'lb-panel';
    onClose = cb || null; showing = true; leaving = 0; looking = false; lookK = 0; fade = 1; winT = 0; last = performance.now(); path = []; goal = null; me.vx = me.vy = 0; cv.style.display = 'block'; ui.classList.add('on'); ui.querySelector('.lb-help').textContent = Input.touchSeen || matchMedia('(pointer: coarse)').matches || innerWidth < 600 ? Wreck.on ? 'Your ship is wrecked. Tap Repair ship, it is free' : 'Tap where the pilot should go, or drag your finger' : Wreck.on ? 'Your ship is wrecked. Walk to it and repair it, it is free' : 'Click where the pilot should go, or use WASD'; UI.setCovered('lobby', true);
  }
  // Jeden snímek; volá ho draw() ve hře místo vesmíru
  function frame() {
    const t = performance.now(), d = t - last; if (d < 250) { fa += d; if (++fn === 60) { slow = fa / fn > 26 ? slow + 1 : 0; fa = fn = 0; if (slow > 1 && q > 1) { cap = q - 1; slow = 0; } } } else fa = fn = slow = 0;
    dt = clamp((t - last) / 1000, 0.001, 0.05); last = t; now = (now + dt) % 3600; mark.t = max(0, mark.t - dt * 1.6);
    fade = clamp(fade + (leaving ? dt * 3.2 : -dt * 2.2), 0, 1); step(); if (!leaving) mend();
    try { render(); } catch (e) { console.error(e); failed = true; Wreck.set(false); hide(); Hangar.show(onClose); return; }
    layoutUI(); if (leaving && fade >= 1) { leaving = 0; onLeave(); }
  }
  return { show, frame, close, padInput, get showing() { return showing; }, get ready() { return ready; }, get works() { return GFX.on && !failed; }, debug: { get fix() { return fix; }, set fix(v) { fix = v; },  me, walkTo, free, project, STATIONS, crew, get err() { return gl && gl.getError(); }, get path() { return path; } } };
})();
