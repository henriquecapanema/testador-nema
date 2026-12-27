
// ---------- Ligações: diagrama ESP32 + driver ----------
const TB_MS=[['1',1,'ON','ON','OFF',200],['2/A',2,'ON','OFF','ON',400],['2/B',2,'OFF','ON','ON',400],['4',4,'ON','OFF','OFF',800],['8',8,'OFF','ON','OFF',1600],['16',16,'OFF','OFF','ON',3200],['32',32,'OFF','OFF','OFF',6400]];
const TB_CUR=[[0.5,0.7,'ON','ON','ON'],[1.0,1.2,'ON','OFF','ON'],[1.5,1.7,'ON','ON','OFF'],[2.0,2.2,'ON','OFF','OFF'],[2.5,2.7,'OFF','ON','ON'],[2.8,2.9,'OFF','OFF','ON'],[3.0,3.2,'OFF','ON','OFF'],[3.5,4.0,'OFF','OFF','OFF']];
const TMC_MS={8:['GND','GND'],16:['VDD','VDD'],32:['VDD','GND'],64:['GND','VDD']};   // [MS1, MS2]
const SV_MS=[8,16,32,64];                     // MStep do menu do SERVO42D (padrão 16)
const SV_MA=[];for(let m=200;m<=3000;m+=200)SV_MA.push(m);   // Ma: 200…3000 mA (padrão 1600)
let WIRE={drv:'tb6600',tbMs:'8',tbCur:1.5,tmcMs:16,irms:1.0,svMs:16,svMa:1600,pwr:'buck',svBus:'pulse',xcvr:'hvd230'};   // xcvr: 'hvd230' (3,3 V) ou 'mcp2551' (CJMCU-2551, 5 V)   // svBus: 'pulse' (STEP/DIR) ou 'can'   // pwr: 'usb' (USB-C) ou 'buck' (step-down → VIN)
try{const x=JSON.parse(localStorage.getItem('nemabot.wire')||'null');if(x&&x.drv)WIRE=Object.assign(WIRE,x);}catch(e){}
const saveWire=()=>{try{localStorage.setItem('nemabot.wire',JSON.stringify(WIRE));}catch(e){}};
const C={step:'#93A5FF',dir:'#67E8F9',ena:'#FCD34D',gnd:'#8A8A9C',v24:'#FB7185',v5:'#6EE7B7',uart:'#C4B5FD',mA1:'#F87171',mA2:'#4ADE80',mB1:'#FACC15',mB2:'#60A5FA',canH:'#FB923C',canL:'#38BDF8'};

// Pinos do motor: quem manda é o firmware (campo "pins" do /status, vindo do config.h). Os valores abaixo
// só aparecem enquanto o ESP32 não respondeu. O CAN ainda não existe no firmware: fica em pinos livres.
const PINS={step:19,dir:21,ena:18,canTx:22,canRx:23};
let pinsFrom='';                              // '' = sem resposta ainda, 'fw' = informados, 'old' = firmware sem "pins"
const GNAME={1:'TX0',3:'RX0',16:'RX2',17:'TX2',36:'VP',39:'VN'},gname=g=>GNAME[g]||'D'+g;   // nome impresso no DevKit
const D=k=>gname(PINS[k]),DG=k=>D(k)+' (GPIO '+PINS[k]+')';
const motorPins=()=>[PINS.step,PINS.dir,PINS.ena];
function syncPins(s){                         // devolve true se algum pino mudou
  if(!s||s.up===undefined)return false;
  const ok=Array.isArray(s.pins)&&s.pins.length===3&&s.pins.every(Number.isInteger);
  const fw=ok?s.pins:[25,26,27],from=ok?'fw':'old';   // firmware antigo não informa e usa 25/26/27
  if(from===pinsFrom&&String(fw)===String(motorPins()))return false;
  pinsFrom=from;[PINS.step,PINS.dir,PINS.ena]=fw;
  [PINS.canTx,PINS.canRx]=[22,23,5,4].filter(g=>!fw.includes(g));
  return true;
}

function wiringSVG(){
  const tb=WIRE.drv==='tb6600',sv=WIRE.drv==='servo42d',ena=!!(S&&S.enaUse),usb=WIRE.pwr==='usb',can=sv&&WIRE.svBus==='can',mcp=can&&WIRE.xcvr==='mcp2551';
  let o='',wires=[];
  const T=(x,y,t,a,cls,extra)=>'<text x="'+x+'" y="'+y+'"'+(a?' text-anchor="'+a+'"':'')+' class="'+(cls||'wl')+'"'+(extra||'')+'>'+t+'</text>';
  const W=(id,label,color,pts,opt)=>wires.push({id,label,color,pts,opt:opt||{}});
  const curve=(a,b,bend)=>{const dx=(bend===undefined?Math.max(60,Math.abs(b[0]-a[0])*0.45):bend);const s=b[0]>a[0]?1:-1;
    return 'M'+a[0]+','+a[1]+' C'+(a[0]+s*dx)+','+a[1]+' '+(b[0]-s*dx)+','+b[1]+' '+b[0]+','+b[1];};

  // polilinha com cantos arredondados
  const poly=(pts,r)=>{r=r||10;let d='M'+pts[0];
    for(let i=1;i<pts.length-1;i++){const [p,q,n]=[pts[i-1],pts[i],pts[i+1]],l1=Math.hypot(q[0]-p[0],q[1]-p[1]),l2=Math.hypot(n[0]-q[0],n[1]-q[1]),k=Math.min(r,l1/2,l2/2);
      d+=' L'+(q[0]+(p[0]-q[0])*k/l1)+','+(q[1]+(p[1]-q[1])*k/l1)+' Q'+q+' '+(q[0]+(n[0]-q[0])*k/l2)+','+(q[1]+(n[1]-q[1])*k/l2);}
    return d+' L'+pts[pts.length-1];};

  // ---- ESP32 (direita), girado 180° (USB para cima): o lado do 3V3 fica de frente para o driver ----
  const ex=800,ey=56,ew=232,eh=500;
  const L=['3V3','GND','D15','D2','D4','RX2','TX2','D5','D18','D19','D21','RX0','TX0','D22','D23'];
  const R=['VIN','GND','D13','D12','D14','D27','D26','D25','D33','D32','D35','D34','VN','VP','EN'];
  const py=i=>ey+36+i*27;
  const used={'3V3':tb||mcp?null:C.v5,GND:sv&&!can?null:C.gnd};   // SERVO42D no pulso: entradas isoladas, sem GND do ESP32
  const uart=!tb&&!sv&&!motorPins().includes(16);   // RX2 livre para o UART do TMC2209
  const usedR={VIN:(mcp||!usb)?C.v5:null,GND:usb?null:C.gnd};
  const mark=(k,c)=>{(L.includes(D(k))?used:usedR)[D(k)]=c;};
  if(uart)used.RX2=C.uart;
  if(can){mark('canTx',C.step);mark('canRx',C.dir);}
  else{mark('step',C.step);mark('dir',C.dir);mark('ena',ena?C.ena:null);}
  o+='<g class="board"><rect x="'+ex+'" y="'+ey+'" width="'+ew+'" height="'+eh+'" rx="16" fill="url(#pcb)" stroke="#2C3140"/>';
  o+='<path d="M'+(ex+70)+','+(ey+eh-14)+' h20 v-14 h12 v14 h12 v-14 h12 v14 h12 v-14 h12 v14 h20" fill="none" stroke="#C9A227" stroke-width="2.4" stroke-linejoin="round" opacity=".85"/>';
  o+='<rect x="'+(ex+62)+'" y="'+(ey+eh-160)+'" width="108" height="118" rx="6" fill="url(#chip)" stroke="#3A3F4D"/>'+T(ex+116,ey+eh-106,'ESP32','middle','chipt')+T(ex+116,ey+eh-88,'WROOM-32','middle','chips');
  o+='<rect x="'+(ex+90)+'" y="'+(ey-4)+'" width="52" height="30" rx="5" fill="#C7C9D1" stroke="#7B7F8C"/>';
  o+=T(ex+116,ey+50,'ESP32 DevKit','middle','bname');
  L.forEach((n,i)=>{const y=py(i),c=used[n];o+='<circle cx="'+(ex+18)+'" cy="'+y+'" r="6.5" fill="#0B0C10" stroke="'+(c||'#4A4F5E')+'" stroke-width="'+(c?2.5:1.4)+'"/>'+(c?'<circle cx="'+(ex+18)+'" cy="'+y+'" r="2.6" fill="'+c+'"/>':'')+T(ex+32,y+4,n,'',c?'pin on':'pin');});
  R.forEach((n,i)=>{const y=py(i),c=usedR[n];o+='<circle cx="'+(ex+ew-18)+'" cy="'+y+'" r="6.5" fill="#0B0C10" stroke="'+(c||'#4A4F5E')+'" stroke-width="'+(c?2.5:1.4)+'"/>'+(c?'<circle cx="'+(ex+ew-18)+'" cy="'+y+'" r="2.6" fill="'+c+'"/>':'')+T(ex+ew-32,y+4,n,'end',c?'pin on':'pin');});
  // alimentação do ESP32: toggle clicável no próprio board
  const tgx=ex+ew/2-52,tgy=ey+110;
  o+=T(ex+ew/2,tgy-10,'Alimentação','middle','chips');
  [['usb','USB-C'],['buck','Step-down 5 V']].forEach(([k,n],i)=>{const on=WIRE.pwr===k;
    o+='<g class="pwrbtn" data-pwr="'+k+'" style="cursor:pointer"><rect x="'+tgx+'" y="'+(tgy+i*30)+'" width="104" height="24" rx="12" fill="'+(on?'rgba(110,231,183,.18)':'#0B0C10')+'" stroke="'+(on?C.v5:'#4A4F5E')+'"/>'+
      T(ex+ew/2,tgy+i*30+16,n,'middle',on?'pin on':'pin')+'</g>';});
  o+='</g>';
  const P=n=>[ex+18,py(L.indexOf(n))],PR=n=>[ex+ew-18,py(R.indexOf(n))];
  // Sinal do motor até a coluna x=col, entre o driver e o ESP32. No lado do 3V3 sai reto; se o firmware usar
  // um pino do outro lado, contorna a placa por fora (nunca passa por cima dela).
  const lead=(k,col)=>{const n=D(k),i=['step','dir','ena'].indexOf(k);
    if(L.includes(n))return [P(n),[col,P(n)[1]]];
    const a=PR(n),x=ex+ew+8+i*8,y=ey-12-i*8;return [a,[x,a[1]],[x,y],[col,y]];};
  const onBoard=k=>L.includes(D(k))||R.includes(D(k));
  const sigW=(k,label,color,b,opt)=>{          // sinal que entra no driver pela direita
    if(!onBoard(k))return;
    if(L.includes(D(k)))return W(k,label,color,[P(D(k)),b],opt);
    const l=lead(k,720+['step','dir','ena'].indexOf(k)*10);
    W(k,label,color,[l[0],b],Object.assign({path:l.concat([[l[3][0],b[1]],b])},opt));};

  // ---- motor (esquerda) ----
  const mx=40,my=150;
  if(!sv){   // no SERVO42D a placa já vai presa atrás do motor (desenhada junto, mais abaixo)
    o+='<g class="board"><rect x="'+mx+'" y="'+my+'" width="150" height="150" rx="14" fill="url(#metal)" stroke="#4A4F5E"/>';
    [[14,14],[136,14],[14,136],[136,136]].forEach(([a,b])=>o+='<circle cx="'+(mx+a)+'" cy="'+(my+b)+'" r="5" fill="#0B0C10" stroke="#5B6070"/>');
    o+='<circle cx="'+(mx+75)+'" cy="'+(my+75)+'" r="34" fill="#16181F" stroke="#5B6070"/><circle cx="'+(mx+75)+'" cy="'+(my+75)+'" r="9" fill="#C7C9D1"/>';
    o+=T(mx+75,my+176,'NEMA 17','middle','bname')+T(mx+75,my+193,'17HS4401','middle','chips')+'</g>';
  }
  const MW=[['A+',C.mA1,'vermelho'],['A−',C.mA2,'verde'],['B+',C.mB1,'amarelo'],['B−',C.mB2,'azul']];
  const mp=i=>[mx+150,my+30+i*30];

  // ---- fonte 24 V e conversor 5 V (embaixo) ----
  const fx=250,fy=520;
  o+='<g class="board"><rect x="'+fx+'" y="'+fy+'" width="230" height="74" rx="10" fill="#15161C" stroke="#3A3F4D"/>'+T(fx+20,fy+30,'Fonte 24 V','','bname',' text-anchor="start"')+T(fx+20,fy+50,'5 A · 120 W','','chips',' text-anchor="start"');
  o+='<rect x="'+(fx+150)+'" y="'+(fy+16)+'" width="64" height="42" rx="5" fill="#0B0C10" stroke="#3A3F4D"/>'+T(fx+168,fy+42,'+','middle','pin on')+T(fx+196,fy+42,'−','middle','pin on')+'</g>';
  const f24=[fx+168,fy+16],fG=[fx+196,fy+16];
  const bx=560,by=520;
  if(!usb)o+='<g class="board"><rect x="'+bx+'" y="'+by+'" width="170" height="74" rx="10" fill="#101A16" stroke="#2C4A3C"/>'+T(bx+18,by+30,'Step-down','','bname',' text-anchor="start"')+T(bx+18,by+50,'24 V → 5 V','','chips',' text-anchor="start"')+'</g>';
  const bIn=[bx,by+37],b5=[bx+170,by+50],bG=[bx+170,by+26];

  if(tb){
    // ---- TB6600 (como o seu: 12 bornes numa fileira, chaves com ON para baixo) ----
    const tx=270,ty=70,tw=350,th=380;
    o+='<g class="board"><rect x="'+tx+'" y="'+ty+'" width="'+tw+'" height="'+th+'" rx="12" fill="#14161B" stroke="#30343F"/>';
    for(let i=0;i<11;i++)o+='<rect x="'+(tx+22+i*29)+'" y="'+(ty+12)+'" width="16" height="52" rx="4" fill="#1B1E25" stroke="#272B34"/>';
    o+=T(tx+tw/2,ty+98,'TB6600','middle','bname big')+T(tx+tw/2,ty+117,'Microstep Driver · DC 9–42 V','middle','chips');
    o+='<circle cx="'+(tx+tw-26)+'" cy="'+(ty+96)+'" r="5" fill="#3B82F6"/>'+T(tx+tw-36,ty+100,'PWR','end','chips');
    // chaves DIP (SW1–SW6, ON para baixo)
    const ms=TB_MS.find(m=>m[0]===WIRE.tbMs)||TB_MS[4],cu=TB_CUR.find(c=>c[0]===+WIRE.tbCur)||TB_CUR[2];
    const sw=[ms[2],ms[3],ms[4],cu[2],cu[3],cu[4]];
    const dx0=tx+tw/2-96,dy0=ty+142;
    o+='<rect x="'+(dx0-12)+'" y="'+(dy0-10)+'" width="216" height="104" rx="8" fill="#C81E1E" opacity=".95"/>';
    sw.forEach((v,i)=>{const x=dx0+i*32,on=v==='ON';
      o+=T(x+14,dy0+8,String(i+1),'middle','dipt')+'<rect x="'+(x+5)+'" y="'+(dy0+14)+'" width="18" height="46" rx="3" fill="#7F1414"/>'+
        '<rect class="dip" x="'+(x+7)+'" y="'+(on?dy0+36:dy0+16)+'" width="14" height="22" rx="2" fill="#F4F4F6"/>'+T(x+14,dy0+76,v,'middle','dipt sm');});
    o+=T(dx0-2,dy0+92,'ON ↓','','dipt')+T(dx0+190,dy0+92,'DIP','end','dipt');
    o+=T(dx0+46,dy0+118,'SW1–3 micropasso','middle','chips')+T(dx0+148,dy0+118,'SW4–6 corrente','middle','chips');
    // bornes: uma fileira na borda de baixo
    const terms=['VCC','GND','A+','A−','B+','B−','PUL+','PUL−','DIR+','DIR−','ENA+','ENA−'];
    const kx=i=>tx+30+i*26.5+(i>=6?10:0),ky=ty+th;
    o+=T(kx(2.5),ky-74,'High Voltage','middle','chips')+T(kx(8.5),ky-74,'Signal','middle','chips');
    o+='<path d="M'+(kx(0)-8)+','+(ky-66)+' h'+(kx(5)-kx(0)+16)+'M'+(kx(6)-8)+','+(ky-66)+' h'+(kx(11)-kx(6)+16)+'" stroke="#3A3F4D" stroke-width="1.2"/>';
    terms.forEach((n,i)=>{const x=kx(i);
      o+='<text transform="translate('+(x+4)+','+(ky-10)+') rotate(-90)" class="pin on">'+n+'</text>'+
        '<rect x="'+(x-11)+'" y="'+(ky-2)+'" width="22" height="26" rx="3" fill="#2E8B57" stroke="#1F6B42"/><circle cx="'+x+'" cy="'+(ky+11)+'" r="5.5" fill="#C9CCD6" stroke="#7B7F8C"/><path d="M'+(x-3.5)+','+(ky+11)+'h7" stroke="#55596A" stroke-width="1.6"/>';});
    o+='</g>';
    const K=n=>[kx(terms.indexOf(n)),ky+24];
    // cada sinal desce por uma coluna e entra no borne por baixo; o GND é um barramento só para os três "−"
    const sigP=(k,n,col,lane)=>lead(k,col).concat([[col,lane],[K(n)[0],lane],K(n)]),gndP=n=>[P('GND'),[640,P('GND')[1]],[640,486],[K(n)[0],486],K(n)];
    if(onBoard('step'))W('step','STEP · '+D('step')+' → PUL+',C.step,[lead('step',0)[0],K('PUL+')],{sig:1,path:sigP('step','PUL+',672,502)});
    if(onBoard('dir'))W('dir','DIR · '+D('dir')+' → DIR+',C.dir,[lead('dir',0)[0],K('DIR+')],{sig:1,path:sigP('dir','DIR+',688,510)});
    if(onBoard('ena'))W('ena','ENA · '+D('ena')+' → ENA+'+(ena?'':' (opcional, desligado em Sistema)'),C.ena,[lead('ena',0)[0],K('ENA+')],{sig:1,path:sigP('ena','ENA+',656,494),off:!ena});
    W('gnd1','GND do ESP32 → PUL−',C.gnd,[P('GND'),K('PUL−')],{path:gndP('PUL−')});
    W('gnd2','GND do ESP32 → DIR−',C.gnd,[P('GND'),K('DIR−')],{path:gndP('DIR−')});
    W('gnd3','GND do ESP32 → ENA−',C.gnd,[[K('ENA−')[0],486],K('ENA−')],{path:[[K('ENA−')[0],486],K('ENA−')],off:!ena});
    W('v24','24 V → VCC',C.v24,[f24,K('VCC')],{vert:1});
    W('g24','GND da fonte → GND',C.gnd,[fG,K('GND')],{vert:1});
    MW.forEach(([n,col,nome],i)=>W('m'+i,'Bobina '+n+' ('+nome+') → '+n,col,[mp(i),K(n)],{down:1,i,lx:tx-16-(3-i)*9}));
  }else if(sv){
    // ---- MKS SERVO42D no modo de pulso (CR_vFOC): placa presa atrás do motor ----
    // Entradas STP/DIR/EN optoacopladas, anodo comum: COM no 3V3 (manual V1.0.9 §2.2).
    const tx=300,ty=80,tw=270,th=320;
    o+='<g class="board">';
    o+='<rect x="'+(tx-26)+'" y="'+(ty-26)+'" width="'+(tw+52)+'" height="'+(th+52)+'" rx="18" fill="url(#metal)" stroke="#4A4F5E"/>';   // motor atrás
    o+='<rect x="'+tx+'" y="'+ty+'" width="'+tw+'" height="'+th+'" rx="14" fill="#101114" stroke="#30343F"/>';
    [[20,20],[tw-20,20],[20,th-20],[tw-20,th-20]].forEach(([a,b])=>o+='<circle cx="'+(tx+a)+'" cy="'+(ty+b)+'" r="9" fill="#0B0C10" stroke="#5B6070" stroke-dasharray="3 2"/>');
    // borne do motor (azul, em cima)
    o+='<rect x="'+(tx+tw/2-46)+'" y="'+(ty+12)+'" width="92" height="30" rx="4" fill="#1D4ED8" stroke="#1E3A8A"/>';
    for(let i=0;i<4;i++)o+='<circle cx="'+(tx+tw/2-33+i*22)+'" cy="'+(ty+27)+'" r="6" fill="#C9CCD6" stroke="#7B7F8C"/>';
    o+=T(tx+tw/2,ty+56,'bobinas A+ A− B+ B− (já ligadas)','middle','chips');
    o+=T(tx+tw/2,ty+92,'MKS SERVO42D','middle','bname big')+T(tx+tw/2,ty+110,'FOC · encoder 14 bits · '+(can?'modo CAN':'modo de pulso'),'middle','chips');
    // tela e botões
    o+='<rect x="'+(tx+tw/2-40)+'" y="'+(ty+150)+'" width="80" height="50" rx="4" fill="#0B1530" stroke="#3B4A7A"/>'+T(tx+tw/2,ty+180,can?'SR_vFOC':'CR_vFOC','middle','pin on');
    ['Next','Enter','Menu'].forEach((n,i)=>o+='<circle cx="'+(tx+tw/2-40+i*40)+'" cy="'+(ty+272)+'" r="9" fill="#E5E7EB" stroke="#9CA3AF"/>'+T(tx+tw/2-40+i*40,ty+296,n,'middle','chips'));
    // borne esquerdo (5 vias): homing e CAN
    const lg=['EVCC','EGND','IN_1','CAN H','CAN L'],ly=i=>ty+140+i*20;
    o+='<rect x="'+(tx+6)+'" y="'+(ly(0)-11)+'" width="18" height="'+(20*5+2)+'" rx="3" fill="#2E8B57" stroke="#1F6B42"/>';
    lg.forEach((n,i)=>o+='<circle cx="'+(tx+15)+'" cy="'+ly(i)+'" r="4.5" fill="#C9CCD6"/>'+T(tx+30,ly(i)+4,n,'',can&&i>=3?'pin on':'pin'));
    o+=T(tx+30,ly(4)+26,'jumper 120 Ω: '+(mcp?'ON':'OFF'),'',mcp?'pin on':'chips');
    // borne direito (6 vias), virado para o ESP32
    const rg=['V+','GND','COM','EN','STP','DIR'],ry=i=>ty+140+i*22;
    o+='<rect x="'+(tx+tw-24)+'" y="'+(ry(0)-11)+'" width="18" height="'+(22*6)+'" rx="3" fill="#2E8B57" stroke="#1F6B42"/>';
    rg.forEach((n,i)=>o+='<circle cx="'+(tx+tw-15)+'" cy="'+ry(i)+'" r="4.5" fill="#C9CCD6"/>'+T(tx+tw-30,ry(i)+4,n,'end',can&&i>=2?'pin':'pin on'));
    o+=T(tx+tw/2,ty+th+44,'motor de 40 mm do kit (ou 17HS6001S + placa CAN MB)','middle','chips');
    o+='</g>';
    const RG=n=>[tx+tw-15,ry(rg.indexOf(n))],LGc=n=>[tx+15,ly(lg.indexOf(n))];
    W('v24','24 V → V+',C.v24,[f24,RG('V+')],{rpow:85,top:1});
    W('g24','GND da fonte → GND',C.gnd,[fG,RG('GND')],{rpow:55,top:1});
    if(can){
      // ---- transceptor SN65HVD230 à esquerda; os fios do ESP32 passam por cima da placa ----
      const cx=56,cy=150,cw=150,ch=190;
      const tp=mcp?['VCC','GND','CTX','CRX']:['3V3','GND','CTX','CRX'],tpx=i=>cx+24+i*34;
      if(mcp){   // CJMCU-2551: MCP2551 em 5 V, sem o resistor de 120 Ω (R2 vazio)
        o+='<g class="board"><rect x="'+cx+'" y="'+cy+'" width="'+cw+'" height="'+ch+'" rx="10" fill="#5B1F6E" stroke="#8E3FA8"/>';
        o+='<rect x="'+(cx+45)+'" y="'+(cy+66)+'" width="60" height="40" rx="4" fill="#1A1B22" stroke="#3A3F4D"/>'+T(cx+75,cy+90,'MCP2551','middle','chips');
        o+=T(cx+cw/2,cy+128,'CJMCU-2551','middle','bname')+T(cx+cw/2,cy+146,'transceptor CAN · 5 V','middle','chips');
        o+=T(cx+cw/2,cy+164,'sem 120 Ω (R2 vazio)','middle','chips');
      }else{
        o+='<g class="board"><rect x="'+cx+'" y="'+cy+'" width="'+cw+'" height="'+ch+'" rx="10" fill="#0F3D2A" stroke="#1F6B42"/>';
        o+='<rect x="'+(cx+45)+'" y="'+(cy+70)+'" width="60" height="40" rx="4" fill="#1A1B22" stroke="#3A3F4D"/>'+T(cx+75,cy+94,'VP230','middle','chips');
        o+=T(cx+cw/2,cy+134,'SN65HVD230','middle','bname')+T(cx+cw/2,cy+152,'transceptor CAN · 3,3 V','middle','chips');
        o+=T(cx+cw/2,cy+170,'120 Ω já na placa (R2)','middle','chips');
      }
      tp.forEach((n,i)=>o+='<circle cx="'+tpx(i)+'" cy="'+cy+'" r="4.5" fill="#C9A227"/>'+T(tpx(i),cy+20,n,'middle','pin on'));
      const rp=['CANH','CANL'],rpy=i=>cy+40+i*24;
      rp.forEach((n,i)=>o+='<circle cx="'+(cx+cw)+'" cy="'+rpy(i)+'" r="4.5" fill="#C9A227"/>'+T(cx+cw-12,rpy(i)+4,n,'end','pin on'));
      o+='</g>';
      if(mcp){   // divisor no CRX: a saída do MCP2551 vai a 5 V e o ESP32 só aceita 3,3 V
        const dx=tpx(3),dy=78;
        o+='<g class="board"><rect x="'+(dx-28)+'" y="'+dy+'" width="56" height="46" rx="6" fill="#15161C" stroke="'+C.dir+'"/>'+
          T(dx,dy+18,'divisor','middle','pin on small')+T(dx,dy+36,'1k / 2k','middle','chips')+'</g>';
      }
      const TP=n=>[tpx(tp.indexOf(n)),cy],RP=n=>[cx+cw,rpy(rp.indexOf(n))];
      W('ctx','TX do CAN · '+DG('canTx')+' → CTX',C.step,[P(D('canTx')),TP('CTX')],{over:34,col:760,sig:1});
      W('crx','RX do CAN · CRX → '+DG('canRx')+(mcp?', pelo divisor 1 kΩ / 2 kΩ (5 V → 3,3 V)':''),C.dir,[P(D('canRx')),TP('CRX')],{over:46,col:748,sig:1});
      W('tg','GND do ESP32 → GND do transceptor',C.gnd,[P('GND'),TP('GND')],{over:22,col:772});
      if(mcp)W('t5','VIN (5 V) do ESP32 → VCC do transceptor (só o VIN fica do outro lado)',C.v5,[PR('VIN'),TP('VCC')],{over:10,col:1056});
      else W('t3','3V3 do ESP32 → 3V3 do transceptor',C.v5,[P('3V3'),TP('3V3')],{over:10,col:784});
      W('canh','CAN H: transceptor → CAN H da SERVO42D (par trançado)',C.canH,[RP('CANH'),LGc('CAN H')],{sig:1,top:1});
      W('canl','CAN L: transceptor → CAN L da SERVO42D (par trançado)',C.canL,[RP('CANL'),LGc('CAN L')],{sig:1,top:1});
      if(usb)W('gc','GND da fonte → GND do ESP32 (obrigatório no CAN)',C.gnd,[fG,P('GND')],{path:[fG,[fG[0],510],[736,510],[736,P('GND')[1]],P('GND')]});
    }else{
    sigW('step','STEP · '+D('step')+' → STP',C.step,RG('STP'),{sig:1,top:1});
    sigW('dir','DIR · '+D('dir')+' → DIR',C.dir,RG('DIR'),{sig:1,top:1});
    sigW('ena','EN · '+D('ena')+' → EN'+(ena?' (En = L no menu: LOW = torque)':' (opcional: com En = Hold no menu fica sempre com torque)'),C.ena,RG('EN'),{sig:1,off:!ena,top:1});
    W('com','3V3 do ESP32 → COM (anodo comum das entradas)',C.v5,[P('3V3'),RG('COM')],{top:1});
    }
  }else{
    // ---- TMC2209 ----
    const tx=330,ty=120,tw=200,th=330;
    o+='<g class="board"><rect x="'+tx+'" y="'+ty+'" width="'+tw+'" height="'+th+'" rx="12" fill="url(#tmc)" stroke="#5B3FA0"/>';
    o+='<rect x="'+(tx+50)+'" y="'+(ty+70)+'" width="100" height="100" rx="8" fill="#1A1B22" stroke="#3A3F4D"/>';
    for(let i=0;i<7;i++)o+='<rect x="'+(tx+56+i*13)+'" y="'+(ty+78)+'" width="8" height="84" rx="2" fill="#2A2D36"/>';
    o+=T(tx+tw/2,ty+40,'TMC2209','middle','bname big')+T(tx+tw/2,ty+58,'BTT v1.3 · UART','middle','chips');
    const lg=['VM','GND','2B','2A','1A','1B','VDD','GND'],rg=['EN','MS1','MS2','PDN','CLK','STEP','DIR'];
    const ly=i=>ty+186+i*17,ry=i=>ty+186+i*19;
    lg.forEach((n,i)=>{o+='<circle cx="'+tx+'" cy="'+ly(i)+'" r="4" fill="#C9A227"/>'+T(tx+12,ly(i)+4,n,'','pin on');});
    rg.forEach((n,i)=>{o+='<circle cx="'+(tx+tw)+'" cy="'+ry(i)+'" r="4" fill="#C9A227"/>'+T(tx+tw-12,ry(i)+4,n,'end','pin on');});
    // MS1/MS2 conforme o micropasso
    const msv=TMC_MS[WIRE.tmcMs]||TMC_MS[16];
    [['MS1',msv[0]],['MS2',msv[1]]].forEach(([n,v])=>{const y=ry(rg.indexOf(n));
      o+='<rect x="'+(tx+tw+14)+'" y="'+(y-8)+'" width="40" height="16" rx="8" fill="'+(v==='VDD'?'rgba(110,231,183,.16)':'rgba(138,138,156,.16)')+'" stroke="'+(v==='VDD'?C.v5:C.gnd)+'"/>'+T(tx+tw+34,y+4,v,'middle','pin on small');});
    // capacitor 100 µF
    o+='<g transform="translate('+(tx+tw/2-11)+','+(ty+th+4)+')"><rect x="0" y="0" width="22" height="30" rx="4" fill="#1D3B6B" stroke="#3B6BB5"/><rect x="0" y="0" width="22" height="6" rx="3" fill="#9CB8E8"/></g>'+T(tx+tw/2+20,ty+th+24,'100 µF no VM','','chips');
    o+='</g>';
    const LG=n=>[tx,ly(lg.indexOf(n))],LG2=i=>[tx,ly(i)],RG=n=>[tx+tw,ry(rg.indexOf(n))];
    sigW('step','STEP · '+D('step')+' → STEP',C.step,RG('STEP'),{sig:1});
    sigW('dir','DIR · '+D('dir')+' → DIR',C.dir,RG('DIR'),{sig:1});
    sigW('ena','EN · '+D('ena')+' → EN (LOW = torque)'+(ena?'':' (opcional)'),C.ena,RG('EN'),{sig:1,off:!ena});
    if(uart)W('uart','UART · RX2 (GPIO16) → PDN, com resistor de 1 kΩ (futuro)',C.uart,[P('RX2'),RG('PDN')],{off:1});
    W('vdd','3V3 do ESP32 → VDD (lógica)',C.v5,[P('3V3'),LG2(6)],{path:[P('3V3'),[756,P('3V3')[1]],[756,502],[304,502],[304,ly(6)],LG2(6)]});
    W('gl','GND do ESP32 → GND (lógica)',C.gnd,[P('GND'),LG2(7)],{path:[P('GND'),[768,P('GND')[1]],[768,492],[316,492],[316,ly(7)],LG2(7)]});
    W('v24','24 V → VM',C.v24,[f24,LG('VM')],{power:18});
    W('g24','GND da fonte → GND (motor)',C.gnd,[fG,LG2(1)],{power:28});
    const tm=[['A+','1A'],['A−','1B'],['B+','2A'],['B−','2B']];
    MW.forEach(([n,col,nome],i)=>W('m'+i,'Bobina '+n+' ('+nome+') → '+tm[i][1],col,[mp(i),LG(tm[i][1])],{motor:1}));
  }
  // alimentação do ESP32 (toggle no board): step-down no VIN ou USB-C do computador
  if(usb){
    o+=T(ex+ew/2+12,ey-26,'USB-C do computador','','chips');
    W('usb','USB-C do computador → ESP32 (alimenta e dá o Monitor Serial)',C.v5,[[ex+ew/2,ey-34],[ex+ew/2,ey-4]],{flat:1});
  }else{
    W('b24','24 V → entrada do step-down',C.v24,[[fx+230,fy+37],bIn],{flat:1});
    W('b5','5 V do step-down → VIN',C.v5,[b5,PR('VIN')],{path:[b5,[746,b5[1]],[746,592],[1060,592],[1060,PR('VIN')[1]],PR('VIN')]});
    W('bg','GND do step-down → GND do ESP32 (terra comum)',C.gnd,[bG,PR('GND')],{path:[bG,[760,bG[1]],[760,576],[1046,576],[1046,PR('GND')[1]],PR('GND')]});
  }

  // desenha os fios
  let wl='',wtop='';   // wtop: fios desenhados por cima das placas (saem direto do borne)
  wires.forEach(w=>{
    const [a,b]=w.pts;let d;
    if(w.opt.path)d=poly(w.opt.path);
    else if(w.opt.down){const lx=w.opt.lx,yb=b[1]+14+w.opt.i*6;   // motor → desce pela esquerda da caixa → entra no borne por baixo
      d='M'+a[0]+','+a[1]+' C'+(a[0]+24)+','+a[1]+' '+lx+','+a[1]+' '+lx+','+(a[1]+24)+' L'+lx+','+(yb-10)+' Q'+lx+','+yb+' '+(lx+10)+','+yb+' L'+(b[0]-8)+','+yb+' Q'+b[0]+','+yb+' '+b[0]+','+(yb-8)+' L'+b[0]+','+b[1];}
    else if(w.opt.vert){d='M'+a[0]+','+a[1]+' C'+a[0]+','+(a[1]-20)+' '+b[0]+','+(b[1]+30)+' '+b[0]+','+b[1];}       // fonte → borne
    else if(w.opt.power){const yy=a[1]-w.opt.power,xx=b[0]-24-w.opt.power;   // sobe, contorna pela esquerda e entra no borne
      d='M'+a[0]+','+a[1]+' L'+a[0]+','+(yy+8)+' Q'+a[0]+','+yy+' '+(a[0]-8)+','+yy+' L'+(xx+8)+','+yy+' Q'+xx+','+yy+' '+xx+','+(yy-8)+' L'+xx+','+(b[1]+8)+' Q'+xx+','+b[1]+' '+(xx+8)+','+b[1]+' L'+b[0]+','+b[1];}
    else if(w.opt.over){const yl=w.opt.over,xc=w.opt.col;   // sai do ESP32 até a coluna xc, sobe, cruza por cima da placa e desce no pino
      d='M'+a[0]+','+a[1]+' L'+xc+','+a[1]+' L'+xc+','+yl+' L'+b[0]+','+yl+' L'+b[0]+','+b[1];}
    else if(w.opt.rpow){const xr=b[0]+w.opt.rpow;   // fonte → sobe → entra no borne pela direita
      d='M'+a[0]+','+a[1]+' L'+a[0]+','+(a[1]-40+w.opt.rpow/4)+' Q'+a[0]+','+(a[1]-60+w.opt.rpow/4)+' '+(a[0]+20)+','+(a[1]-60+w.opt.rpow/4)+' L'+(xr-16)+','+(a[1]-60+w.opt.rpow/4)+' Q'+xr+','+(a[1]-60+w.opt.rpow/4)+' '+xr+','+(a[1]-76+w.opt.rpow/4)+' L'+xr+','+(b[1]+16)+' Q'+xr+','+b[1]+' '+(xr-16)+','+b[1]+' L'+b[0]+','+b[1];}
    else if(w.opt.flat){d='M'+(a[0])+','+(a[1])+' L'+b[0]+','+b[1];}
    else if(w.opt.bend){d='M'+a[0]+','+a[1]+' C'+a[0]+','+(a[1]-w.opt.bend)+' '+(b[0]-w.opt.bend)+','+b[1]+' '+b[0]+','+b[1];}
    else d=curve(a,b);
    const g='<g class="wire'+(w.opt.off?' off':'')+'" data-id="'+w.id+'" data-label="'+w.label+'">'+
      '<path d="'+d+'" class="halo"/><path d="'+d+'" stroke="'+w.color+'" class="core"/>'+(w.opt.sig&&!w.opt.off?'<path d="'+d+'" class="flow"/>':'')+
      '<circle cx="'+a[0]+'" cy="'+a[1]+'" r="3.2" fill="'+w.color+'"/><circle cx="'+b[0]+'" cy="'+b[1]+'" r="3.2" fill="'+w.color+'"/></g>';
    if(w.opt.top)wtop+=g;else wl+=g;
  });
  const defs='<defs><linearGradient id="pcb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16203A"/><stop offset="1" stop-color="#0F1628"/></linearGradient>'+
    '<linearGradient id="chip" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3A3E4A"/><stop offset="1" stop-color="#22252E"/></linearGradient>'+
    '<linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2B2E37"/><stop offset="1" stop-color="#1A1C22"/></linearGradient>'+
    '<linearGradient id="tmc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3B2A6B"/><stop offset="1" stop-color="#271B4A"/></linearGradient></defs>';
  return '<svg viewBox="0 0 1072 620" class="wsvg">'+defs+wl+o+wtop+'</svg>';
}

function wireRows(){
  const tb=WIRE.drv==='tb6600',ena=!!(S&&S.enaUse);
  if(WIRE.drv==='servo42d'&&WIRE.svBus==='can'){
    const usb=WIRE.pwr==='usb';
    const mcp=WIRE.xcvr==='mcp2551';
    const r=[[C.step,'CAN TX',DG('canTx'),'CTX do transceptor'],[C.dir,'CAN RX',mcp?D('canRx')+', por 1 kΩ (+ 2 kΩ ao GND)':DG('canRx'),'CRX do transceptor'],
      (mcp?[C.v5,'Transceptor','VIN (5 V) / GND do ESP32','VCC / GND']:[C.v5,'Transceptor','3V3 / GND do ESP32','3V3 / GND']),[C.canH,'CAN H','CANH do transceptor','CAN H da SERVO42D'],[C.canL,'CAN L','CANL do transceptor','CAN L da SERVO42D'],
      [C.v24,'Potência','Fonte 24 V + / −','V+ / GND'],[C.gnd,'GND comum',usb?'Fonte 24 V −':'pelo step-down',usb?'GND do ESP32 (obrigatório)':'GND do ESP32'],
      (usb?[C.v5,'ESP32','USB-C (computador)','conector USB do DevKit']:[C.v5,'ESP32','Step-down 5 V','VIN (+ GND comum)'])];
    return r.map(([c,a,b,d])=>'<div class="wrow"><i style="background:'+c+'"></i><b>'+a+'</b><span>'+b+'</span><span class="arr">→</span><span>'+d+'</span></div>').join('');
  }
  if(WIRE.drv==='servo42d'){
    const r=[[C.step,'STEP',DG('step'),'STP'],[C.dir,'DIR',DG('dir'),'DIR'],[C.ena,'EN'+(ena?'':' · opcional'),DG('ena'),'EN (En = L: LOW = torque)'],
      [C.v5,'Anodo comum','3V3','COM'],[C.v24,'Potência','Fonte 24 V +','V+'],[C.gnd,'GND potência','Fonte 24 V −','GND'],
      (WIRE.pwr==='usb'?[C.v5,'ESP32','USB-C (computador)','conector USB do DevKit']:[C.v5,'ESP32','Step-down 5 V','VIN (+ GND comum)']),[C.uart,'CAN · fase 2','transceptor SN65HVD230','CAN H / CAN L']];
    return r.map(([c,a,b,d])=>'<div class="wrow"><i style="background:'+c+'"></i><b>'+a+'</b><span>'+b+'</span><span class="arr">→</span><span>'+d+'</span></div>').join('');
  }
  const r=tb?[
    [C.step,'STEP',DG('step'),'PUL+'],[C.dir,'DIR',DG('dir'),'DIR+'],[C.ena,'ENA'+(ena?'':' · opcional'),DG('ena'),'ENA+'],
    [C.gnd,'GND sinal','GND','PUL−, DIR−, ENA−'],[C.v24,'Potência','Fonte 24 V +','VCC'],[C.gnd,'GND potência','Fonte 24 V −','GND'],
    [C.mA1,'Bobina A','vermelho / verde','A+ / A−'],[C.mB1,'Bobina B','amarelo / azul','B+ / B−'],(WIRE.pwr==='usb'?[C.v5,'ESP32','USB-C (computador)','conector USB do DevKit']:[C.v5,'ESP32','Step-down 5 V','VIN (+ GND comum)'])]
   :[[C.step,'STEP',DG('step'),'STEP'],[C.dir,'DIR',DG('dir'),'DIR'],[C.ena,'EN'+(ena?'':' · opcional'),DG('ena'),'EN (LOW = torque)'],
    [C.v5,'Lógica','3V3','VDD'],[C.gnd,'GND lógica','GND','GND (lado lógico)'],[C.v24,'Potência','Fonte 24 V + (100 µF)','VM'],[C.gnd,'GND potência','Fonte 24 V −','GND (lado motor)'],
    [C.mA1,'Bobina A','vermelho / verde','1A / 1B'],[C.mB1,'Bobina B','amarelo / azul','2A / 2B'],[C.uart,'UART · futuro',motorPins().includes(16)?'GPIO 16 ocupado pelo motor':'RX2 (GPIO 16) + 1 kΩ','PDN']];
  return r.map(([c,a,b,d])=>'<div class="wrow"><i style="background:'+c+'"></i><b>'+a+'</b><span>'+b+'</span><span class="arr">→</span><span>'+d+'</span></div>').join('');
}

function renderWiring(){
  const box=$('wdiag');box.classList.add('fade');
  setTimeout(()=>{
    const arm=WIRE.drv==='braco';
    box.innerHTML=arm?armSVG():wiringSVG();box.classList.remove('fade');
    $('wtable').innerHTML=arm?armRows():wireRows();
    applyArmGrp();
    box.querySelectorAll('.pwrbtn').forEach(g=>g.onclick=()=>{WIRE.pwr=g.dataset.pwr;saveWire();renderWiring();});
    box.querySelectorAll('.wire').forEach(g=>{
      g.addEventListener('mouseenter',e=>{box.classList.add('dim');g.classList.add('hl');const t=$('wtip');t.textContent=g.dataset.label;t.hidden=false;});
      g.addEventListener('mousemove',e=>{const r=box.getBoundingClientRect(),t=$('wtip');t.style.left=(e.clientX-r.left+14)+'px';t.style.top=(e.clientY-r.top+14)+'px';});
      g.addEventListener('mouseleave',()=>{box.classList.remove('dim');g.classList.remove('hl');$('wtip').hidden=true;});
    });
  },120);
  pinInfo();
  // painel de configuração
  const tb=WIRE.drv==='tb6600',sv=WIRE.drv==='servo42d',arm=WIRE.drv==='braco';
  document.querySelectorAll('#dseg button').forEach(b=>b.classList.toggle('active',b.dataset.d===WIRE.drv));
  $('tab-wire').querySelector('.wgrid').classList.toggle('arm',arm);$('armBar').hidden=!arm;
  if(arm){$('wname').textContent='braço completo';renderArmCard();syncMsHint();return;}
  $('cfg-tb').hidden=!tb;$('cfg-tmc').hidden=tb||sv;$('cfg-sv').hidden=!sv;
  const can=sv&&WIRE.svBus==='can';
  $('wname').textContent=tb?'TB6600':sv?(can?'SERVO42D · CAN':'SERVO42D · pulso'):'TMC2209';
  $('msSync').closest('section').hidden=can;   // no CAN não há pulsos, o micropasso do ESP32 não importa
  if(sv){
    const ena=!!(S&&S.enaUse);
    document.querySelectorAll('#busSeg button').forEach(b=>b.classList.toggle('active',b.dataset.b===WIRE.svBus));
    $('svMs').value=String(WIRE.svMs);$('svMa').value=String(WIRE.svMa);$('svMsRow').hidden=can;$('xcvrRow').hidden=!can;
    document.querySelectorAll('#xcvrSeg button').forEach(b=>b.classList.toggle('active',b.dataset.x===WIRE.xcvr));
    const rows=can?[['CAL','rodar com o eixo solto, antes de acoplar a redução'],['Mode','SR_vFOC (comandos pelo CAN + FOC)'],['Ma',WIRE.svMa+' mA'],
      ['CanRate','500K (o mesmo do ESP32)'],['CanID','01 na bancada (no braço: número do joint)'],(WIRE.xcvr==='mcp2551'?['Jumper','120 Ω ON (o CJMCU-2551 vem sem terminação; se puder, 120 Ω também entre CANH e CANL no módulo)']:['Jumper','120 Ω OFF com um motor só (no braço: ON só no último)']),
      ['Protect','Disable nos testes de travamento; Enable no braço']]:[['CAL','rodar com o eixo solto, antes de acoplar a redução'],['Mode','CR_vFOC (pulso + FOC)'],['Ma',WIRE.svMa+' mA'],
      ['MStep',String(WIRE.svMs)],['En',ena?'L (LOW no GPIO '+PINS.ena+' = torque)':'Hold (sempre com torque, EN solto)'],['Dir','CW (troque aqui se girar ao contrário)'],
      ['MPlyer','Enable (interpola para 1/256)'],['Protect','Disable nos testes de travamento; Enable no braço']];
    $('svMenu').innerHTML=rows.map(([a,b])=>'<div class="wrow"><b>'+a+'</b><span>'+b+'</span></div>').join('');
    $('svNote').innerHTML=can?'No CAN o GND do ESP32 tem que estar ligado no GND da fonte: o transceptor e a placa medem o sinal em relação a ele. STEP, DIR, EN e COM ficam sem fio. Precisa do firmware com CAN, que ainda não está no testador.'+(WIRE.xcvr==='mcp2551'?' O MCP2551 pede 4,5–5,5 V: no USB-C o VIN pode ficar em ~4,6 V por causa do diodo do DevKit; se a comunicação falhar, alimente pelo step-down.':'')
      :'As entradas são de anodo comum: COM vai no 3V3 do ESP32, porque os sinais são de 3,3 V. Neste modo o firmware é o mesmo do TB6600 e do TMC2209.';
    $('svInfo').innerHTML=can?'Comandos do manual: 31H lê o encoder (16.384 por volta), F3H liga o torque, F5H vai para uma posição absoluta. Cada mensagem termina com o CRC = ID + bytes, em 8 bits.':(WIRE.svMa>2000?'<span style="color:var(--accent-warning)">Acima de 2 A: confira a corrente nominal do motor.</span> ':'')+
      'Com MStep '+WIRE.svMs+', 600 rpm no motor pedem '+Math.round(600*200*WIRE.svMs/60/1000)+' kHz de pulsos (a placa aceita até 160 kHz).';
  }else if(tb){
    const ms=TB_MS.find(m=>m[0]===WIRE.tbMs)||TB_MS[4],cu=TB_CUR.find(c=>c[0]===+WIRE.tbCur)||TB_CUR[2];
    $('tbMs').value=ms[0];$('tbCur').value=String(cu[0]);
    $('dipRow').innerHTML=[ms[2],ms[3],ms[4],cu[2],cu[3],cu[4]].map((v,i)=>'<div class="dsw'+(v==='ON'?' on':'')+'"><span></span><b>S'+(i+1)+'</b><em>'+v+'</em></div>').join('');
    $('tbInfo').innerHTML=ms[5]+' pulsos/volta · corrente '+cu[0].toFixed(1)+' A (pico '+cu[1].toFixed(1)+' A)'+(cu[1]>1.75?' · <span style="color:var(--accent-warning)">acima do 17HS4401 (1,7 A)</span>':'');
  }else{
    $('tmcMs').value=String(WIRE.tmcMs);$('irms').value=WIRE.irms;
    const msv=TMC_MS[WIRE.tmcMs];
    $('tmcInfo').innerHTML='MS1 → <b>'+msv[0]+'</b> · MS2 → <b>'+msv[1]+'</b><br>Vref ≈ <b>'+(WIRE.irms*1.41).toFixed(2)+' V</b> para '+(+WIRE.irms).toFixed(2)+' A RMS'+(WIRE.irms>1.2?' · <span style="color:var(--accent-warning)">use dissipador e ventilação</span>':'');
  }
  syncMsHint();
}
function drvMicro(){return WIRE.drv==='tb6600'?(TB_MS.find(m=>m[0]===WIRE.tbMs)||TB_MS[4])[1]:WIRE.drv==='servo42d'?+WIRE.svMs:+WIRE.tmcMs;}
function syncMsHint(){
  if(!S)return;const want=drvMicro(),same=S.micro===want;
  const html=same?'<span class="badge ok">ESP32 também em '+(want==1?'passo cheio':'1/'+want)+'</span>'
    :'<span class="badge warn">ESP32 está em '+(S.micro==1?'passo cheio':'1/'+S.micro)+'</span><button class="btn sm" id="msApply">Usar '+(want==1?'passo cheio':'1/'+want)+' no ESP32</button>';
  if(html===msHtml)return;msHtml=html;$('msSync').innerHTML=html;
  const b=$('msApply');if(b)b.onclick=async()=>{setBtnLoading(b,true,'Aplicando…');const j=await api('/motor',{method:'POST',body:new URLSearchParams({ms:want,ratio:S.ratio})});
    if(!j.ok){setBtnLoading(b,false);toast(j.error||'Não consegui aplicar','err');return;}mPend={ms:want,ratio:+S.ratio,t:Date.now()};};
}
document.querySelectorAll('#dseg button').forEach(b=>b.onclick=()=>{WIRE.drv=b.dataset.d;saveWire();renderWiring();});
$('tbMs').onchange=()=>{WIRE.tbMs=$('tbMs').value;saveWire();renderWiring();};
$('tbCur').onchange=()=>{WIRE.tbCur=+$('tbCur').value;saveWire();renderWiring();};
$('tmcMs').onchange=()=>{WIRE.tmcMs=+$('tmcMs').value;saveWire();renderWiring();};
document.querySelectorAll('#xcvrSeg button').forEach(b=>b.onclick=()=>{WIRE.xcvr=b.dataset.x;saveWire();renderWiring();});
document.querySelectorAll('#busSeg button').forEach(b=>b.onclick=()=>{WIRE.svBus=b.dataset.b;saveWire();renderWiring();});
$('svMs').onchange=()=>{WIRE.svMs=+$('svMs').value;saveWire();renderWiring();};
$('svMa').onchange=()=>{WIRE.svMa=+$('svMa').value;saveWire();renderWiring();};
SV_MS.forEach(m=>{const o=document.createElement('option');o.value=String(m);o.textContent=String(m)+(m===16?' (padrão)':'');$('svMs').appendChild(o);});
SV_MA.forEach(m=>{const o=document.createElement('option');o.value=String(m);o.textContent=m+' mA'+(m===1600?' (padrão)':'');$('svMa').appendChild(o);});
$('irms').onchange=()=>{const v=Math.max(0.1,Math.min(2,+$('irms').value||1));WIRE.irms=v;saveWire();renderWiring();};
// Diz de onde vieram os pinos do desenho e avisa quando o Braço (mapa próprio) não serve para o firmware atual.
const ARM_USE={32:'CAN TX',33:'CAN RX',25:'STEP do J4',26:'DIR do J4',27:'EN dos TMC2209',13:'STEP do J5',14:'DIR do J5',17:'UART TX',16:'UART RX',
  18:'SCK da tela',23:'SDA da tela',5:'CS da tela',4:'DC da tela',21:'SDA da flange',22:'SCL da flange',19:'PWM da flange',34:'ID da ferramenta',36:'Hall J4',39:'Hall J5'};
function pinInfo(){
  const [a,b,c]=motorPins(),list='STEP '+a+', DIR '+b+' e ENA '+c,arm=WIRE.drv==='braco',can=WIRE.drv==='servo42d'&&WIRE.svBus==='can';
  let t,warn=false;
  if(arm){
    const want=[25,26,27],hit=[['STEP',a],['DIR',b],['ENA',c]].filter(([,g],i)=>g!==want[i]&&ARM_USE[g]);
    warn=!!pinsFrom&&String(want)!==String([a,b,c]);
    t=warn?'O Braço tem um mapa de pinos próprio, para um firmware que ainda não existe. O firmware atual usa '+list+
      (hit.length?', e no braço '+hit.map(([n,g])=>'o GPIO '+g+' é '+ARM_USE[g]).join(', '):'')+'. Não ligue o braço assim com este firmware.'
      :'Mapa de pinos próprio do braço (planejado).';
  }else if(can)t='CAN em pinos livres, ainda sem suporte no firmware: TX '+PINS.canTx+' e RX '+PINS.canRx+'. Os pinos do motor ('+list+') ficam sem fio.';
  else if(pinsFrom==='fw')t='Pinos informados pelo ESP32: '+list+'.'+([a,b,c].every(g=>[15,2,4,16,17,5,18,19,21,3,1,22,23].includes(g))?' Todos no lado do 3V3, o direito da placa com o USB para baixo (no desenho o USB está para cima).':'');
  else if(pinsFrom==='old'){warn=true;t='O firmware gravado é antigo e não informa os pinos. O desenho usa os que ele tinha: '+list+'.';}
  else{warn=true;t='O ESP32 ainda não respondeu. O desenho mostra os pinos padrão ('+list+'): confira antes de ligar.';}
  const e=$('pinWarn');e.hidden=false;e.classList.toggle('calm',!warn);if(e.textContent!==t)e.textContent=t;
  $('enaPin').textContent='pino GPIO '+c;$('enaTip').dataset.tip=$('enaTip').dataset.tip.replace(/GPIO \d+/,'GPIO '+c);
}
let wireEna=null,msHtml='';
function wiringTick(s){
  const moved=syncPins(s);
  if(moved||wireEna!==!!s.enaUse){wireEna=!!s.enaUse;if(!$('tab-wire').hidden)renderWiring();}
  pinInfo();syncMsHint();
}
TB_MS.forEach(m=>{const o=document.createElement('option');o.value=m[0];o.textContent=(m[1]==1?'Passo cheio':'1/'+m[0])+' · '+m[5]+' pulsos/volta';$('tbMs').appendChild(o);});
TB_CUR.forEach(c=>{const o=document.createElement('option');o.value=String(c[0]);o.textContent=c[0].toFixed(1)+' A (pico '+c[1].toFixed(1)+' A)';$('tbCur').appendChild(o);});
