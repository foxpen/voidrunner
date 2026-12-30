// ─── VOID RUNNER — OBLOHA V DALŠÍCH SYSTÉMECH ───────────────────────────────
// Místo černé díry má každé prostředí vlastní velký objekt. Mlhovina a šumy jsou
// stejné jako u hlavního pozadí. uRealm: 1 dvě slunce, 2 obr s prstenci,
// 3 rozbitá stanice, 4 pulzar, 5 živý útes.

Shaders.REALM_FS = Shaders.BG_FS.split('vec3 disk(')[0] + 'vec3 nebula(' + Shaders.BG_FS.split('vec3 nebula(')[1].split('void main(){')[0] + `
uniform int uRealm;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float ridge(float n){ return 1.-abs(n*2.-1.); }

// Slunce: zrnitý povrch, skvrny a koróna z paprsků. a = kolik zakrývá
vec3 sunny(vec2 p,float R,vec3 hot,vec3 mid,float sd,out float a){
  float r=length(p)/R,an=atan(p.y,p.x)/6.28318; vec3 c=vec3(0.); a=smoothstep(1.01,.985,r);
  if(r<1.02){ float z=sqrt(max(0.,1.-r*r)); vec2 u=p/R*(.62/(.45+.55*z))+sd;
    float w=tn(u*.45+uTime*.002).g-.5,n=tn(u*.55+w*.3+vec2(uTime*.004,0.)).r*.62+tn(u*1.7-w*.4-vec2(uTime*.006,0.)).g*.42,b=tn(u*vec2(1.3,1.1)+w).b;
    c=mix(mid*.5,hot,smoothstep(.34,.70,n*.8+b*.2)); c=mix(c,mid*.16,smoothstep(.60,.70,tn(u*.62+w*.5+.31).r)*.8);
    c*=.30+.80*pow(z,.6); c+=mid*pow(1.-z,3.)*.9; c*=a; }
  float d=max(r-1.,0.),ray=tn(vec2(an*3.+sd,d*.16-uTime*.010)).r*.75+tn(vec2(an*9.+sd,d*.34-uTime*.018)).b*.45;
  float loops=smoothstep(.05,.0,abs(d-.05-.16*tn(vec2(an*5.+sd*2.,uTime*.006)).r*smoothstep(.45,.7,tn(vec2(an*2.+.3,sd)).g)))*(1.-a);
  return c+(mid*exp(-d*4.2)*.75*(.25+ray)+mid*exp(-d*1.15)*.13+hot*loops*.35*exp(-d*3.))*(1.-a*.9);
}
vec3 suns(vec2 p,out float tr){
  float a,b,t=uTime*.06; vec2 q=vec2(2.05*cos(t+2.6),.62*sin(t+2.6)-.55);
  vec3 c=sunny(p,1.,vec3(1.35,1.02,.62),vec3(1.,.50,.16),.13,a),e=sunny(p-q,.30,vec3(1.05,1.18,1.25),vec3(.36,.72,.92),.71,b);
  // Proud plazmatu z velkého slunce do malého
  vec2 d=normalize(q),n=vec2(-d.y,d.x); float L=length(q),s=dot(p,d)/L,y=dot(p,n)-.34*sin(clamp(s,0.,1.)*3.1416)*sign(q.x)*-1.,w=mix(.15,.035,smoothstep(.3,1.,s));
  float fl=tn(vec2(s*1.1-uTime*.05,y*1.4+.2)).r*.7+tn(vec2(s*3.-uTime*.09,y*3.)).b*.5,str=exp(-y*y/(w*w))*smoothstep(.30,.48,s)*smoothstep(1.02,.86,s)*fl;
  tr=(1.-a)*(1.-b); return mix(c,vec3(0.),b)+e+vec3(1.15,.66,.30)*str*1.1*(1.-a);
}

// Obr s prstenci: pruhy, víry, stín prstence na planetě i planety na prstenci
vec3 giant(vec2 p,out float tr){
  vec3 L=normalize(vec3(-.72,-.42,.42)); vec2 q=rot(-.36)*p; float r=length(p),flat_=.26; vec2 e=vec2(q.x,q.y/flat_); float rr=length(e);
  vec3 col=vec3(0.); tr=1.; float a=smoothstep(1.004,.992,r);
  if(r<1.01){ float z=sqrt(max(0.,1.-r*r)); vec3 N=vec3(p,z); float lat=q.y*.965+z*.26,lon=atan(q.x,z)/6.28318+uTime*.0016;
    vec2 w=vec2(tn(vec2(lon*2.,lat*.55)).g-.5,tn(vec2(lon*4.+.3,lat*1.3)).r-.5); float la=lat+w.x*.10+w.y*.045;
    float b1=tn(vec2(la*.62+.11,.37)).r,b2=tn(vec2(la*1.9+.4,.71)).g,fine=tn(vec2(lon*3.+w.x*.6,la*5.)).b;
    vec3 c=mix(vec3(.56,.40,.26),vec3(.93,.84,.66),smoothstep(.36,.62,b1)); c=mix(c,vec3(.36,.52,.52),smoothstep(.50,.68,b2)*.62); c*=.78+fine*.42;
    vec2 v=vec2((lon-uTime*.0016+.055)*5.2,(lat-.34)*3.1); float vr=length(v); if(vr<1.){ float sw=tn(rot(vr*5.-uTime*.05)*v*.35+.2).r; c=mix(c,mix(vec3(.78,.46,.24),vec3(1.,.90,.72),smoothstep(.35,.65,sw)),smoothstep(1.,.65,vr)*.9); }
    float nl=dot(N,L),d=smoothstep(-.12,.75,nl+(fine-.5)*.08); float sh=dot(vec2(q.x,q.y+z*.30),vec2(0.,1.)),rs=smoothstep(.10,.13,sh)*smoothstep(.34,.29,sh);
    c*=(.030+d*1.06)*(1.-rs*.62*d); c+=vec3(.42,.70,.76)*pow(1.-z,2.6)*(.08+smoothstep(-.35,.5,nl)*.75); col=c*a; tr=1.-a; }
  col+=vec3(.30,.55,.62)*exp(-max(r-1.,0.)*16.)*(1.-a)*smoothstep(-.6,.7,dot(normalize(p),L.xy))*.55;
  if(rr>1.28&&rr<2.62){ float an=atan(e.y,e.x)/6.28318; float g=tn(vec2(rr*1.35,.21)).r*.6+tn(vec2(rr*5.2,.63)).b*.55,gr=tn(vec2(an*26.+uTime*.004/rr*6.,rr*2.2)).a; float k=smoothstep(1.28,1.36,rr)*smoothstep(2.62,2.42,rr)*smoothstep(.36,.66,g)*(1.-.92*smoothstep(.035,.0,abs(rr-2.02)-.03)); k*=.72+.42*gr;
    vec2 sd=vec2(q.x,q.y/flat_); vec2 l2=normalize(rot(-.36)*L.xy*vec2(1.,1.6)); float al=dot(sd,-l2),off=abs(dot(sd,vec2(-l2.y,l2.x))),shade=1.-.93*step(0.,al)*smoothstep(1.06,.92,off);
    float front=step(0.,q.y),vis=front+(1.-front)*(1.-a); vec3 rc=mix(vec3(.52,.43,.33),vec3(.96,.90,.78),g)*(.10+.95*shade); float o1=k*vis*.86; col=mix(col,rc*.92,o1); tr*=1.-o1; }
  return col;
}

// Rozbitá stanice: obří prstenec s paprsky, kus z něj chybí, uprostřed dohořívá hvězda
vec3 yard(vec2 p,out float tr){
  vec3 col=vec3(0.); tr=1.; vec2 q=rot(.42)*p; float R0=length(p);
  float st=tn(vec2(atan(p.y,p.x)/6.28318*3.,R0*.2-uTime*.006)).r; col+=vec3(1.05,.72,.30)*(exp(-R0*R0*60.)*1.6+exp(-R0*5.)*.42*(.4+st)+exp(-R0*1.5)*.10);
  for(int i=0;i<2;i++){ float f=float(i),sq=.40; vec2 e=vec2(q.x,(q.y-(f-.5)*.13)/sq); float rr=length(e),an=atan(e.y,e.x)/6.28318+.5; an+=uTime*.0012;
    float N=72.,id=floor(an*N),fx=fract(an*N),hid=h1(vec2(id,3.)); float gap=smoothstep(.045,.0,abs(fract(an+.12)-.5)-.085-.03*tn(vec2(rr*2.,an*3.)).r),lost=step(.90,hid);
    float w=.105+.03*step(.6,h1(vec2(floor(an*12.),7.))),b=smoothstep(w,w-.012,abs(rr-1.)); float cut=max(gap,lost*.9);
    float spoke=0.; if(i==1){ float sa=fract(an*6.)-.5; spoke=smoothstep(.020,.012,abs(sa)*rr)*step(.13,rr)*step(rr,.93)*step(.34,h1(vec2(floor(an*6.),11.))); spoke=max(spoke,smoothstep(.17,.155,rr)*step(.08,rr)); }
    float k=max(b*(1.-cut),spoke); if(k<=0.) continue;
    float rib=smoothstep(.10,.0,min(fx,1.-fx)),pan=.55+.45*h1(vec2(id,floor((rr-1.+w)/w*3.))),lit=smoothstep(.25,-.9,(rr-1.)/w)*.9+.1,win=step(.80,h1(floor(vec2(an*N*7.,(rr-1.)*90.))))*step(.55,hid)*b;
    vec3 c=mix(vec3(.030,.036,.034),vec3(.62,.44,.22),lit*pan*(1.-rib*.7)*(f>.5?.62:.42)*(1.-spoke*.5)); c+=vec3(1.1,.78,.36)*win*.55*(.6+.4*sin(uTime*.7+id*4.)); c+=vec3(1.2,.55,.16)*smoothstep(.10,.0,abs(gap-.5))*b*.35;
    col=mix(col,c,k); tr*=1.-k; }
  // Úlomky kolem díry
  vec2 g=q*16.+vec2(uTime*.02,0.),gi=floor(g),gf=fract(g)-.5; float hh=h1(gi+2.),nr=exp(-pow(length(q-vec2(1.02,-.02))*1.25,2.)); float sz=.10+.22*h1(gi+9.); vec2 gd=rot(hh*6.+uTime*.05)*(gf-(vec2(h1(gi),h1(gi+4.))-.5)*.4); float ch=step(1.-nr*.75,hh)*smoothstep(sz,sz-.06,max(abs(gd.x),abs(gd.y)*1.8));
  col=mix(col,mix(vec3(.03,.034,.03),vec3(.55,.38,.18),h1(gi+6.)*.7),ch); tr*=1.-ch; return col;
}

// Pulzar: jádro, dva otáčivé světelné kužely, siločáry a vlákna staré exploze
vec3 pulsar(vec2 p,out float tr){
  float t=uTime*.34; vec3 ax=normalize(vec3(cos(t),.62+.20*sin(t),sin(t)*.9)); vec2 d2=ax.xy; float fl=length(d2); vec2 d=d2/max(fl,.001),n=vec2(-d.y,d.x);
  float r=length(p),an=atan(p.y,p.x)/6.28318; vec2 w=vec2(tn(p*.10+.2).g,tn(p*.10+.6).g)-.5; float ro=r+w.x*1.2;
  float f1=ridge(tn(p*.17+w*.55+uTime*.0012).r),f2=ridge(tn(p*.36-w*.5-uTime*.0015).g); float shell=smoothstep(3.6,1.7,ro)*smoothstep(.25,1.3,ro);
  vec3 col=mix(vec3(.07,.34,.42),vec3(1.0,.70,.38),smoothstep(1.2,3.0,ro+w.y))*(pow(f1,9.)*.62+pow(f2,12.)*.42)*shell+vec3(.05,.17,.22)*exp(-r*.8)*(.5+f1*.5);
  float s=dot(p,d),y=abs(dot(p,n)),k=abs(s),cone=.028+k*.115,dust=.45+.9*tn(vec2(k*.16-uTime*.03,y*.35+s*.02)).r; float side=s>0.?1.+ax.z*.5:1.-ax.z*.5;
  col+=vec3(.70,1.02,1.12)*exp(-y*y/(cone*cone))*exp(-k*.34)*dust*side*fl*.95*smoothstep(0.,.12,k)+vec3(.5,.9,1.)*exp(-y*y/(cone*cone*.07))*exp(-k*.55)*side*fl*.6;
  float th=atan(y,k),sn=sin(th); float dip=r/max(sn*sn,.002),ln=0.; for(int i=0;i<3;i++){ float q=.62+float(i)*.55; ln+=smoothstep(.055,.0,abs(dip-q)/max(1.,1.2/max(sn,.12)))*(1.-float(i)*.24); } col+=vec3(.26,.62,.72)*ln*.30*exp(-r*.7);
  col+=vec3(1.25,1.4,1.45)*exp(-r*r*420.)*2.4+vec3(.45,.85,1.)*(exp(-r*9.)*.8+exp(-r*2.6)*.16); tr=1.-smoothstep(.09,.05,r); return col;
}

// Živý útes: temné sloupy s rozsvícenými okraji ve třech vrstvách a rozptýlené spory
vec3 reef(vec2 m,vec2 nf,vec2 lp,vec3 back,out float tr){
  vec3 col=back; tr=1.; vec2 v=uv-vec2(.5); float asp=uRes.x/uRes.y; vec2 s=vec2(uv.x*asp,1.-uv.y);
  float ld=length(s-lp); col+=vec3(.95,.72,.30)*(exp(-ld*3.4)*.42+exp(-ld*9.)*.55);
  for(int i=0;i<3;i++){ float f=float(i),z=.62+f*.34; vec2 q=(m+nf*(f*1.8))*z+f*3.7; vec2 w=vec2(tn(q*vec2(.55,.20)+f).g,tn(q*vec2(.7,.3)+.4).r)-.5;
    float up=abs(s.y-.5)*2.; float c=tn(vec2(q.x*.62+w.x*.34+f*.27,q.y*.13+w.y*.05)).r*.72+tn(vec2(q.x*1.6+w.x*.5,q.y*.42)).g*.36; float th=.655-f*.012-up*up*.17,e=c-th,k=smoothstep(-.004,.018,e);
    float toL=clamp(1.-ld*.75,0.,1.),rim=smoothstep(.075,.0,abs(e-.012))*(.25+toL*1.1),tex=tn(q*vec2(1.5,.8)+w).b;
    vec3 body=mix(vec3(.004,.016,.016),vec3(.020,.082,.070),tex*(1.-f*.22))*(1.-f*.12)+vec3(.80,.56,.20)*rim*(.42-f*.06)*(.5+tex)+vec3(.05,.46,.36)*smoothstep(.20,.03,e)*.16;
    vec2 g=q*(26.+f*8.),gi=floor(g),gf=fract(g)-.5; float hh=h1(gi+f*7.),sp=smoothstep(.16,.02,length(gf-(vec2(h1(gi+3.),h1(gi+5.))-.5)*.6))*step(.90,hh)*(.5+.5*sin(uTime*1.3+hh*70.)); body+=mix(vec3(.25,1.05,.78),vec3(1.1,.78,.34),step(.965,hh))*sp*.85*smoothstep(.0,.05,e);
    col=mix(col,body,k); tr*=1.-k; }
  return col;
}

void main(){
  vec2 px=vec2(uv.x,1.-uv.y)*uRes,p=(px-uBH.xy)/uBH.z; float tr=1.,R=length(p);
  vec2 m=(px+uOff*.05)/uRes.y,nf=uOff*.06/uRes.y; float lit=exp(-R*.42)*uBH.w*.8; vec3 neb=nebula(m,nf,uScroll,lit),col=vec3(0.);
  if(uRealm==1) col=suns(p,tr); else if(uRealm==2) col=giant(p,tr); else if(uRealm==3) col=yard(p,tr); else if(uRealm==4) col=pulsar(p,tr);
  else { vec3 c=reef(m,nf,uBH.xy/uRes.y,neb,tr); col=(c-neb*tr); }
  col*=uBH.w; tr=mix(1.,tr,uBH.w);
  if(uBoss>0.){ vec2 k=(px-uRes*vec2(.5,.4))/uRes.y; float rr=length(k)+.02,an=atan(k.y,k.x)/6.28318; float v=tn(vec2(an*2.+uTime*.012+rr*.5,.16/rr+uTime*.045)).r*.65+tn(vec2(an*4.-uTime*.01,.3/rr+uTime*.08)).b*.4;
    neb=mix(neb,mix(uC0*.6,mix(uC1,uC2,smoothstep(.4,.9,rr)),smoothstep(.42,.72,v))*(.25+rr*1.1),uBoss*.55); }
  o=vec4(max(col,0.)+neb*tr,tr);
}`;
