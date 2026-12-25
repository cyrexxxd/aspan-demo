/* Небо суток: один фрагментный шейдер, рисует кадр только когда меняется время или размер (без вечного цикла).
   Цвета задаются ключами по часам, поэтому тем же небом можно залить билет: AspanSky.css(часы). */
(function (root) {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  /* час, зенит, середина, горизонт, свет (снег, облака), тень, холмы, кольцо, просвет кольца, ночь 0..1 */
  const KEYS = [
    [0, '#050B18', '#0C1D36', '#1B3A5C', '#93AECB', '#13243C', '#0E2030', '#A9BED4', '#E6EEF6', 1],
    [4.6, '#071022', '#102643', '#24496B', '#93AECB', '#162942', '#0F2232', '#A9BED4', '#E6EEF6', 1],
    [5.8, '#10264A', '#2E587F', '#C98F68', '#D9B49A', '#1D3350', '#142A38', '#D5DCE2', '#F6E3CB', .55],
    [6.8, '#1C4778', '#5E92B4', '#FFC27E', '#FFC08C', '#3B5876', '#1D3B40', '#FFF4E2', '#FFB65C', .1],
    [8, '#1D5C98', '#64A6D2', '#FBE3BE', '#FFE9CC', '#6489A8', '#2B5247', '#FFFBF2', '#FFC766', 0],
    [12.5, '#17589A', '#4E9CD4', '#CDE8F5', '#FFFFFF', '#7FA6C4', '#315B48', '#FFFFFF', '#FFD070', 0],
    [16.8, '#1C5790', '#64A2C8', '#F8E2B6', '#FFF0D2', '#6D8FA8', '#31553F', '#FFFBF2', '#FFC45E', 0],
    [18.6, '#1D4672', '#6C8FA2', '#FFA556', '#FFBE82', '#44596E', '#25423A', '#FFF1DC', '#FF9A45', 0],
    [19.5, '#142F55', '#4A6076', '#EE7C3C', '#EC9C6C', '#293C55', '#182F33', '#FBE2C8', '#FF8636', .25],
    [20.4, '#0B1B36', '#213B58', '#A9603F', '#9AA2B4', '#182A44', '#11242F', '#C3CFDC', '#F3DFC8', .75],
    [21.6, '#060E1D', '#0E213C', '#214263', '#93AECB', '#14263E', '#0E2030', '#A9BED4', '#E6EEF6', 1],
    [24, '#050B18', '#0C1D36', '#1B3A5C', '#93AECB', '#13243C', '#0E2030', '#A9BED4', '#E6EEF6', 1],
  ].map(k => [k[0], ...k.slice(1, 9).map(hex), k[9]]);
  const RISE = 6.9, SET = 19.6;
  function at(t) {
    t = Math.max(0, Math.min(24, t)); let i = 1; while (KEYS[i][0] < t) i++;
    const a = KEYS[i - 1], b = KEYS[i], k = (t - a[0]) / (b[0] - a[0]), mix = (x, y) => x.map((v, j) => v + (y[j] - v) * k);
    return { top: mix(a[1], b[1]), mid: mix(a[2], b[2]), hor: mix(a[3], b[3]), lit: mix(a[4], b[4]), shade: mix(a[5], b[5]), hill: mix(a[6], b[6]), ring: mix(a[7], b[7]), bore: mix(a[8], b[8]), night: a[9] + (b[9] - a[9]) * k };
  }
  /* Высота светила: 0 у горизонта, 1 в верхней точке. Днём это солнце, ночью луна. */
  const altitude = t => t >= RISE && t <= SET ? Math.sin(Math.PI * (t - RISE) / (SET - RISE)) : Math.sin(Math.PI * ((t < RISE ? t + 24 : t) - SET) / (24 - SET + RISE)) * .92;
  const rgb = c => 'rgb(' + c.map(v => Math.round(v * 255)).join(',') + ')';
  const css = t => { const c = at(t); return `linear-gradient(180deg,${rgb(c.top)},${rgb(c.mid)} 62%,${rgb(c.hor)})` };

  const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FRAG = `
precision highp float;
uniform vec2 R; uniform float S,T,G,M,U,N,W; uniform vec3 O; uniform vec4 Q;
uniform vec3 cTop,cMid,cHor,cLit,cShade,cHill,cRing,cBore;
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
const mat2 rot=mat2(.8,-.6,.6,.8);
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=rot*p*2.03+7.1;a*=.5;}return s/.97;}
float fb3(vec2 p){float a=.5,s=0.;for(int i=0;i<3;i++){s+=a*ns(p);p=rot*p*2.03+3.7;a*=.5;}return s/.875;}
float rid(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){float n=1.-abs(ns(p)*2.-1.);s+=a*n*n;p=rot*p*2.05+1.9;a*=.5;}return s;}
float pk(float x,float c,float w,float h){return h*max(0.,1.-abs(x-c)/w);}
/* Заилийский Алатау: крупные вершины заданы руками, мелкий излом шумом */
float range(float x){
  float u=x/W, k=max(1.,W/900.), z=0.;
  z=max(z,pk(u,.02,.26/k,.62)); z=max(z,pk(u,.21,.24/k,.50)); z=max(z,pk(u,.385,.24/k,.74));
  z=max(z,pk(u,.52,.18/k,.52)); z=max(z,pk(u,.70,.34/k,1.12)); z=max(z,pk(u,.86,.22/k,.70)); z=max(z,pk(u,1.,.24/k,.80));
  float r=rid(vec2(x/U*2.1,3.3)), f=ns(vec2(x/U*17.,8.))*.6+ns(vec2(x/U*41.,2.))*.4;
  return .26+z*.60+(r-.42)*.26+(f-.5)*.05;
}
float box(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/S;
  float hz=G-M*.30, wide=smoothstep(700.,1000.,W);
  float v=clamp(p.y/hz,0.,1.);
  /* под заголовком держим глубокий тон зенита, чтобы белый текст читался в любой час */
  float cb=clamp((Q.y+Q.w*.58)/hz,.05,.8), side=mix(1.,1.-smoothstep(.34,.70,p.x/W),wide);
  v=mix(v,pow(max(v,.001),max(1.,log(.20)/log(cb))),side);
  vec3 col=mix(cTop,cMid,smoothstep(.05,.72,v)); col=mix(col,cHor,smoothstep(.56,1.04,v));
  vec2 dO=p-O.xy; float d=length(dO)/O.z;
  col+=(cBore*.9)*(exp(-d*.42)*.26)*(1.-N*.72)*mix(1.,smoothstep(cb*.86,cb*1.5,p.y/hz),side);
  /* текст первого экрана лежит на спокойном месте */
  vec2 cq=(p-Q.xy)/Q.zw; float calm=smoothstep(.72,1.5,length(cq*vec2(.92,.98)));
  if(N>.02){
    float s=0.;
    for(int i=0;i<2;i++){float c=i==0?21.:47.;vec2 g=p/c+float(i)*31.7,id=floor(g);float r=h1(id+5.);vec2 o=vec2(h1(id+.7),h1(id+9.2))*.8+.1;
      float w=(i==0?.45:.8)+.5*h1(id+3.1);s+=step(i==0?.62:.5,r)*smoothstep(w+.55,w-.45,length(fract(g)-o)*c)*(i==0?.45:.95)*(.45+.55*h1(id+8.));}
    float band=fbm(p/U*2.2+4.)*smoothstep(.55,.0,abs((p.y/hz-.32)+(p.x/W-.6)*.5));
    col+=vec3(.75,.85,1.)*s*N*(1.-v*.75)*mix(.35,1.,calm)*smoothstep(1.,1.25,d);
    col+=vec3(.10,.15,.22)*band*band*N*1.1;
  }
  /* кольцо томографа, как в знаке клиники */
  vec2 k=dO/O.z; float px=1.2/O.z, L=length(k);
  if(L<1.3){
    float disc=smoothstep(px,-px,L-.66), body=max(abs(L-.8)-.2,-1.);
    float tw=mix(.25,.50,clamp((k.y-.30)/.55,0.,1.));
    float tab=max(max(abs(k.x)-tw,.30-k.y),k.y-.84), halo=max(max(abs(k.x)-tw-.08,.22-k.y),k.y-1.2), base=box(k-vec2(0.,.955),vec2(.50,.045));
    body=max(body,-halo);
    body=max(body,-box(k-vec2(0.,-.985),vec2(.20,.075)));
    body=max(body,-(length(k-vec2(.80,-.22))-.065)); body=max(body,-(length(k-vec2(.83,-.01))-.05));
    body=max(body,-box(k-vec2(-.81,-.05),vec2(.075,.05)));
    float sh=min(body,min(tab,min(base,box(k-vec2(0.,-.99),vec2(.15,.05)))));
    /* просвет: днём шар солнца, ночью луна с пятнами и мягкой тенью */
    float bl=L/.66, bz=sqrt(max(0.,1.-bl*bl));
    vec3 sun=mix(cBore*vec3(1.,.80,.58),min(cBore*1.02+vec3(.02,.13,.24),1.),smoothstep(0.,.95,bz));
    vec3 moon=cBore*mix(1.,.80,smoothstep(.42,.70,fb3(k*3.2+7.)))*(.50+.56*clamp(dot(vec3(k/.66,bz),vec3(-.42,-.46,.78)),0.,1.));
    col=mix(col,mix(sun,moon,N),disc);
    /* корпус: выпуклый обод, изнутри его освещает солнце, сверху небо; ночью холодный блик слева сверху */
    float q=clamp((L-.8)/.2,-1.,1.), nz=sqrt(1.-q*q*.92); vec3 nn=normalize(vec3(k/max(L,.001)*q,nz));
    float top=.5-.5*nn.y, inn=smoothstep(.15,-1.,q);
    vec3 rd=cRing*mix(vec3(.66,.74,.82),vec3(1.),smoothstep(.12,.92,top*.55+nz*.5));
    rd=mix(rd,min(cBore*1.12,1.),inn*.50*(1.-N)); rd+=vec3(1.)*pow(max(dot(nn,normalize(vec3(-.40,-.62,.67))),0.),22.)*mix(.22,.42,N);
    rd=mix(rd,rd*mix(vec3(1.),vec3(.62,.70,.82)*(.55+.62*top+.25*nz),1.),N);
    /* стол выезжает из просвета: сверху его греет солнце, к краю он уходит в тень */
    float ty0=clamp((k.y-.30)/.7,0.,1.); vec3 tb=mix(mix(cRing,cBore*1.08,.42*(1.-N)),cRing*mix(vec3(.74,.80,.87),vec3(.50,.58,.70),N),smoothstep(0.,1.,ty0));
    tb*=1.-.10*smoothstep(.55,1.,abs(k.x)/tw);
    float isT=step(min(tab,base),body); col=mix(col,mix(rd,tb,isT),smoothstep(px,-px,sh));
  }
  /* облака: мягкие мазки, как на стене холла */
  if(p.y<G){
    vec2 q=vec2(p.x/U-T*.055,p.y/U*1.75); vec2 w=vec2(fb3(q*1.25+3.),fb3(q*1.25+19.))-.5;
    vec2 qq=q+w*.62; float n=fbm(qq);
    float low=smoothstep(.1,.85,p.y/hz), cov=mix(.60,.475,low)+.03*sin(p.x/U*1.7+T*.3);
    float a=smoothstep(cov,cov+.20,n)*calm*mix(.35,1.,smoothstep(1.,2.1,d))*smoothstep(64.,190.,p.y+30.*wide);
    vec2 l=normalize(-dO+vec2(0.,-O.z))*vec2(1.,1.3);
    float n2=fbm(qq+l*.13); float lt=clamp((n-n2)*3.4+.60-(n-cov)*.5,0.,1.);
    float st=ns(vec2(p.x/U*5.+w.x*9.,p.y/U*34.+w.y*18.)); lt=clamp(lt+(st-.5)*.16,0.,1.);
    vec3 cc=mix(mix(cShade,cMid,.45),mix(cLit,vec3(1.),.25*(1.-N)),lt);
    cc=mix(cc,cc*.34+cMid*.45,N);
    col=mix(col,cc,a*mix(.93,.62,N));
  }
  /* дальний хребет со снегом */
  float b=G, y1=b-M*range(p.x), sd=sign(O.x-p.x)*smoothstep(0.,W*.14,abs(O.x-p.x)), al=(b-p.y)/M;
  if(p.y>y1-2.){
    vec2 m=vec2(p.x/U*4.6,p.y/U*3.1); m.x+=(fb3(m*.9)-.5)*.9;
    float f=rid(m), f2=rid(m+vec2(.17*sd,-.12)), lt=clamp(.50+(f-f2)*2.3+.12*sd,0.,1.);
    float snow=smoothstep(.30,.56,al+(f-.45)*.55);
    vec3 sh=mix(cShade,cMid,.28), rock=mix(cShade*.62,cLit*vec3(.50,.47,.45),lt*.75);
    vec3 sn=mix(sh,cLit,smoothstep(.18,.82,lt)); if(N>.01) sn=mix(sn,mix(cShade*1.15,cLit*.62,lt),N), rock=mix(rock,cShade*.9,N);
    vec3 mt=mix(rock,sn,snow); mt=mix(mt,mix(cMid,cHor,.62),(1.-smoothstep(.10,.80,al))*.62+.07);
    col=mix(col,mt,smoothstep(-.8,.8,p.y-y1));
  }
  /* еловый склон */
  float e=ns(vec2(p.x*.34,1.))*3.2+ns(vec2(p.x*.11,4.))*3., y2=b-M*(.23+.24*fb3(vec2(p.x/U*1.5+11.,1.)))-e;
  if(p.y>y2-2.){float t2=ns(vec2(p.x/U*7.,p.y/U*13.)+3.);vec3 c2=mix(cHill,cShade,.52)*(.84+.28*t2);c2=mix(c2,mix(cMid,cHor,.5),.10+.34*smoothstep(y2,b,p.y));col=mix(col,c2,smoothstep(-.8,.8,p.y-y2));}
  /* прилавки и башня Кок-Тобе */
  float bx=W*mix(.86,.60,wide), y3=b-M*(.07+.17*ns(vec2(p.x/U*1.35+5.,2.))+.08*exp(-pow((p.x-bx)/(U*.36),2.))), kb=M*.42;
  float by=b-M*(.07+.17*ns(vec2(bx/U*1.35+5.,2.))+.08), ty=(by-p.y)/kb;
  float tw=abs(p.x-bx)-kb*(ty<.42?mix(.034,.014,ty/.42):(ty<.56?.036*(1.-pow(abs(ty-.49)/.09,2.)*.55):mix(.013,.002,(ty-.56)/.44)));
  if(ty>-.1&&ty<1.) col=mix(col,mix(cHill,cShade,.4)*.8,smoothstep(.6,-.6,tw));
  col=mix(col,vec3(1.,.32,.25),N*smoothstep(1.7,.4,length(p-vec2(bx,by-kb*.985))));
  if(p.y>y3-2.){
    float t3=fbm(vec2(p.x/U*3.,(p.y-y3)/U*7.));
    vec3 c3=cHill*(1.02+.42*(t3-.5))+cLit*.05*(1.-N); c3=mix(c3,cHor,.13*smoothstep(y3,b,p.y)*(1.-N));
    vec2 g=p/vec2(5.5,4.),id=floor(g); float r=h1(id+2.), den=smoothstep(.30,.72,ns(vec2(p.x/U*4.,p.y/18.)))*smoothstep(y3+2.,b-3.,p.y);
    float s=step(.93-den*.42,r)*smoothstep(.42,.1,length(fract(g)-.3-.4*vec2(h1(id+1.3),h1(id+6.1))));
    c3+=mix(vec3(1.,.72,.38),vec3(.95,.93,.85),step(.8,h1(id+7.)))*s*N*(.35+.65*h1(id+4.));
    col=mix(col,c3,smoothstep(-.8,.8,p.y-y3));
  }
  /* туи у входа: живая изгородь по краю земли */
  float tc=17., ti=floor(p.x/tc), hh=0.;
  for(int i=-1;i<=1;i++){float j=ti+float(i),c=(j+.5+(h1(vec2(j,1.))-.5)*.5)*tc,H=(9.+13.*h1(vec2(j,3.)))*smoothstep(.25,.6,ns(vec2(j*.13,6.)));
    float o=abs(p.x-c)/(tc*.62);hh=max(hh,H*(1.-pow(min(o,1.),1.7)));}
  float y4=b-hh-1.; vec3 gr=mix(cHill*.60,vec3(.035,.09,.12),.36);
  col=mix(col,gr*(1.-.25*smoothstep(b,R.y/S,p.y)),smoothstep(-.7,.7,p.y-y4));
  col+=(h1(gl_FragCoord.xy)-.5)/200.;
  gl_FragColor=vec4(col,1.);
}`;

  /* Запасной вид без WebGL: то же небо, хребет, холмы и кольцо, но плоско, через Canvas 2D */
  function flat(cv, m, t, c, s) {
    cv.width = Math.round(m.w * s); cv.height = Math.round(m.h * s); const g = cv.getContext('2d'); if (!g) return; g.scale(s, s);
    const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), rnd = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }, G = m.ground, M = m.mountain, W = m.w;
    const sky = g.createLinearGradient(0, 0, 0, G); [[0, c.top], [.42, mix(c.top, c.mid, .35)], [.72, c.mid], [1, c.hor]].forEach(([k, v]) => sky.addColorStop(k, rgb(v))); g.fillStyle = sky; g.fillRect(0, 0, W, m.h);
    if (c.night > .02) for (let i = 0; i < W * G / 3600; i++) { g.globalAlpha = c.night * (.25 + .6 * rnd(i + .3)); g.fillStyle = '#fff'; g.fillRect(rnd(i + 1) * W, rnd(i + 7.7) * (G - M * .5), 1.4, 1.4) } g.globalAlpha = 1;
    /* кольцо томографа */
    const r = m.r, day = 1 - c.night; g.save(); g.translate(m.x, m.y); const b = g.createRadialGradient(-r * .1, -r * .1, 0, 0, 0, r * .66); b.addColorStop(0, rgb(mix(c.bore, [1, 1, 1], .35))); b.addColorStop(1, rgb(day > .5 ? c.bore : mix(c.bore, c.shade, .35)));
    g.fillStyle = b; g.beginPath(); g.arc(0, 0, r * .66, 0, 7); g.fill(); const o = g.createLinearGradient(0, -r, 0, r); o.addColorStop(0, rgb(c.ring)); o.addColorStop(1, rgb(mix(c.ring, c.shade, .38)));
    g.strokeStyle = o; g.lineWidth = r * .4; g.beginPath(); g.arc(0, 0, r * .8, Math.PI * .70, Math.PI * 2.30); g.stroke();
    g.fillStyle = o; g.beginPath(); g.moveTo(-r * .25, r * .3); g.lineTo(r * .25, r * .3); g.lineTo(r * .5, r * .84); g.lineTo(-r * .5, r * .84); g.fill(); g.fillRect(-r * .5, r * .91, r, r * .09); g.fillRect(-r * .15, -r * 1.05, r * .3, r * .1);
    g.fillStyle = rgb(c.shade); [[.8, -.22, .065], [.83, -.01, .05], [-.81, -.05, .06]].forEach(([x, y, q]) => { g.beginPath(); g.arc(x * r, y * r, q * r, 0, 7); g.fill() }); g.restore();
    /* хребет, склон, прилавки */
    const kk = Math.max(1, W / 900), P = [[.02, .26, .62], [.21, .24, .5], [.385, .24, .74], [.52, .18, .52], [.70, .34, 1.12], [.86, .22, .7], [1, .24, .8]], wob = x => Math.sin(x * .021) * .5 + Math.sin(x * .053 + 2) * .3 + Math.sin(x * .13 + 5) * .2;
    const ridge = x => M * (.30 + .6 * Math.max(0, ...P.map(([p, w, h]) => h * (1 - Math.abs(x / W - p) / (w / kk)))) + .035 * wob(x * 1.7)), shape = (f, fill) => { g.fillStyle = fill; g.beginPath(); g.moveTo(0, G + 1); for (let x = 0; x <= W + 3; x += 3) g.lineTo(x, G - f(x)); g.lineTo(W + 3, G + 1); g.fill() };
    const sn = g.createLinearGradient(0, G - M, 0, G - M * .2), lit = mix(c.lit, c.shade, c.night * .55); sn.addColorStop(0, rgb(lit)); sn.addColorStop(.45, rgb(mix(lit, c.shade, .45))); sn.addColorStop(1, rgb(mix(c.shade, c.hor, .35))); shape(ridge, sn);
    shape(x => M * (.33 + .05 * Math.sin(x / W * 5 + 1)) + 2 * wob(x * 3), rgb(mix(mix(c.hill, c.shade, .5), c.hor, .15))); shape(x => M * (.15 + .06 * Math.sin(x / W * 6 + 3)), rgb(c.hill));
    g.fillStyle = rgb(mix(c.hill.map(v => v * .6), [.035, .09, .12], .36)); g.fillRect(0, G - 1, W, m.h - G + 1);
    for (let i = 0; i < W / 17; i++) { const x = i * 17 + 8, hh = 9 + 13 * rnd(i + 3); g.beginPath(); g.moveTo(x - 10, G); g.quadraticCurveTo(x - 7, G - hh * .8, x, G - hh); g.quadraticCurveTo(x + 7, G - hh * .8, x + 10, G); g.fill() }
  }

  function create(canvas, measure) {
    let spare = null;
    let gl = null, prog, loc = {}, raf = 0, time = 12, size = '';
    function boot() {
      gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' }); if (!gl) return;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s };
      prog = gl.createProgram(); const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn('Небо: шейдер не собрался', gl.getShaderInfoLog(fs)); gl = null; return }
      gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      for (const n of ['R', 'S', 'T', 'G', 'M', 'U', 'N', 'W', 'O', 'Q', 'cTop', 'cMid', 'cHor', 'cLit', 'cShade', 'cHill', 'cRing', 'cBore']) loc[n] = gl.getUniformLocation(prog, n);
    }
    function paint() {
      raf = 0; const m = measure(time), c = at(time);
      canvas.parentElement.style.background = css(time); // видно, если WebGL нет
      canvas.hidden = !gl; if (spare) spare.hidden = !!gl; if (!m.w || !m.h) return;
      if (!gl) { if (!spare) { spare = document.createElement('canvas'); spare.setAttribute('aria-hidden', 'true'); canvas.after(spare) } return flat(spare, m, time, c, Math.min(root.devicePixelRatio || 1, 2)) }
      const s = Math.min(root.devicePixelRatio || 1, 2, Math.sqrt(2.3e6 / (m.w * m.h))), key = m.w + 'x' + m.h + '@' + s;
      if (key !== size) { size = key; canvas.width = Math.round(m.w * s); canvas.height = Math.round(m.h * s); gl.viewport(0, 0, canvas.width, canvas.height) }
      gl.uniform2f(loc.R, canvas.width, canvas.height); gl.uniform1f(loc.S, s); gl.uniform1f(loc.T, time); gl.uniform1f(loc.G, m.ground); gl.uniform1f(loc.M, m.mountain); gl.uniform1f(loc.W, m.w);
      gl.uniform1f(loc.U, Math.max(170, Math.min(430, m.w * .34))); gl.uniform1f(loc.N, c.night); gl.uniform3f(loc.O, m.x, m.y, m.r); gl.uniform4f(loc.Q, ...m.calm);
      for (const [u, v] of [['cTop', c.top], ['cMid', c.mid], ['cHor', c.hor], ['cLit', c.lit], ['cShade', c.shade], ['cHill', c.hill], ['cRing', c.ring], ['cBore', c.bore]]) gl.uniform3fv(loc[u], v);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; draw(time) });
    canvas.addEventListener('webglcontextrestored', () => { size = ''; boot(); draw(time) });
    const draw = t => { time = t; if (!raf) raf = requestAnimationFrame(paint) };
    boot(); return { draw, ok: () => !!gl };
  }
  root.AspanSky = { create, css, altitude };
})(window);
