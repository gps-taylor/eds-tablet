/* VisionAid vision engine (WebGL2)
   One picture, two sets of eyes, one dividing line.
   Refractive blur is computed from dioptres, pupil size and per-pixel distance.
   Field loss follows the point of gaze and is filled in, not blacked out. */
(function () {
'use strict';

/* Parameter layout. Every condition is just a set of these numbers. */
const KEYS = [
  'sph','cyl','axis','acc',          // spectacle error (D, D, deg) and focusing power left (D)
  'pupil','ghost','ghostA','tear',   // pupil mm; corneal ghosting; tear-film breakup
  'haze','yellow','fade','desat',    // lens scatter, lens yellowing, contrast loss, colour loss
  'glare','star','halo','rings',     // light veil, spikes, single halo, concentric rings
  'cen','cenR','warp','smudge',      // central loss, radius in degrees, line distortion, dark smudge
  'arcI','arcS','tunnel','night',    // lower / upper arc loss, tunnel (0-1), poor dark vision
  'patch','swell','float','bleed',   // retinal patches, macular swelling, floaters, haemorrhage
  'flash','curtain','cvd','cvdT',    // flashes, detachment curtain, colour deficiency amount, type
  'crowd','split','dim','_'          // amblyopic jumble, foveal splitting, dimming
];
const N4 = KEYS.length / 4;
const BASE = { acc: 4, pupil: 3.5, cenR: 5 };
const vec = o => { const a = new Float32Array(KEYS.length); KEYS.forEach((k, i) => a[i] = (o && o[k] != null) ? o[k] : (BASE[k] || 0)); return a; };

const VS = `#version 300 es
in vec2 a; out vec2 p; void main(){ p=vec2(a.x*.5+.5,.5-a.y*.5); gl_Position=vec4(a,0.,1.);} `;

const FS = `#version 300 es
precision highp float; precision highp int;
in vec2 p; out vec4 o;
uniform sampler2D uT,uD,uN,uF;
uniform vec4 uP[${N4 * 2}];
uniform vec4 uCrop;      // image rect shown on screen
uniform vec2 uTex,uRes,uGaze,uTilt,uDist,uFl;
uniform float uFov,uWipe,uTime,uReveal,uNight,uFar,uIsCam,uSoft; uniform int uTaps;
uniform vec4 uL[6]; uniform vec3 uLc[6]; uniform int uNL;
const float PI=3.14159265;
vec4 bic(vec2 uv,float l){            // smooth lookup in a small mip level
  l=clamp(l,0.,9.); vec2 s=max(uTex/exp2(l),vec2(1.)); vec2 q=uv*s-.5; vec2 f=fract(q); q-=f;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6., w1=(4.-6.*f*f+3.*f*f*f)/6., w3=f*f*f/6., w2=1.-w0-w1-w3;
  vec2 g0=w0+w1,g1=w2+w3,h0=(q-.5+w1/g0)/s,h1=(q+1.5+w3/g1)/s;
  return (textureLod(uT,vec2(h0.x,h0.y),l)*g0.x+textureLod(uT,vec2(h1.x,h0.y),l)*g1.x)*g0.y
        +(textureLod(uT,vec2(h0.x,h1.y),l)*g0.x+textureLod(uT,vec2(h1.x,h1.y),l)*g1.x)*g1.y; }
float ns(vec2 x){ return texture(uN,x).r; }
float fbm(vec2 x){ return ns(x)*.55+ns(x*2.03+.31)*.28+ns(x*4.1+.7)*.17; }
float depth(vec2 uv){ return uIsCam>.5?uFar:mix(uDist.x,uDist.y,textureLod(uD,uv,0.).r); }
float ss(float a,float b,float x){ return smoothstep(a,b,x); }

/* How much of the picture is missing at this angle from where the eye points. x: loss, y: how dark the gap reads */
vec2 field(vec2 d,int i){
  vec4 C=uP[i+4],A=uP[i+5],R=uP[i+6],F=uP[i+7];
  float r=length(d); float n=ns(d*.0065+.13)*.7+ns(d*.014+.51)*.3-.5, n2=ns(d*.024+.4)-.5; float ang=atan(d.y,d.x);
  float loss=0.,dark=0.;
  if(C.x>0.){ float rr=C.y*(1.+n*.8+n2*.28); float l=(1.-ss(rr*.35,rr*1.5,length(d*vec2(.9,1.05)+vec2(.5,-.3))))*C.x; loss=max(loss,l); dark=max(dark,l*C.w); }
  // nerve-fibre arcs: start at the blind spot, sweep above or below fixation, stop at the horizontal
  for(int k=0;k<2;k++){ float s=k==0?-1.:1.; float a=k==0?A.x:A.y; if(a<=0.)continue;
    float y=d.y*s+n*7.+n2*1.6; float hor=ss(mix(.6,-3.2,ss(.55,1.,a)),mix(5.,1.2,ss(.5,1.,a)),y);
    float inner=mix(10.5,4.4,a)*(1.+n*.5)+n2*1.6, outer=mix(15.,75.,ss(.12,.95,a))*(1.+n*.5);
    float band=ss(inner,inner+mix(5.,4.,a),r)*(1.-ss(outer,outer+10.,r));
    float side=ss(-.5,.6,1.05+a*2.4-abs(ang*s-1.0+.5*(1.-a)));
    float l=hor*band*side*ss(0.,.42,a); loss=1.-(1.-loss)*(1.-clamp(l,0.,1.)); }
  if(A.z>0.){ float t=A.z; float inr=mix(26.,5.5,t)*(1.+n*.7), outr=mix(27.,90.,ss(.15,.75,t))*(1.+n*.3);
    float l=ss(inr,inr+mix(9.,6.,t),r)*(1.-ss(outr,outr+10.,r))*ss(0.,.25,t); loss=max(loss,l); dark=max(dark,l*.62); }
  if(R.x>0.){ vec2 e=mat2(.8,.6,-.6,.8)*d+vec2(ns(d*.02)-.5,ns(d*.02+.4)-.5)*7.; float b=ns(e*.0085+.37),c=ns(e.yx*.019+.83); float q=b*.6+c*.4; float l=ss(.68-.25*R.x,.93-.26*R.x,q)*ss(.5,5.,r+R.x*2.); l*=min(1.,R.x*1.8); loss=max(loss,l*.86); dark=max(dark,l*.38); }
  if(F.y>0.){ float edge=mix(46.,-6.,F.y)+n*9.+sin(uTime*.5+d.y*.06)*.7; float l=ss(edge-3.5,edge+3.5,d.x*.86+d.y*.5); loss=max(loss,l); dark=max(dark,l*.93); }
  return vec2(clamp(loss,0.,1.),clamp(dark,0.,1.)); }

vec3 toS(vec3 c){ c=max(c,0.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }

void main(){
  bool B=p.x>uWipe; int i=B?${N4}:0;
  vec4 R0=uP[i],R1=uP[i+1],R2=uP[i+2],R3=uP[i+3],R4=uP[i+4],R5=uP[i+5],R6=uP[i+6],R7=uP[i+7],R8=uP[i+8];
  vec2 uv=uCrop.xy+p*uCrop.zw;
  if(uIsCam<.5){ float z=textureLod(uD,uv,0.).r; uv+=(z-.4)*uTilt; }
  vec2 asp=vec2(1.,-uTex.y/uTex.x); vec2 dg=uFov*asp; vec2 d=(uv-uGaze)*dg; float r=length(d);
  vec2 clearUV=uv;
  // distortion of the retina itself
  float wz=0.;
  if(R4.z>0.){ wz=exp(-pow(r/max(R4.y*1.5,5.),2.)); vec2 g=vec2(ns(d*.019+.1)-.5,ns(d*.019+.6)-.5)+.22*vec2(ns(d*.045+.2)-.5,ns(d*.045+.8)-.5); uv+=g*min(R4.z,1.)*wz*2.7/dg; }
  if(R8.y>0.){ float a=atan(d.y,d.x); float sp=sin(a*8.+ns(d*.02)*6.)*exp(-pow(r/7.,2.)); uv+=normalize(d+.001)*sp*R8.y*.30/dg; }
  if(R8.x>0.){ float cz=exp(-pow(r/13.,2.)); vec2 g=vec2(ns(d*.034+.05),ns(d*.034+.55))-.5; vec2 g2=vec2(ns(d*.075+.25),ns(d*.075+.75))-.5; uv+=(g*1.15+g2*.5)*R8.x*(.4+.6*cz)/dg; }
  vec2 fl=field(d,i); float loss=fl.x;

  // residual focus error in dioptres at this distance
  float D=depth(uv); float x=D+R0.x+R0.y*.5; float res=x>0.?max(0.,x-R0.w):x;
  float th=radians(R0.z+90.); vec2 nn=vec2(cos(th),sin(th)); float c2=R0.y*.5;
  mat2 M=mat2(res-c2,0.,0.,res-c2)+R0.y*mat2(nn.x*nn.x,nn.x*nn.y,nn.x*nn.y,nn.y*nn.y);
  float half_=R1.x*(1.+.6*uNight)*.0005*57.2958;             // degrees of blur radius per dioptre
  float tear=0.;
  if(R1.w>0.){ float cyc=fract(uTime/5.2); float bl=ss(.0,.05,cyc)*(1.-ss(.965,1.,cyc)); float grow=ss(.12,.9,cyc);
    tear=R1.w*(ss(.62-.34*grow,.86-.3*grow,fbm(p*vec2(.34,.3)+.11*floor(uTime/5.2)))*.95+.10)*bl; }
  float iso=loss*2.1+R6.y*exp(-pow(r/7.5,2.))*.75+tear*.8+R2.x*.13+R8.y*exp(-pow(r/8.,2.))*.42+R8.x*.2+R4.x*exp(-pow(r/(R4.y*1.6),2.))*.35;
  // sample the blur disc
  float rad=(abs(res)+abs(R0.y))*half_+iso+R1.y*.95; float px=uTex.x/uFov;
  float lod=clamp(log2(max(1.,1.55*rad*px/sqrt(float(uTaps)))),0.,8.); float lod0=max(0.,log2(uCrop.z*uTex.x/uRes.x)-.25);
  vec3 col=vec3(0.); float W=0.; float rc=max(abs(res)*half_,.0001); float jit=texture(uN,gl_FragCoord.xy/256.).g*6.283;
  if(rad*px<.6){ col=textureLod(uT,uv,lod0).rgb; }
  else for(int k=0;k<uTaps;k++){
    float f=(float(k)+.5)/float(uTaps),q=sqrt(f),an=float(k)*2.39996+jit*.12; vec2 pu=vec2(cos(an),sin(an))*q;
    vec2 off=(M*pu)*half_+pu*iso;
    if(R1.y>0.){ int g=k%4; vec2 gd=vec2(cos(R1.z),sin(R1.z)),gp=vec2(-gd.y,gd.x);
      off+=R1.y*(g==0?vec2(0.):g==1?gd*1.15:g==2?gd*2.0+gp*.45:gd*.75-gp*.8)+R1.y*gd*q*q*.38; }
    vec2 su=uv+off/dg; float w=1.;
    if(uIsCam<.5&&abs(res)>.15){ float Ds=mix(uDist.x,uDist.y,textureLod(uD,su,0.).r); float xs=Ds+R0.x+R0.y*.5; float rs=abs(xs>0.?max(0.,xs-R0.w):xs)*half_;
      w=Ds<=D+.12?1.:clamp((rs/rc-q)*3.+1.,.02,1.); }
    if(R1.y>0.&&(k%4)!=0) w*=(k%4)==1?.8:.5;
    col+=textureLod(uT,su,max(lod,lod0)).rgb*w; W+=w; }
  if(W>0.)col/=W;

  // where sight is lost the brain fills in from the surroundings
  if(loss>.002){ vec2 wob=vec2(fbm(d*.02+.2)-.5,fbm(d*.02+.7)-.5)*5./dg; float L=log2(uTex.x/uFov*7.);
    vec3 fill=mix(bic(uv+wob,L-1.),bic(uv-wob*1.4,L+.4),.5).rgb; float g=dot(fill,vec3(.2126,.7152,.0722));
    fill=mix(fill,vec3(g),.24)*(1.-.10*loss); fill=mix(fill,vec3(g*mix(.30,.05,ss(.86,.93,fl.y))+.010),fl.y);
    col=mix(col,fill,ss(.12,.8,loss)); }

  // lamps and headlights: too bright for the photo, so drawn as light
  vec3 lit=vec3(0.); mat2 Mi=M*half_; float det=Mi[0][0]*Mi[1][1]-Mi[0][1]*Mi[1][0];
  for(int k=0;k<uNL;k++){ vec4 L=uL[k]; vec2 e=(uv-L.xy)*dg; float rr=length(e); float a=atan(e.y,e.x);
    vec3 c=vec3(0.); float s0=L.w;
    float big=max(abs(res-c2),abs(res+c2))*half_+iso*.6;
    if(big>s0*.7){ mat2 Q=mat2(Mi[0][0]+sign(res+.0001)*(s0+iso*.6),Mi[0][1],Mi[1][0],Mi[1][1]+sign(res+.0001)*(s0+iso*.6)); vec2 v=inverse(Q)*e; float disc=1.-ss(.86,1.06,length(v)); float ar=max(abs(determinant(Q)),.002);
      c+=disc*(.82+.18*ss(.6,.95,length(v)))*L.z*clamp(s0*s0*9./ar,.05,2.2); }
    else c+=L.z*1.3*exp(-pow(rr/s0,2.));
    float gl=R3.x; c+=L.z*(.012+gl*.62)*s0*s0/(rr*rr*.5+s0*s0*2.)*(.35+gl);
    c+=L.z*gl*.17*exp(-rr/(4.+8.*gl));
    if(R3.y>0.){ float sp=pow(.5+.5*cos(a*11.+sin(a*3.+float(k))*2.6),14.)+.7*pow(.5+.5*cos(a*17.+1.3+float(k)),22.); c+=L.z*R3.y*sp*(.5*exp(-rr/(1.6+5.*R3.y))); }
    if(R3.z>0.){ c+=L.z*R3.z*.30*exp(-pow((rr-3.)/.65,2.))*vec3(1.,.94,.86)+L.z*R3.z*.12*exp(-pow((rr-3.9)/.5,2.))*vec3(1.,.7,.5); }
    if(R3.w>0.){ float ring=.5+.5*cos(rr*5.2); c+=L.z*R3.w*.40*ring*ring*exp(-pow(rr/2.1,2.)); }
    if(R1.y>0.){ vec2 gd=vec2(cos(R1.z),sin(R1.z)); for(int g=1;g<4;g++){ vec2 q=e-gd*R1.y*float(g)*1.0-vec2(-gd.y,gd.x)*R1.y*(g==2?.5:-.35); c+=L.z*.5*exp(-pow(length(q)/(s0*1.3),2.)); } }
    if(tear>0.) c+=L.z*tear*.35*exp(-rr/3.);
    lit+=c*uLc[k]; }
  // glare from anything bright in the frame
  if(R3.x>0.||R3.z>0.){ vec3 b=max(bic(uv,log2(px*2.2)).rgb-.62,0.)*1.1+max(bic(uv,log2(px*5.)).rgb-.5,0.)*.9; lit+=b*(R3.x+R3.z*.3); }
  col+=lit*(1.-loss*.92);

  // the lens: scatter, yellowing, contrast
  vec3 av=textureLod(uT,vec2(.5),9.).rgb, loc=bic(uv,log2(px*9.)).rgb;
  if(R2.x>0.){ vec3 veil=mix(av,loc,.55); float vl=dot(veil,vec3(.33)); veil=mix(veil,vec3(vl),.5)*1.08+.03*(1.-uNight); col=mix(col,veil,R2.x*.66); }
  if(R2.y>0.) col*=mix(vec3(1.),vec3(.93,.74,.33),R2.y);
  if(R2.z>0.) col=mix(col,mix(av,loc,.5),R2.z*.55);
  float lum=dot(col,vec3(.2126,.7152,.0722));
  col=mix(col,vec3(lum),R2.w);
  if(R4.w>0.&&R4.x<=0.) col*=1.-R4.w*exp(-pow(r/R4.y,2.))*.6;
  if(R5.w>0.){ float dk=R5.w*mix(.12,1.,uNight); float keep=ss(.02,.34,lum); col*=mix(1.,mix(.16,.8,keep),dk); lum=dot(col,vec3(.2126,.7152,.0722)); col=mix(col,vec3(lum),dk*.4); }
  col*=1.-R8.z;

  // inside the eye: floaters, blood, flashes
  if(R6.z>0.||R6.w>0.){ vec2 fu=(d*vec2(1.,-1.))/62.+.5+uFl; vec4 F=texture(uF,fu); vec4 G=texture(uF,(fu-.5)*1.7+.5+uFl*.6);
    float s=clamp(max(F.r*.72,G.r*.3)*R6.z,0.,.8); col*=1.-s*(uNight>.5?.5:1.); 
    if(R6.w>0.){ vec2 hq=d*vec2(.0052,.0085)+uFl*.35; float h=ns(hq+.21)*.62+ns(hq*2.3+.6)*.26+ns(hq*5.+.1)*.12; float strand=max(F.g,G.g*.7); float m=clamp(ss(.70-.36*R6.w,.98-.34*R6.w,h+.05*strand)*.95+strand*R6.w*.9,0.,1.); vec3 bl=mix(loc*vec3(.30,.055,.04),vec3(.035,.008,.008),.45*R6.w); col=mix(col,bl,m*min(1.,R6.w*1.15)*.93); } }
  if(R7.x>0.){ float cy=fract(uTime/3.4),on=ss(0.,.025,cy)*(1.-ss(.05,.17,cy)); vec2 fd=d-vec2(4.,0.); float a=atan(fd.y,fd.x),rr=length(fd); float arc=exp(-pow((rr-24.-fbm(vec2(a*.3,.2))*3.)/1.0,2.))*ss(1.15,.1,abs(a+.15)); col+=on*arc*R7.x*vec3(.95,1.,1.25)*1.5; }
  if(R7.z>0.){ mat3 K=R7.w<.5?mat3(.152286,.114503,-.003882,1.052583,.786281,-.048116,-.204868,.099216,1.051998)
      :R7.w<1.5?mat3(.367322,.280085,-.011820,.860646,.672501,.042940,-.227968,.047413,.968881)
      :mat3(1.255528,-.078411,.004733,-.076749,.930809,.691367,-.178779,.147602,.303900); col=mix(col,K*col,R7.z); }

  if(uReveal>0.&&B){ float e=ss(.32,.5,loss)*(1.-ss(.5,.68,loss)); vec3 cl=textureLod(uT,clearUV,lod0).rgb; col=mix(col,cl,uReveal*ss(.3,.62,loss)); col=mix(col,vec3(1.,.57,.04),e*uReveal*.95); }
  o=vec4(toS(col)+(texture(uN,gl_FragCoord.xy/256.).b-.5)/255.,1.);
}`;

function noiseTex() {           // tileable smooth noise in R, white noise in G and B
  const n = 256, a = new Uint8Array(n * n * 4); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const G = 16, g = []; for (let i = 0; i < G * G; i++) g.push(rnd());
  const sm = t => t * t * t * (t * (t * 6 - 15) + 10);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * G, v = y / n * G, i = u | 0, j = v | 0, f = sm(u - i), h = sm(v - j);
    const q = (a, b) => g[(b % G) * G + a % G];
    const c = (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - h) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * h, k = (y * n + x) * 4;
    a[k] = c * 255; a[k + 1] = rnd() * 255; a[k + 2] = rnd() * 255; a[k + 3] = 255;
  } return a;
}
function floaterCanvas() {      // R: floaters, G: blood strands. Soft edged, out of focus, drawn once.
  const S = 1024, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  let s = 91; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, R = (a, b) => a + rnd() * (b - a);
  const layer = fn => { const c = mk(), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'; fn(x); return x.getImageData(0, 0, S, S); };
  const strand = (x, X, Y, len, w, al, curl) => { let a = R(0, 6.28), da = R(-.02, .02); for (let i = 0; i < len; i++) { const nx = X + Math.cos(a) * 3, ny = Y + Math.sin(a) * 3; const e = Math.sin(Math.PI * i / len); for (const [k, m] of [[3.2, .16], [1.7, .3], [.7, .55]]) { x.strokeStyle = `rgba(255,255,255,${al * m * e})`; x.lineWidth = w * k; x.beginPath(); x.moveTo(X, Y); x.lineTo(nx, ny); x.stroke(); } X = nx; Y = ny; da += R(-curl, curl); da *= .97; a += da; } };
  const dot = (x, X, Y, r, al) => { const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, `rgba(255,255,255,${al})`); g.addColorStop(.55, `rgba(255,255,255,${al * .75})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); };
  const A = layer(x => {
    // the ring left where the gel let go of the optic nerve: broken, uneven, off to one side
    for (let k = 0; k < 70; k++) { const a = k / 70 * 6.28; if (a > 4.3 && a < 5.2) continue; const rr = 40 + Math.sin(a * 2 + 1) * 9 + R(-3, 3); dot(x, 640 + Math.cos(a) * rr * 1.2, 470 + Math.sin(a) * rr, R(7, 12), .30); }
    for (let k = 0; k < 9; k++) strand(x, R(220, 820), R(250, 780), R(26, 80), R(1.5, 3.2), .30, .016);
    strand(x, 420, 520, 95, 3.4, .4, .015); strand(x, 560, 390, 70, 2.8, .38, .02);
    for (let k = 0; k < 46; k++) dot(x, R(120, 900), R(140, 880), R(3, 10), R(.1, .38));
  });
  const Bn = layer(x => { for (let k = 0; k < 7; k++) strand(x, R(330, 700), R(280, 560), R(90, 200), R(4, 10), .5, .01); for (let k = 0; k < 40; k++) dot(x, R(220, 800), R(260, 800), R(3, 12), R(.25, .7)); });
  const out = new Uint8Array(S * S * 4); for (let i = 0; i < out.length; i += 4) { out[i] = A.data[i]; out[i + 1] = Bn.data[i]; out[i + 3] = 255; }
  return { S, out };
}

class VisionEngine {
  constructor(canvas) {
    this.c = canvas; const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2'); this.k = {}; this.scenes = new Map(); this.A = vec(); this.B = vec(); this.tA = vec(); this.tB = vec();
    this.wipe = 0; this.tWipe = 0; this.gaze = [.5, .5]; this.tGaze = null; this.tilt = [0, 0]; this.tTilt = [0, 0]; this.fl = [0, 0]; this.fv = [0, 0]; this.lastG = [.5, .5];
    this.reveal = 0; this.tReveal = 0; this.pan = [0, 0]; this.zoom = 1; this.tZoom = 1; this.taps = 40; this.look = 0; this.tLook = 0; this.quick = false; this.scale = 1; this.t0 = performance.now(); this.dirty = true; this.camDist = .4; this.still = false; this.slow = 0;
    this.build(); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.build(); for (const s of this.scenes.values()) this.upload(s); this.dirty = true; });
    ['pageshow', 'focus', 'visibilitychange', 'orientationchange'].forEach(e => addEventListener(e, () => { this.dirty = true; }));
    const loop = t => { this.tick(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  build() {
    const gl = this.gl, sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const P = this.P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); gl.useProgram(P);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const l = gl.getAttribLocation(P, 'a'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    this.k = {}; ['uT','uD','uN','uF','uP','uCrop','uTex','uRes','uGaze','uTilt','uDist','uFl','uFov','uWipe','uTime','uReveal','uNight','uFar','uIsCam','uSoft','uTaps','uL','uLc','uNL'].forEach(n => this.k[n] = gl.getUniformLocation(P, n));
    gl.uniform1i(this.k.uT, 0); gl.uniform1i(this.k.uD, 1); gl.uniform1i(this.k.uN, 2); gl.uniform1i(this.k.uF, 3);
    const tx = (u, w, h, d) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; };
    tx(2, 256, 256, noiseTex()); this._fl = this._fl || floaterCanvas(); tx(3, this._fl.S, this._fl.S, this._fl.out);
  }
  async load(scene) {           // scene: {id, src, depth, fov, near, far, gaze, lights, night}
    if (this.scenes.has(scene.id)) return this.scenes.get(scene.id).ready;
    const s = { ...scene }; this.scenes.set(scene.id, s);
    const img = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('image ' + u)); i.src = u; });
    s.ready = Promise.all([img(s.src), img(s.depth)]).then(([a, b]) => { s.img = a; s.dimg = b; s.w = a.naturalWidth; s.h = a.naturalHeight; this.upload(s); return s; }).catch(e => { this.scenes.delete(scene.id); throw e; }); return s.ready;
  }
  upload(s) {
    if (!s.img) return; const gl = this.gl; gl.activeTexture(gl.TEXTURE0); s.t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, s.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, s.img); gl.generateMipmap(gl.TEXTURE_2D); this.par(true);
    gl.activeTexture(gl.TEXTURE1); s.d = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, s.d); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, s.dimg); this.par(false);
  }
  par(m) { const gl = this.gl; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, m ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); }
  use(id) { this.stopCam(); this.s = this.scenes.get(id); this.pan = [0, 0]; this.zoom = this.tZoom = 1; this.look = this.tLook = 0; this.setGaze(null, true); this.dirty = true; }
  useCam(video) { const gl = this.gl; this.cam = video; this.camS = { id: 'camera', w: video.videoWidth, h: video.videoHeight, fov: 58, gaze: [.5, .5], near: 0, far: 0 }; if (!this.camT) this.camT = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.camT); this.par(true); this.camOK = 0; this.look = this.tLook = 0; this.pan = [0, 0]; this.zoom = this.tZoom = 1; this.setGaze(null, true); }
  stopCam() { if (this.cam) { try { this.cam.srcObject && this.cam.srcObject.getTracks().forEach(t => t.stop()); } catch (e) {} this.cam = null; this.dirty = true; } }
  get src() { return this.cam ? this.camS : this.s; }
  set(a, b, now) { if (a) this.tA = vec(a); if (b) this.tB = vec(b); if (now) { this.A = this.tA.slice(); this.B = this.tB.slice(); } this.dirty = true; }
  setWipe(w, now) { this.tWipe = w; if (now) this.wipe = w; this.dirty = true; }
  setGaze(g, now) { this.tGaze = g; if (now && this.src) { this.gaze = (g || this.src.gaze).slice(); this.lastG = this.gaze.slice(); } this.dirty = true; }
  lookAt(g) { this.tLook = 1; this.setGaze([Math.max(.03, Math.min(.97, g[0])), Math.max(.04, Math.min(.96, g[1]))]); }
  lookOff() { this.tLook = 0; this.setGaze(null); }
  setReveal(v) { this.tReveal = v ? 1 : 0; this.dirty = true; }
  crop(s, w, h) {               // cover-fit around the scene's focal point, plus pan and zoom
    const ar = (s.w / s.h) / (w / h), k = this.look, cam = s === this.camS; let cw = ar > 1 ? 1 / ar : 1, ch = ar > 1 ? 1 : ar;
    /* one framing for good: close enough that there is always picture left to turn towards, never rescaled while looking */
    const z = this.zoom * (cam ? 1 : Math.max(1, cw / .7)); cw /= z; ch /= z; const f0 = s.focus || s.gaze || [.5, .5], g0 = s.gaze || [.5, .5], half = [cw / 2, ch / 2];
    /* the frame travels with the eye: at rest it sits on the focus, and it reaches the picture's edge just as the eye does */
    const f = f0.map((c, i) => { const h = half[i], r = Math.min(1 - h, Math.max(h, c)), d = this.gaze[i] - g0[i], end = d > 0 ? 1 - h : h, span = d > 0 ? 1 - g0[i] : g0[i]; return r + (end - r) * Math.min(1, Math.abs(d) / Math.max(.05, span)) * k; });
    const cx = Math.min(1 - cw / 2, Math.max(cw / 2, f[0] + this.pan[0])), cy = Math.min(1 - ch / 2, Math.max(ch / 2, f[1] + this.pan[1])); return [cx - cw / 2, cy - ch / 2, cw, ch];
  }
  toImage(x, y) { const s = this.src; if (!s) return [.5, .5]; const c = this.crop(s, this.c.width, this.c.height); return [c[0] + x * c[2], c[1] + y * c[3]]; }
  toScreen(g) { const s = this.src; const c = this.crop(s, this.c.width, this.c.height); return [(g[0] - c[0]) / c[2], (g[1] - c[1]) / c[3]]; }
  resize() { const r = this.c.getBoundingClientRect(); if (!r.width) return false; let q = Math.min(window.devicePixelRatio || 1, 2) * this.scale; const mx = 1.9e6; if (r.width * r.height * q * q > mx) q = Math.sqrt(mx / (r.width * r.height)); const w = Math.max(2, Math.round(r.width * q)), h = Math.max(2, Math.round(r.height * q)); if (w !== this.c.width || h !== this.c.height) { this.c.width = w; this.c.height = h; this.dirty = true; } return true; }
  animated() { const f = v => v[KEYS.indexOf('tear')] + v[KEYS.indexOf('float')] + v[KEYS.indexOf('flash')] + v[KEYS.indexOf('bleed')] + v[KEYS.indexOf('curtain')] > .01; return !this.still && (f(this.B) || f(this.A)); }
  tick(t) {
    if (this.lost || this.paused || document.hidden || !this.src || !(this.cam || this.s.t)) { this.lt = t; return; } const dt = Math.min(.05, (t - (this.lt || t)) / 1000); this.lt = t; if (!this.resize()) return;
    const k = 1 - Math.exp(-dt * 7), kf = 1 - Math.exp(-dt * 16); let mv = 0; const go = (a, b, q) => { const d = b - a; if (Math.abs(d) > 1e-4) { mv = 1; return a + d * q; } return b; };
    for (let i = 0; i < KEYS.length; i++) { this.A[i] = go(this.A[i], this.tA[i], k); this.B[i] = go(this.B[i], this.tB[i], k); } const T = KEYS.indexOf('cvdT'); this.A[T] = this.tA[T]; this.B[T] = this.tB[T];
    this.wipe = go(this.wipe, this.tWipe, kf); this.reveal = go(this.reveal, this.tReveal, k); this.zoom = go(this.zoom, this.tZoom, kf * .7); this.look = go(this.look, this.tLook, this.tLook ? kf : k * .8); const g = this.tGaze || this.src.gaze || [.5, .5]; for (let i = 0; i < 2; i++) { this.gaze[i] = go(this.gaze[i], g[i], this.quick ? 1 - Math.exp(-dt * 34) : k * 1.1); const g0 = (this.src.gaze || [.5, .5])[i]; /* near things slide past far ones */ this.tilt[i] = go(this.tilt[i], this.still ? 0 : this.tTilt[i] + this.look * Math.max(-.016, Math.min(.016, (this.gaze[i] - g0) * .045)), kf * .8); }
    if (this.animated()) { mv = 1; const time = t / 1000; for (let i = 0; i < 2; i++) { const dg = this.gaze[i] - this.lastG[i]; this.fv[i] += -dg * 5.5 - this.fl[i] * 5 * dt - this.fv[i] * 2.1 * dt; this.fl[i] += this.fv[i] * dt; } this.drift = [Math.sin(time * .23) * .02 + Math.sin(time * .61) * .006, Math.sin(time * .17 + 1) * .022]; }
    this.lastG = this.gaze.slice();
    if (this.cam) { mv = 1; if (this.cam.readyState >= 2 && this.cam.videoWidth) { this.camS.w = this.cam.videoWidth; this.camS.h = this.cam.videoHeight; const gl = this.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.camT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, this.cam); gl.generateMipmap(gl.TEXTURE_2D); this.camOK = 1; } else if (!this.camOK) return; }
    /* Safari can drop a lone frame, so repeat the last one briefly after things settle */
    if (mv || this.dirty) this.hold = t + 700; if (mv || this.dirty || t < (this.hold || 0)) { this.dirty = false; this.draw(this.src, this.A, this.B, this.wipe, this.c.width, this.c.height, t); if (dt > .034) { if (++this.slow > 24 && this.scale > .55) { this.scale *= .84; this.taps = Math.max(24, this.taps - 6); this.slow = 0; } } else this.slow = Math.max(0, this.slow - .5); }
    if (this.onframe) this.onframe();
  }
  draw(s, A, B, wipe, w, h, t) {
    const gl = this.gl, k = this.k, cam = this.cam && s === this.camS; gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cam ? this.camT : s.t); if (!cam) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, s.d); }
    const all = new Float32Array(KEYS.length * 2); all.set(A); all.set(B, KEYS.length); gl.uniform4fv(k.uP, all); gl.uniform4fv(k.uCrop, this.crop(s, w, h)); gl.uniform2f(k.uTex, s.w, s.h); gl.uniform2f(k.uRes, w, h); gl.uniform2fv(k.uGaze, this.gaze); gl.uniform2fv(k.uTilt, this.tilt); gl.uniform2f(k.uDist, s.far || 0, s.near || 0);
    const dr = this.drift || [0, 0]; gl.uniform2f(k.uFl, this.fl[0] + dr[0], this.fl[1] + dr[1]); gl.uniform1f(k.uFov, s.fov || 55); gl.uniform1f(k.uWipe, wipe); gl.uniform1f(k.uTime, this.still ? 2.6 : (t - this.t0) / 1000); gl.uniform1f(k.uReveal, this.reveal); gl.uniform1f(k.uNight, s.night ? 1 : 0); gl.uniform1f(k.uFar, this.camDist); gl.uniform1f(k.uIsCam, cam ? 1 : 0); gl.uniform1i(k.uTaps, this.taps);
    const L = s.lights || []; gl.uniform1i(k.uNL, L.length); if (L.length) { gl.uniform4fv(k.uL, L.flatMap(l => l.slice(0, 4))); gl.uniform3fv(k.uLc, L.flatMap(l => l[4])); } gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  still_(id, b, W, H, opt) {    // one frame into a fresh 2D canvas (thumbnails, printed plan)
    opt = opt || {}; const s = this.scenes.get(id); if (!s || !s.t) return null; const sv = [this.c.width, this.c.height, this.gaze, this.pan, this.zoom, this.reveal, this.tilt, this.drift, this.fl, this.taps];
    this.c.width = W; this.c.height = H; this.gaze = (opt.gaze || s.gaze).slice(); this.pan = [0, 0]; this.zoom = opt.zoom || 1; this.reveal = 0; this.tilt = [0, 0]; this.drift = [0, 0]; this.fl = [0, 0]; this.taps = 48;
    this.draw(s, vec(opt.a), vec(b), opt.wipe || 0, W, H, this.t0 + (opt.time || 2600)); const o = document.createElement('canvas'); o.width = W; o.height = H; o.getContext('2d').drawImage(this.c, 0, 0);
    [this.c.width, this.c.height, this.gaze, this.pan, this.zoom, this.reveal, this.tilt, this.drift, this.fl, this.taps] = sv; this.dirty = true; return o;
  }
}
window.VisionEngine = VisionEngine; window.VE_KEYS = KEYS;
})();
