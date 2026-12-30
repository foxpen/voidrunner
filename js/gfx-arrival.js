// ─── VOID RUNNER — OBLOHA PŘI PŘÍCHODU BOSSE ────────────────────────────────
// Stejné hvězdy a mlhovina jako jinde, jen se prostor pod nimi ohýbá.
// uMode 1 = rozříznutý vesmír, 2 = stažený pytlík, 3 = balonek, 4 = prasknutí, 5 = vír, který spolkne světlo, a ve tmě se rozsvítí komory ulity.

Shaders.RIFT_FS = Shaders.SKY_FS
  .replace('void main(){', `
uniform vec4 uL,uE; uniform float uMode; uniform sampler2DArray uT;
vec4 tn(vec2 p){ return texture(uT,vec3(p,2.)); }
void main(){
  vec2 px=vec2(uv.x,1.-uv.y)*uRes,p0=px; float S=min(uRes.x,uRes.y),sh=1.,hole=0.; vec3 add=vec3(0.),inside=vec3(0.);
  if(uMode<1.5){                                            // řez: uE = nůž, rozevření, žár, hrot
    vec2 d=uL.zw-uL.xy; float L=length(d); d/=L; vec2 nn=vec2(-d.y,d.x); float t=dot(px-uL.xy,d)/L,s=dot(px-uL.xy,nn)/S,op=uE.y;
    float jag=(tn(vec2(t*.9,.3)).r-.5)*.16*smoothstep(0.,.4,op)+(tn(vec2(t*3.3,.8)).g-.5)*.05*smoothstep(0.,.12,op),bow=sin(clamp(t,0.,1.)*3.14159),w=op*.36*pow(bow,.7);
    float sg=s+jag*bow,ed=abs(sg)-w,on=smoothstep(uE.x+.004,uE.x-.012,t)*smoothstep(-.004,.01,t);
    if(ed>0.){ px-=nn*sign(sg)*w*S*exp(-ed/.26)*.92; sh=1.-.6*exp(-ed*14.)*smoothstep(0.,.12,op)*bow; }
    add+=vec3(1.9,.85,.28)*uE.z*on*exp(-max(ed,0.)*mix(420.,190.,min(op*3.,1.)))+vec3(.75,.24,.05)*uE.z*on*bow*.45*exp(-max(ed,0.)*24.);
    add+=vec3(2.6,2.1,1.5)*uE.w*exp(-length(p0-(uL.xy+d*L*uE.x))/S*34.);
    if(ed<0.&&op>.012){ hole=smoothstep(0.,-.004,ed); vec2 q=(p0-(uL.xy+uL.zw)*.5)/S; float tw=tn(q*.33+uTime*.008).r-.5,n1=tn(q*.42+tw*.4+vec2(0.,uTime*.014)).r,n2=tn(q*.95-tw*.5-uTime*.012).g;
      float fl=smoothstep(.0,-.05-.03*n2,ed);                // tloušťka roztrženého okraje
      inside=mix(vec3(.004,.007,.011),vec3(.060,.026,.014),smoothstep(.42,.68,n1)); inside+=vec3(1.1,.36,.07)*pow(smoothstep(.36,.74,n1*.5+n2*.55),1.6)*1.1+vec3(.16,.050,.012)*exp(-dot(q,q)*5.); inside*=.12+1.1*smoothstep(-w,-w*.25,ed)*smoothstep(-.30,-.06,ed); inside*=mix(vec3(1.),vec3(.75,.95,1.1),.5);
      inside=mix(vec3(.34,.115,.045)*(.35+1.1*n2)*(.5+.5*uE.z),inside,fl); inside+=vec3(1.5,.6,.16)*exp(ed*130.)*uE.z; } }
  else {
    vec2 q=(px-uL.xy)/S; float r=length(q),a=atan(q.y,q.x),n=tn(vec2(a/3.14159,r*.12)).r-.5;
    if(uMode<2.5){                                          // pytlík: záhyby se sbíhají do uzlu
      float k=uE.x,ph=a*15.+n*8.+r*2.,fold=pow(.5+.5*sin(ph),2.5),m=k*exp(-r*1.15);
      float b=a+k*1.7*exp(-r*3.4)+.055*cos(ph)*m,rr=r+m*(.62+.2*fold); px=uL.xy+vec2(cos(b),sin(b))*rr*S;
      sh=(1.-m*.8*(1.-fold))*mix(1.,smoothstep(0.,.13+.05*fold,r),k); add+=(vec3(.055,.165,.185)*fold+vec3(.09,.06,.035)*pow(.5+.5*cos(ph),6.))*m*smoothstep(.015,.14,r)*1.15; add+=vec3(.25,.75,.68)*k*k*.5*exp(-r*30.); }
    else if(uMode<3.5){                                     // balonek: uE = poloměr, napětí, světlo uvnitř
      float te=uE.y,Rb=uE.x*(1.+(.008+.018*te)*sin(a*5.+uTime*(8.+14.*te))+.012*sin(a*3.-uTime*6.));
      if(r<Rb){ float z=sqrt(max(0.,1.-r*r/(Rb*Rb))),fr=pow(1.-z,2.4); vec3 N=vec3(q/Rb,z); vec2 u=q/uE.x; px=uL.xy+q*S*mix(.42,.95,1.-z);
        float bell=max(length(vec2(u.x,(u.y+.10)*1.15))-.36,u.y-.03-.03*cos(u.x*42.)),te2=1.; for(int i=0;i<7;i++){ float f=float(i)-3.; te2=min(te2,abs(u.x-f*.095-.05*sin(u.y*8.+uTime*3.+f*1.7)*smoothstep(0.,.4,u.y))-.022*(1.-u.y*1.4)); }
        float sil=max(smoothstep(.03,-.03,bell),smoothstep(.02,-.01,te2)*step(.0,u.y)*smoothstep(.62,.5,u.y)); add+=vec3(.10,.55,.50)*uE.z*exp(-dot(u,u)*3.6)*(1.-.88*sil)*(.8+.2*sin(uTime*7.)); sh*=1.-.75*sil*uE.z;
        add+=vec3(.12,.46,.46)*fr*1.25+vec3(.95,1.,.98)*(pow(max(dot(N,normalize(vec3(-.5,-.6,.62))),0.),70.)*.9+pow(max(dot(N,normalize(vec3(.55,.6,.45))),0.),14.)*.07);
        float c1=tn(q*.62+.2).r,c2=tn(q*1.5+.6).g; add+=vec3(.9,1.5,1.35)*smoothstep(.028,.0,abs(c1-.5+(c2-.5)*.25))*smoothstep(.55,1.,te)*(.4+.6*fr); }
      else { float e=r-Rb; px-=q/r*S*Rb*.55*exp(-e*6.); sh=1.-.6*exp(-e*16.); } }
    else if(uMode>4.5){                                     // vír: uE = síla, otočení, kolik komor už svítí, tma
      n=textureLod(uT,vec3(a/3.14159,r*.12,2.),2.).r-.5; float k=uE.x,b=a+k*(2.9*exp(-r*2.1)+.35)+uE.y*exp(-r*1.5),rr=r*(1.+k*.75*exp(-r*1.3))+k*.10*n; px=uL.xy+vec2(cos(b),sin(b))*rr*S;
      float arm=pow(.5+.5*cos(a*2.+log(r+.03)*5.2+uE.y*2.6+n*3.),5.),dk=smoothstep(.07*k,.07*k+.20,r+n*.06);
      sh=mix(1.,dk,k)*(1.-uE.w*.93); add+=(vec3(.95,.60,.28)*arm*smoothstep(.75,.12,r)*smoothstep(.05,.17,r)*.62+vec3(1.2,.86,.52)*exp(-abs(r-.13-.02*n)*34.)*.55)*k*(1.-uE.w);
      if(uE.z>0.){ float Ro=.36,rq=max(r/Ro,.012),an=a-2.6,T=(log(rq)/.13933-an)/6.28318,j=ceil(T),f=j-T,q=an+6.28318*j;
        if(q<=0.){ float c=q*2.07+(f-.5)*(f-.5)*1.5,id=floor(c),cu=c-id-.5,lit=smoothstep(0.,1.,uE.z*38.+id),fresh=exp(-max(0.,uE.z*38.+id)*.55),wall=max(abs(cu)*1.02-.36,abs(f-.44)-.31),in1=smoothstep(.05,-.03,wall); vec2 e=vec2(cu*1.2,f-.44); float hh=h1(vec2(id,3.7));
          vec3 sc=mix(vec3(1.,.70,.36),vec3(.60,.86,1.),step(.62,hh)); add+=sc*lit*in1*(1.9*exp(-dot(e,e)*36.)+.20*exp(-dot(e,e)*6.)+.10+1.3*fresh)+vec3(.62,.46,.28)*lit*(1.-in1)*(.13+.5*fresh)*smoothstep(1.,.8,f); } }
    }
    else {                                                  // prasknutí: rázová vlna a cáry blány
      float t=uE.x,j=(tn(vec2(a*.75,.2)).r-.5)*.55+(tn(vec2(a*2.6,.6)).g-.5)*.2,e=r-mix(.42,2.6,t); px-=q/max(r,.01)*S*.2*(1.-t)*exp(-e*e*30.);
      // Prostor se rozletí na ostré střepy
      { vec2 g=q*5.5,b=floor(g),cc=vec2(0.); float d1=9.,d2=9.; for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 k=b+vec2(float(x),float(y)); vec2 s=k+.15+.7*vec2(h1(k+1.3),h1(k+6.1)); float d=length(g-s); if(d<d1){ d2=d1; d1=d; cc=s; } else if(d<d2) d2=d; }
        float hh=h1(cc),fade=pow(1.-t,1.5),ln=smoothstep(.10*(1.-t)+.02,.0,d2-d1); px+=(vec2(hh,h1(cc+3.))-.5)*S*.34*fade; sh=1.; add+=vec3(.55,1.25,1.15)*ln*fade*(.5+.9*exp(-r*1.4))+vec3(.20,.55,.52)*step(.62,hh)*fade*.35; }
      float f=e+j*(.4+t); add+=vec3(.35,1.,.92)*exp(-abs(f)*mix(26.,9.,t))*(1.-t)*1.1+vec3(.55,1.2,1.1)*exp(-r*3.2)*pow(1.-t,3.)*1.3; sh+=.5*(1.-t)*exp(-e*e*20.); } }
  vec2 wuv=vec2(px.x/uRes.x,1.-px.y/uRes.y); wuv=1.-abs(1.-mod(wuv,2.));`)
  .replace('vec4 b=texture(uBG,uv); vec2 px=vec2(uv.x,1.-uv.y)*uRes; vec3 s=vec3(0.);', 'vec4 b=textureLod(uBG,wuv,0.); vec3 s=vec3(0.);')
  .replace('o=vec4(bg+s*b.a*b.a*(1.-uMute*.3),0.);', 'o=vec4(mix((bg+s*b.a*b.a)*sh+add,inside,hole),0.);');
