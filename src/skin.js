export const skin=`
:root{--ink:#071d38;--snow:#f5f9ff;--sun:#ffcc45;--ice:#8eddf4;--fire:#ff583d;--soft:#bfd2e3;--line:#adc9e239;--plate:rgba(7,27,49,.92);--safe-x:max(env(safe-area-inset-left,0px),env(safe-area-inset-right,0px));--safe-t:env(safe-area-inset-top,0px);--safe-b:env(safe-area-inset-bottom,0px);--edge:max(var(--safe-x),clamp(20px,5.2vw,114px));color-scheme:dark}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{width:100%;height:100%;margin:0;overflow:hidden;background:#092344;color:var(--snow);font:16px/1.36 system-ui,sans-serif;font-variant-numeric:tabular-nums;user-select:none;overscroll-behavior:none}
:lang(zh-Hant){line-break:strict}
button,input,select{font:inherit;color:inherit}
button,select{cursor:pointer}
button{border:0;background:none;display:inline-flex;align-items:center;justify-content:center;gap:.67em;padding:0;color:inherit;font-weight:700;line-height:1.2;min-height:42px;touch-action:manipulation}
button:hover{color:var(--sun)}
:is(button,select,input):focus-visible,.pad :is(button,select,input):focus{outline:3px solid var(--ice);outline-offset:4px}
button:disabled{opacity:.48;cursor:default}
h1,h2,h3,p{margin:0} h1,h2,h3{line-height:1.04}
kbd{font:700 .75em/1.2 system-ui;color:inherit;border:1px solid currentColor;padding:3px 6px;border-radius:4px;opacity:.8}
svg,canvas{display:block}
.icon{width:1.28em;height:1.28em;flex:none}
#mountain{position:fixed;inset:0;touch-action:none}
#screen{position:fixed;inset:0;pointer-events:none}
#screen>*{pointer-events:auto}
.view{position:absolute;inset:0;isolation:isolate}
.primary{position:relative;isolation:isolate;justify-content:space-between;min-height:clamp(50px,7vh,69px);padding:0 1.45em;gap:2.2em;font-size:clamp(17px,1.43vw,24px);font-weight:800;color:var(--ink);transition:transform .16s ease}
.primary:before{content:"";position:absolute;inset:0;z-index:-1;background:var(--sun);clip-path:polygon(11px 0,100% 0,calc(100% - 11px) 100%,0 100%)}
.primary:hover{color:#051626;transform:translateX(4px)}
.primary:hover:before{background:#ffdd7f}
.primary .icon{width:1.1em}
.event{display:flex;align-items:center;gap:13px;font-size:clamp(16px,1.6vw,24px);letter-spacing:-.03em;font-weight:800}
.event svg{width:2em;flex:none}
.topbar{display:flex;align-items:center;justify-content:space-between;gap:18px}
.tools{display:flex;align-items:center;gap:9px}
.tools button,.smallBtn{background:rgba(6,25,47,.68);color:#fff;border:1px solid #ecf9ff30;min-width:44px;padding:0 .72em;border-radius:6px;backdrop-filter:blur(9px)}
.tools button:hover,.smallBtn:hover{border-color:var(--sun);color:var(--sun)}
.tools button .icon{width:18px}
.smallBtn.active{color:var(--ink);background:var(--sun)}
.title{display:flex;flex-direction:column;justify-content:space-between;padding:max(4.5vh,env(safe-area-inset-top)) var(--edge) max(5vh,env(safe-area-inset-bottom));background:linear-gradient(90deg,rgba(4,21,43,.90),rgba(4,24,48,.63) 27%,rgba(2,20,38,.07) 57%,transparent 73%),linear-gradient(0deg,#09203980,transparent 23%)}
.title .event{filter:drop-shadow(0 1px 4px #051a2a80)}
.start{display:flex;flex-direction:column;align-items:flex-start;gap:clamp(18px,4.2vh,46px);margin:0 0 1vh -.4vw;width:43vw;max-width:870px}
.start h1{width:100%}
.start h1 svg{width:100%;filter:drop-shadow(0 4px 11px #0002)}
.start p{margin:1em 0 0 .45vw;font-size:clamp(16px,1.38vw,26px);font-weight:480;letter-spacing:-.013em;text-shadow:0 1px 5px #001833}
.start .primary{min-width:clamp(224px,21vw,358px)}
.start .links{display:flex;gap:clamp(22px,2.4vw,46px);font-size:clamp(15px,1.18vw,20px);margin:-.65em 0 0 .45vw}
.start .links button{filter:drop-shadow(0 1px 5px #001d35)}
.titleFoot{display:flex;justify-content:space-between;align-items:flex-end;gap:1em;font-size:clamp(12px,1.04vw,17px);font-weight:650;text-shadow:0 1px 6px #001124}
.live{display:flex;align-items:center;gap:.62em}
.live i{width:8px;height:8px;display:inline-block;border-radius:50%;background:var(--sun)}
.readings{display:flex;align-items:baseline;gap:.4em}
.readings b{font-size:1.55em;letter-spacing:-.035em;font-weight:800}
.readings b+b{margin-left:.62em}
.readings span{border-right:1px solid #fff9;height:1.22em;margin:0 .58em}
.page{display:flex;flex-direction:column;padding:clamp(15px,3.4vh,54px) var(--edge);background:linear-gradient(110deg,#061a32fa,#0c304deb);overflow:auto}
.page h2,.panel h2{font-weight:800;font-size:clamp(25px,4.3vh,53px);letter-spacing:-.045em}
.page .topbar{flex:none}
.page .topbar h2{margin-right:auto}
.backBtn{width:42px;flex:none;border-radius:50%;border:1px solid #fff5}
.tabs{display:flex;gap:clamp(16px,3vw,56px);border-bottom:1px solid var(--line);margin:clamp(12px,2.6vh,34px) 0;flex:none}
.tabs button{position:relative;font-size:clamp(14px,1.29vw,23px);padding:0 0 .78em;min-height:39px;color:var(--soft);white-space:nowrap}
.tabs button.active,.tabs button:hover{color:white}
.tabs button.active:after{content:"";position:absolute;bottom:-1px;width:100%;height:4px;background:var(--sun);transform:skewX(-20deg)}
.planBody{display:grid;grid-template-columns:minmax(270px,29%) minmax(0,1fr);gap:clamp(22px,3.2vw,64px);flex:1;min-height:370px}
.routeList{display:flex;flex-direction:column;align-items:stretch;gap:8px;justify-content:center}
.route{display:flex;position:relative;text-align:left;background:#a0d9ff0c;flex-direction:column;align-items:stretch;padding:clamp(10px,1.7vh,23px) clamp(12px,1.32vw,28px);min-height:0;gap:.38em;border-left:4px solid var(--route);color:#e6f3ff}
.route.active{background:var(--snow);color:var(--ink)}
.route b{font-size:clamp(17px,1.58vw,29px);letter-spacing:-.028em;font-weight:800;display:flex;align-items:center;justify-content:space-between}
.route small{font-weight:620;opacity:.76;font-size:clamp(12px,1vw,18px);display:flex;justify-content:space-between}
.route .icon{width:1em;height:1em}
.brief{color:var(--soft);font-size:clamp(13px,1.06vw,19px);line-height:1.43;margin:1.08em 0 .55em}
.brief strong{display:block;color:var(--snow);font-weight:650;margin-bottom:.4em}
.chart{position:relative;overflow:hidden;background:#2c455c;display:flex;min-height:0;border-radius:5px}
.chart canvas{width:100%;height:100%;cursor:crosshair}
.chart .chartBar,.chart .gatePicker{position:absolute;left:0;right:0;display:flex;align-items:center;justify-content:space-between;pointer-events:none}
.chart .chartBar{top:0;padding:14px 19px 42px;font-size:clamp(12px,1vw,18px);font-weight:700;background:linear-gradient(#071c35ad,transparent);text-shadow:0 2px 3px #061a32}
.chart .gatePicker{bottom:0;background:linear-gradient(transparent,#05192fd9);padding:28px 15px 12px;font-weight:650;gap:8px}
.scout{position:absolute;left:2.4%;bottom:max(13%,54px);width:35%;aspect-ratio:1.74;max-height:36%;border:1px solid #ffffffa1;box-shadow:0 2px 12px #061a3288;background:var(--ink);border-radius:3px;overflow:hidden}
.scout span{position:absolute;left:0;bottom:0;right:0;text-align:left;padding:9% 5% 3%;line-height:1;font-size:clamp(10px,1vw,17px);background:linear-gradient(transparent,#02162dc9);text-shadow:0 1px 3px #000}
.scout canvas{position:absolute;inset:0;cursor:zoom-in}
.scout.big{inset:0;width:100%;height:100%;max-height:none;border:0}
.scout.big span{display:none}
.scout.big canvas{cursor:zoom-out}
@media(max-width:790px),(max-height:520px){
  .scout{left:1.9%;bottom:43px;width:32%;max-height:31%}
  .scout span{font-size:10px}
}
.gatePicker button{pointer-events:auto;min-width:40px}
.gatePicker .gateName{display:flex;align-items:center;gap:.75em}
.gateName em{font-size:.85em;color:var(--sun);font-weight:750;font-style:normal}
.planFoot{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:clamp(16px,3vh,41px)}
.equipment{display:flex;gap:10px}
.equipment button{font-size:clamp(13px,1.03vw,18px);gap:.55em;background:#acd5ef12;padding:.7em 1.05em;border-radius:4px;border:1px solid var(--line)}
.equipment button .icon{color:var(--ice)}.pad .equipment kbd{font-size:12px}
.equipment button.active{border-color:var(--sun)}
.equipment i{width:1em;height:1.08em;transform:skewX(-12deg)}
.veil{display:grid;place-items:center;padding:max(15px,var(--safe-t)) max(15px,var(--safe-x)) max(15px,var(--safe-b));background:#051c346e;backdrop-filter:blur(8px)}
.panel{display:flex;flex-direction:column;gap:1em;max-height:100%;overflow:auto;background:var(--plate);border-top:3px solid var(--sun);width:min(100%,600px);padding:clamp(18px,3.3vh,36px);box-shadow:0 24px 90px #0003}
.panel .topbar{margin-bottom:.5em}
.panel .topbar h2{font-size:clamp(25px,3.43vh,35px)}
.panel p{color:var(--soft)}
.panel .action{justify-content:flex-start;font-size:1.08em;gap:.84em}
.panel .row{display:flex;align-items:center;justify-content:space-between;gap:1em;padding:10px 0;border-bottom:1px solid var(--line)}
.row select{padding:6px 1.9em 6px 10px;background:#1e3a53;border:1px solid #ccdfff40;border-radius:5px;max-width:53%}
.panel input{accent-color:var(--sun);cursor:pointer;flex:none;max-width:40%}
.panel input[type=checkbox]{width:22px;height:22px}
.snapshot{padding:.2em 0 .4em}
.snapshot header{font-size:.94em;font-weight:670;color:var(--ice)}
.snapshot>div{display:flex;gap:20px;margin:.85em 0 .44em}
.snapshot>div>div{flex:1;display:flex;flex-direction:column}
.snapshot small{color:var(--soft);font-size:.84em}
.snapshot b{font-size:clamp(17px,1.75vw,25px);white-space:nowrap}
.snapshot p{font-size:.91em;color:var(--sun);margin-top:.86em}
.options{display:grid;gap:1.65em 3em}
.options h3{font-size:.81em;text-transform:uppercase;letter-spacing:.075em;color:var(--ice);margin-bottom:.66em}
.options .assistHelp{font-size:.82em;color:var(--ice);padding:4px 0 .7em}
.options .row:has([data-setting=assist]){border:0;padding-bottom:3px}
.options .row{gap:.4em;padding:9px 0;min-height:45px}
.adjust{flex:none;display:flex;width:min(53%,182px);align-items:center;gap:8px}
.adjust span{font-size:.84em;width:3.2em;text-align:right;color:var(--soft)}
.adjust input[type=range]{max-width:100%;min-width:0;flex:1;margin:0}
.options .row:has(:disabled){opacity:.42}
.optionFoot{display:flex;align-items:center;justify-content:space-between;margin-top:.62em;gap:14px}
.optionFoot .primary{min-width:32%}
@media(min-width:770px){
  .panel:has(.options){width:min(98%,960px)}
  .options{grid-template-columns:1fr 1fr}
}
@media(max-width:860px),(max-height:580px){
  .options{font-size:14px;column-gap:2em}
  .options .row{min-height:39px;padding:.53em 0}
}
@media(max-width:390px){
  .adjust{gap:5px}
  .optionFoot .primary{gap:1.1em}
}
.selectList{display:grid;gap:8px}
.wardrobe{display:flex;flex-direction:column;padding:clamp(15px,3.6vh,54px) var(--edge) max(clamp(15px,3.6vh,54px),var(--safe-b));background:linear-gradient(90deg,#02152bde,transparent 66%),linear-gradient(transparent 76%,#031428b3);overflow:auto}
.wardrobe .topbar{justify-content:flex-start;text-shadow:0 1px 7px #00172d}
.wardrobe h2{font-size:clamp(24px,4.1vh,50px);letter-spacing:-.038em}
.rack{width:clamp(325px,35vw,620px);margin-block:auto;display:flex;flex-direction:column;gap:clamp(13px,3.3vh,42px);padding-block:4vh}
.rack .choice{text-shadow:0 1px 3px #04142c;background:#061e37da;padding:clamp(10px,2.1vh,30px);font-size:clamp(16px,1.36vw,23px);min-height:clamp(55px,8.3vh,105px);backdrop-filter:blur(8px)}
.rack .choice.active{background:#f1f7ff;color:var(--ink);text-shadow:none}
.rack .choice.active small{color:#405570}
.rack small{font-size:.79em;line-height:1.3;color:#e0edfb}
.rack .icon{font-size:.87em;opacity:.83}
.rack .choice i{width:1.78em;height:1.78em}
.chooseKit .primary{width:100%}
.kitName{position:absolute;bottom:6vh;right:var(--edge);text-align:right;text-shadow:0 2px 12px #00132d9c,0 1px 4px #001225}
.kitName strong{display:block;font-size:clamp(32px,4vw,70px);font-weight:850;letter-spacing:-.04em;line-height:1.17}
.kitName span{font-size:clamp(14px,1.17vw,24px);font-weight:600}
.choice{padding:1em;gap:.82em;display:flex;align-items:center;text-align:left;background:#a0cada13;justify-content:flex-start;border-left:4px solid transparent}
.choice.active{background:#a0cada24;border-left-color:var(--sun)}
.choice small{display:block;font-weight:500;color:var(--soft);margin-top:.28em}
.choice .icon:last-child{margin-left:auto}
.choice i{width:37px;height:32px;transform:skewX(-10deg);flex:none}
@media(max-width:840px){
  :root{--edge:max(var(--safe-x),3.6vw)}
  .event{gap:8px}.equipment button{padding:8px 10px;font-size:12px}.planBody{grid-template-columns:235px 1fr}
}
@media(orientation:portrait){
  .wardrobe{background:linear-gradient(#02153170,transparent 23%,#031a31d4 61%,#041b35);padding-top:max(17px,env(safe-area-inset-top))}
  .wardrobe .topbar{gap:10px}
  .kitName{position:static;order:1;margin-top:auto;padding-top:25vh;text-align:left}
  .kitName strong{font-size:32px}
  .rack{width:100%;margin:0;order:2;padding:14px 0 0}
  .rack .choice{padding:9px 15px;min-height:50px;font-size:15px}
  .rack .selectList{gap:4px}
  .rack .choice i{width:1.56em;height:1.56em}
  :root{--edge:max(var(--safe-x),6vw)}
  .title{background:linear-gradient(0deg,#031a34f5,#051e3ceb 30%,#041d3899 48%,transparent 64%),linear-gradient(180deg,#051d398c,transparent 21%);padding-top:max(3vh,env(safe-area-inset-top))}
  .title .topbar{margin-bottom:auto}.start{width:100%;margin:0;gap:2.9vh}
  .start h1{width:80vw}.start p{font-size:clamp(14px,3.6vw,25px)}
  .start .links{font-size:16px;gap:24px}
  .titleFoot{margin-top:3.8vh}
  .readings b{font-size:1.25em}.titleFoot{font-size:11px}
  .event{font-size:15px}.tools{gap:6px}.tools button{font-size:13px;min-height:40px;min-width:40px}
  .planBody{display:flex;flex-direction:column;gap:1.7vh;min-height:auto;flex:auto}
  .chart{height:clamp(235px,37vh,460px);flex:none;order:-1}
  .routeList{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
  .routeList .brief{grid-column:1/-1;margin:4px 0;line-height:1.3}
  .route{padding:9px 6px;border-left:0;border-top:3px solid var(--route);justify-content:flex-start}
  .route b{font-size:clamp(13px,3.5vw,20px)}.route small{font-size:11px}
  .route b .icon{display:none}
  .route small{display:grid;gap:2px;font-variant-numeric:tabular-nums}
  .route small span:last-child{font-weight:750}
  .planFoot{flex-direction:column;align-items:stretch}.equipment{justify-content:space-between;gap:5px}
  .equipment button{flex:auto;padding:6px;font-size:12px}
  .equipment .icon{display:none}
  .tabs{gap:0;justify-content:space-between}.tabs button{font-size:clamp(12px,3.18vw,18px)}
  .page{padding-block:max(15px,env(safe-area-inset-top)) max(20px,env(safe-area-inset-bottom))}
  .page .topbar{gap:10px}.page .topbar h2{font-size:24px}
  .tools [data-act=log] span{display:none}
  .chart .chartBar{font-size:11px;padding:10px 12px 24px}.chart .gatePicker{padding:22px 5px 4px;font-size:13px}
}
@media(max-height:550px) and (orientation:landscape) {
  .wardrobe{padding:10px max(3vw,var(--safe-x)) max(10px,var(--safe-b))}.wardrobe .topbar button{min-height:32px}
  .rack{gap:8px;padding-block:8px 0;width:min(43vw,335px)}.rack .selectList{gap:3px}
  .rack .choice{min-height:39px;padding:6px 12px;font-size:14px}
  .rack .choice i{width:1.4em;height:1.23em}.rack .primary{min-height:37px;font-size:15px}
  .kitName{right:3vw;bottom:4vh}.kitName span{font-size:12px}.kitName strong{font-size:25px}
  .title{padding-block:3.6vh max(3.6vh,var(--safe-b))}.start{gap:3.7vh}.start p{margin-top:.45em;font-size:14px}
  .start .primary{min-height:42px;min-width:181px}
  .start .links{font-size:14px}.titleFoot{font-size:11px}
  .page{padding:10px max(3vw,var(--safe-x)) max(10px,var(--safe-b))}.page .topbar button{min-height:32px}
  .tabs{margin:6px 0 10px}.tabs button{min-height:30px;font-size:13px;padding-bottom:5px}
  .planBody{min-height:202px;gap:2vw;grid-template-columns:32% 1fr;flex:1 0 auto}
  .planBody>.chart{contain:size;min-height:202px}
  .page .planFoot{flex:none}
  .routeList{gap:4px}.route{padding:6px 10px;gap:3px}.route b{font-size:15px}.route small{font-size:10px}
  .brief{margin:3px 0;font-size:11px}.brief strong{margin:0}
  .chart .gatePicker{font-size:12px;padding:24px 5px 0}.chart .chartBar{padding:7px 10px 30px;font-size:10px}
  .planFoot{margin-top:8px}.planFoot .primary{min-height:38px;font-size:15px;margin-left:auto;gap:1em}.equipment button{min-height:36px;padding:5px 7px}
}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`
