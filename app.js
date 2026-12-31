"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const BLUE="#0052FF";
const CHAINS=[
 {key:"polygon_pos",name:"Polygon",color:"#8247E5"},
 {key:"optimism",name:"Optimism",color:"#FF0420"},
 {key:"arbitrum",name:"Arbitrum",color:"#28A0F0"},
 {key:"ethereum",name:"Ethereum",color:"#627EEA"},
 {key:"base",name:"Base",color:"#0052FF"},
];
const METRIC_KEYS=["txcount","daa","tvl","stables_mcap","fees","txcosts","throughput","app_revenue"];
const DAILY_ONLY={tvl:1,stables_mcap:1,app_revenue:1};
const store={
 get(k){try{return localStorage.getItem(k)}catch(e){return null}},
 set(k,v){try{localStorage.setItem(k,v)}catch(e){}}
};
function pick(k,allowed,def){const v=store.get(k);return allowed.includes(v)?v:def}
const LANGS=["en","hi","bn","zh","ko","es","ja","ar","pt","fr"];
const LOCALE={en:"en-US",hi:"hi-IN-u-nu-latn",bn:"bn-BD-u-nu-latn",zh:"zh-CN",ko:"ko-KR",es:"es-ES",ja:"ja-JP",ar:"ar-EG-u-nu-latn",pt:"pt-BR",fr:"fr-FR"};
let lang=pick("bd-lang",LANGS,document.documentElement.lang||"en");
let theme=pick("bd-theme",["light","dark"],document.documentElement.dataset.theme||"light");
const state={
 series:{},hourly:{},feesApps:null,dex:null,errors:{},loaded:{},
 mainRange:pick("bd-main-range",["today","7d","30d","90d","180d","365d"],"30d"),
 compRange:pick("bd-comp-range",["today","7d","30d","90d","180d","365d"],"30d"),
 mainMode:pick("bd-main-mode",["2d","3d"],"2d"),
 compMode:pick("bd-comp-mode",["2d","3d"],"2d"),
 mapMode:pick("bd-map-mode",["2d","3d"],"2d"),
 mapPeriod:pick("bd-map-period",["1d","7d","15d","30d"],"1d"),
 listPeriod:pick("bd-list-period",["1d","7d","15d","30d"],"1d"),
 metric:pick("bd-metric",METRIC_KEYS,"txcount"),
 postStyle:pick("bd-post-style",["short","data","story"],"short"),
 posterBg:pick("bd-poster-bg",["white","black","blue"],"white"),
 posterSize:pick("bd-poster-size",["169","sq"],"169"),
 tab:pick("bd-tab",["dash","weekly"],"dash"),
 showAll:false,selectedApp:null,mapZoom:1,mapPan:{x:0,y:0},
 liveValue:null,liveDay:null,lastBlock:null,lastBlockTime:null,txPerBlock:120,polling:false,
 view3d:{main:{yaw:-.35,pitch:.55,zoom:1},comp:{yaw:-.35,pitch:.55,zoom:1},map:{yaw:0,pitch:.62}}
};

/* ---------- smooth motion (3D charts + orbit) ----------
   Drag/pinch/wheel only move a TARGET; a requestAnimationFrame loop eases
   the displayed view toward it (with release inertia), so movement is
   smooth on mouse and touch. 10s after release the view eases back to
   the default straight view; any new interaction cancels that timer. */
const AUTO_RESET_MS=10000;
const CHART_VIEW_DEFAULT={yaw:-.35,pitch:.55,zoom:1};
const MAP_VIEW_DEFAULT={yaw:0,pitch:.62,zoom:1,panX:0,panY:0};
const clampNum=(v,a,b)=>Math.max(a,Math.min(b,v));
const clampChartZoom=z=>clampNum(z,.6,2.2);
const clampOrbitZoom=z=>clampNum(z,.7,3);
const dampFactor=(dtMs,rate)=>1-Math.exp(-Math.max(0,dtMs)/1000*rate);
const autoResetDue=(releasedAt,now,delay)=>releasedAt!=null&&(now-releasedAt)>=(delay==null?AUTO_RESET_MS:delay);
const isBaseProtocol=name=>String(name==null?"":name).trim().toLowerCase()==="base";
/* Orbit centre logo placement. The rings are laid out around the panel
   centre and the plane transform is translate(pan) rotate/scale about
   transform-origin 50% 50%, so the rings' geometric centre on screen is
   exactly panel centre + pan, whatever the zoom, yaw or tilt. The logo
   overlay must sit there (not pinned to the panel centre, which left it
   stranded right-of-centre after a pan/wheel-zoom). Size follows the
   inner ring's on-screen radius so it stays noticeably smaller than the
   top app dots and clear of them at every zoom. */
const ORBIT_INNER_RADIUS_PCT=12.5;
const orbitCentreLogo=(W,H,panX,panY,innerRadiusPx,planeScale)=>{
 const inner=innerRadiusPx*planeScale;
 return{x:W/2+panX,y:H/2+panY,size:clampNum(inner*.44,20,62),innerRadius:inner};
};
if(typeof window!=="undefined")window.__bdMotion={AUTO_RESET_MS,clampChartZoom,clampOrbitZoom,dampFactor,autoResetDue,isBaseProtocol,orbitCentreLogo,ORBIT_INNER_RADIUS_PCT,CHART_VIEW_DEFAULT,MAP_VIEW_DEFAULT};
const chartPaint={};
const chartControllers=new Map();
function chartController(key,cv,view,redraw){
 let c=chartControllers.get(key);
 if(!c){c={key,cv,view,redraw,target:{...view},vel:{yaw:0,pitch:0,zoom:0},
  pointers:new Map(),last:null,pinchDist:0,raf:0,lastTs:0,timer:0,resetting:false,releasedAt:null};
  chartControllers.set(key,c)}
 c.cv=cv;c.redraw=redraw;
 if(c.view!==view){cancelChartMotion(key);c.view=view;c.target={...view};c.vel={yaw:0,pitch:0,zoom:0}}
 return c;
}
function cancelChartMotion(key){const c=chartControllers.get(key);if(!c)return;
 clearTimeout(c.timer);c.timer=0;c.releasedAt=null;c.resetting=false;
 if(c.raf)cancelAnimationFrame(c.raf);c.raf=0;c.lastTs=0;c.pointers.clear();c.pinchDist=0}
function scheduleChartAutoReset(c){
 clearTimeout(c.timer);c.releasedAt=Date.now();
 c.timer=setTimeout(()=>{c.timer=0;
  if(c.pointers.size===0&&autoResetDue(c.releasedAt,Date.now())){
   c.resetting=true;c.target={...CHART_VIEW_DEFAULT};c.vel={yaw:0,pitch:0,zoom:0};startChartLoop(c)}},AUTO_RESET_MS);
}
function startChartLoop(c){if(c.raf)return;c.lastTs=0;c.raf=requestAnimationFrame(ts=>chartTick(c,ts))}
function chartTick(c,ts){
 c.raf=0;const dt=c.lastTs?Math.min(50,ts-c.lastTs):16;c.lastTs=ts;
 if(c.pointers.size===0&&!c.resetting){
  const decay=Math.exp(-dt/1000*3.4);
  c.target.yaw=clampNum(c.target.yaw+c.vel.yaw*dt/1000,-1.1,1.1);
  c.target.pitch=clampNum(c.target.pitch+c.vel.pitch*dt/1000,.15,1.25);
  c.vel.yaw*=decay;c.vel.pitch*=decay;
  if(Math.abs(c.vel.yaw)<.01)c.vel.yaw=0;if(Math.abs(c.vel.pitch)<.01)c.vel.pitch=0;
 }
 const f=dampFactor(dt,c.resetting?5.2:18),v=c.view,t=c.target;
 v.yaw+=(t.yaw-v.yaw)*f;v.pitch+=(t.pitch-v.pitch)*f;
 v.zoom=Math.exp(Math.log(v.zoom)+(Math.log(t.zoom)-Math.log(v.zoom))*f);
 const diff=Math.max(Math.abs(t.yaw-v.yaw),Math.abs(t.pitch-v.pitch),Math.abs(Math.log(t.zoom/v.zoom)));
 if(diff<.0006&&!c.vel.yaw&&!c.vel.pitch){v.yaw=t.yaw;v.pitch=t.pitch;v.zoom=t.zoom;c.resetting=false;c.redraw();return}
 c.redraw();c.raf=requestAnimationFrame(nts=>chartTick(c,nts));
}
function resetChartView(key){
 const c=chartControllers.get(key);
 if(!c){state.view3d[key]={...CHART_VIEW_DEFAULT};return}
 clearTimeout(c.timer);c.timer=0;c.releasedAt=null;c.resetting=true;
 c.target={...CHART_VIEW_DEFAULT};c.vel={yaw:0,pitch:0,zoom:0};startChartLoop(c);
}
function paintChart(which){
 const c=chartPaint[which];if(!c)return;
 const cv=$(which==="main"?"#mainCanvas":"#compCanvas"),tip=$(which==="main"?"#mainTip":"#compTip");
 const mode=which==="main"?state.mainMode:state.compMode;
 if(mode==="3d"){draw3D(cv,tip,c.list,c.fmt,state.view3d[which]);
  attach3DControls(cv,state.view3d[which],()=>paintChart(which),which)}
 else{cancelChartMotion(which);draw2D(cv,tip,c.list,c.fmt,c.zeroBase)}
}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function safeUrl(u){try{const x=new URL(u);return x.protocol==="https:"||x.protocol==="http:"?x.href:""}catch(e){return""}}
function fmtInt(v){return v==null||!isFinite(v)?"—":Math.round(v).toLocaleString("en-US")}
function fmtUSD(v){if(v==null||!isFinite(v))return"—";const sign=v<0?"-":"",a=Math.abs(v);
 if(a>=1e9)return sign+"$"+(a/1e9).toFixed(2)+"B";if(a>=1e6)return sign+"$"+(a/1e6).toFixed(2)+"M";
 if(a>=1e3)return sign+"$"+(a/1e3).toFixed(1)+"K";return sign+"$"+a.toFixed(2)}
function fmtCost(v){if(v==null||!isFinite(v))return"—";const a=Math.abs(v);
 const d=a>=1?2:a>=0.01?4:a>=0.0001?6:8;return(v<0?"-$":"$")+a.toFixed(d)}
function fmtDate(ts){if(!ts)return"—";try{return new Date(ts).toLocaleDateString(LOCALE[lang]||"en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"})}catch(e){return new Date(ts).toISOString().slice(0,10)}}
function fmtTimeUTC(ts){try{return new Date(ts).toLocaleTimeString(LOCALE[lang]||"en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"UTC",hour12:false})+" UTC"}catch(e){return""}}
function pct(cur,prev){if(cur==null||prev==null||prev===0||!isFinite(cur)||!isFinite(prev))return null;return(cur-prev)/Math.abs(prev)*100}
function T(k){return (EXTRA[lang]&&EXTRA[lang][k])||EXTRA.en[k]||(I18N[lang]&&I18N[lang][k])||I18N.en[k]||k}
function deltaHTML(p,suffix){if(p==null||!isFinite(p))return"";const up=p>=0;
 return `<span class="${up?"up":"down"}">${up?"▲":"▼"} ${Math.abs(p).toFixed(1)}%</span> ${esc(suffix==null?T("vsPrevDay"):suffix)}`}
function metricFmt(m,v){if(m==="txcosts")return fmtCost(v);if(m==="throughput")return v==null||!isFinite(v)?"—":Number(v).toFixed(2);
 if(["tvl","stables_mcap","fees","app_revenue"].includes(m))return fmtUSD(v);return fmtInt(v)}
function metricLabel(m){return T("m_"+m)}
const EXTRA={
en:{dark:"Dark",light:"Light",today:"Today",resetView:"Reset view",hideAll:"Hide all apps",searchApps:"Search apps",short:"Short",dataHeavy:"Data-heavy",story:"Story",white:"White",black:"Black",blue:"Blue",square:"Square",downloadPoster:"Download poster",downloaded:"Poster downloaded.",downloadFail:"Download did not work here. Long-press the preview to save it.",copied:"Copied.",copyFail:"Copy did not work here. The text is selected, long-press or press Ctrl+C.",noDataCopy:"Data is still loading, so there is nothing to copy yet.",loading:"Loading live data…",loaded:"Live data loaded",partial:"Some data could not load. Sections that loaded are shown. Tap Refresh to retry.",failed:"Data could not be loaded. Check your connection and tap Refresh.",sectionError:"This section could not load. Tap Refresh to retry.",appsLoading:"App fees loading…",appsError:"App fees could not load. Tap Refresh to retry.",noApps:"No app matches your search.",final:"final",vsPrevDay:"vs prev day",vsPrevPeriod:"vs previous period",last24h:"last 24 hours",m_txcount:"Transactions",m_daa:"Active addresses",m_tvl:"TVL / Total value secured",m_stables_mcap:"Stablecoins",m_fees:"Chain fees",m_txcosts:"Median tx cost",m_throughput:"Gas per second (Mgas/s)",m_app_revenue:"App fees",dailyTx:"Daily transactions",dexVol:"DEX volume",todayNote:"Today is the UTC calendar day so far, hourly. Data as of",dailyOnlyNote:"updates daily only, so Today shows the latest final day, not invented hourly data.",lastDays:"final days, latest",axisFrom:"y-axis starts at",dragHint:"Drag to rotate · pinch or scroll to zoom",noRangeData:"No data for this range yet.",appsCount:"apps with fees",periodExplain:"Count changes by period because more apps earn fees over longer windows.",circleNote:"Every app with fees circles Base. Circle size = fees for the selected period. Tap an app for details.",top10:"Top 10 apps",share:"share",feesWord:"fees",noChange:"no percent change from source for this period",mileText:"total transactions",mileWay:"of the way from",mileTo:"to",mileGo:"to go",mileBasis:"Sum of daily data in the source series to",live:"Live",block:"Block",gas:"Gas",liveUnavailable:"Live block unavailable right now (Base RPC). Daily data below still works.",asOf:"as of",utcDay:"UTC day",weeklyTitle:"Base weekly recap",txWord:"Transactions",daaAvg:"Active addresses (daily avg)",vsPrev7:"vs previous 7 days",metricWord:"Metric",rangeWord:"Range",zoomWord:"Zoom",languageWord:"Language",posterPreview:"Poster preview",viewsWord:"Views",mapPeriodWord:"Map period",listPeriodWord:"List period",postStyleWord:"Post style",posterBgWord:"Poster background",posterSizeWord:"Poster size",modeWord:"2D or 3D",searchNoResults:"No apps match",posterTitle:"Base in numbers",finalDay:"final day"},
bn:{dark:"ডার্ক",light:"লাইট",today:"আজ",resetView:"View reset",hideAll:"Apps লুকাও",searchApps:"Apps খোঁজো",short:"Short",dataHeavy:"Data-heavy",story:"Story",white:"সাদা",black:"কালো",blue:"নীল",square:"Square",downloadPoster:"Poster download",downloaded:"Poster download হয়েছে।",downloadFail:"Download হয়নি। Preview long-press করে save করো।",copied:"Copy হয়েছে।",copyFail:"Copy হয়নি। Text select করা আছে, long-press বা Ctrl+C করো।",noDataCopy:"Data এখনো আসছে, copy করার কিছু নেই।",loading:"Live data আসছে…",loaded:"Live data এসেছে",partial:"কিছু data আসেনি। যেগুলো এসেছে সেগুলো দেখাচ্ছে। Refresh চাপো।",failed:"Data আসেনি। Connection দেখে Refresh চাপো।",sectionError:"এই section আসেনি। Refresh চাপো।",appsLoading:"App fees আসছে…",appsError:"App fees আসেনি। Refresh চাপো।",noApps:"কোনো app মিলল না।",final:"final",vsPrevDay:"আগের দিনের তুলনায়",vsPrevPeriod:"আগের period-এর তুলনায়",last24h:"শেষ 24 ঘণ্টা",m_txcount:"Transactions",m_daa:"Active addresses",m_tvl:"TVL / Total value secured",m_stables_mcap:"Stablecoins",m_fees:"Chain fees",m_txcosts:"Median tx cost",m_throughput:"Gas per second (Mgas/s)",m_app_revenue:"App fees",dailyTx:"Daily transactions",dexVol:"DEX volume",todayNote:"আজ মানে UTC calendar day এখন পর্যন্ত, hourly। Data as of",dailyOnlyNote:"daily update হয়, তাই Today-তে সর্বশেষ final দিন দেখাচ্ছে, বানানো hourly data না।",lastDays:"final দিন, সর্বশেষ",axisFrom:"y-axis শুরু",dragHint:"Drag করে ঘোরাও · pinch বা scroll করে zoom",noRangeData:"এই range-এর data এখনো নেই।",appsCount:"apps-এর fees আছে",periodExplain:"Period বদলালে count বদলায়, কারণ লম্বা সময়ে বেশি app fees পায়।",circleNote:"Fees পাওয়া সব app Base-কে ঘিরে আছে। Circle size = বেছে নেওয়া period-এর fees। App-এ tap করো।",top10:"Top 10 apps",share:"share",feesWord:"fees",noChange:"এই period-এর percent change source দেয় না",mileText:"মোট transactions",mileWay:"পথের",mileTo:"থেকে",mileGo:"বাকি",mileBasis:"Source series-এর daily data-র যোগফল, পর্যন্ত",live:"Live",block:"Block",gas:"Gas",liveUnavailable:"Live block এখন পাওয়া যাচ্ছে না (Base RPC)। নিচের daily data ঠিক আছে।",asOf:"as of",utcDay:"UTC দিন",weeklyTitle:"Base সাপ্তাহিক recap",txWord:"Transactions",daaAvg:"Active addresses (daily avg)",vsPrev7:"আগের 7 দিনের তুলনায়",metricWord:"Metric",rangeWord:"Range",zoomWord:"Zoom",languageWord:"ভাষা",posterPreview:"Poster preview",viewsWord:"View",mapPeriodWord:"Map period",listPeriodWord:"List period",postStyleWord:"Post style",posterBgWord:"Poster background",posterSizeWord:"Poster size",modeWord:"2D বা 3D",searchNoResults:"কোনো app মিলল না",posterTitle:"সংখ্যায় Base",finalDay:"final দিন"},
hi:{dark:"डार्क",light:"लाइट",today:"आज",resetView:"View reset",hideAll:"Apps छिपाएं",searchApps:"Apps खोजें",short:"Short",dataHeavy:"Data-heavy",story:"Story",white:"सफेद",black:"काला",blue:"नीला",square:"Square",downloadPoster:"Poster download",downloaded:"Poster download हो गया।",downloadFail:"Download नहीं हुआ। Preview long-press करके save करें।",copied:"Copy हो गया।",copyFail:"Copy नहीं हुआ। Text select है, long-press या Ctrl+C करें।",noDataCopy:"Data अभी आ रहा है, copy करने को कुछ नहीं।",loading:"Live data आ रहा है…",loaded:"Live data आ गया",partial:"कुछ data नहीं आया। जो आया वह दिख रहा है। Refresh दबाएं।",failed:"Data नहीं आया। Connection देखकर Refresh दबाएं।",sectionError:"यह section नहीं आया। Refresh दबाएं।",appsLoading:"App fees आ रही है…",appsError:"App fees नहीं आई। Refresh दबाएं।",noApps:"कोई app नहीं मिला।",final:"final",vsPrevDay:"पिछले दिन से",vsPrevPeriod:"पिछले period से",last24h:"पिछले 24 घंटे",m_txcount:"Transactions",m_daa:"Active addresses",m_tvl:"TVL / Total value secured",m_stables_mcap:"Stablecoins",m_fees:"Chain fees",m_txcosts:"Median tx cost",m_throughput:"Gas per second (Mgas/s)",m_app_revenue:"App fees",dailyTx:"Daily transactions",dexVol:"DEX volume",todayNote:"आज यानी UTC calendar day अब तक, hourly। Data as of",dailyOnlyNote:"daily update होता है, इसलिए Today में आखिरी final दिन दिख रहा है।",lastDays:"final दिन, आखिरी",axisFrom:"y-axis शुरू",dragHint:"Drag करके घुमाएं · pinch या scroll से zoom",noRangeData:"इस range का data अभी नहीं है।",appsCount:"apps की fees है",periodExplain:"Period बदलने पर count बदलता है, लंबे समय में ज्यादा apps fees पाते हैं।",circleNote:"Fees वाले सभी apps Base के चारों ओर हैं। Circle size = चुने period की fees। App tap करें।",top10:"Top 10 apps",share:"share",feesWord:"fees",noChange:"इस period का percent change source नहीं देता",mileText:"कुल transactions",mileWay:"रास्ते का",mileTo:"से",mileGo:"बाकी",mileBasis:"Source series के daily data का योग, तक",live:"Live",block:"Block",gas:"Gas",liveUnavailable:"Live block अभी नहीं मिल रहा (Base RPC)। नीचे का daily data ठीक है।",asOf:"as of",utcDay:"UTC दिन",weeklyTitle:"Base साप्ताहिक recap",txWord:"Transactions",daaAvg:"Active addresses (daily avg)",vsPrev7:"पिछले 7 दिनों से",metricWord:"Metric",rangeWord:"Range",zoomWord:"Zoom",languageWord:"भाषा",posterPreview:"Poster preview",viewsWord:"View",mapPeriodWord:"Map period",listPeriodWord:"List period",postStyleWord:"Post style",posterBgWord:"Poster background",posterSizeWord:"Poster size",modeWord:"2D या 3D",searchNoResults:"कोई app नहीं मिला",posterTitle:"आंकड़ों में Base",finalDay:"final दिन"},
zh:{dark:"深色",light:"浅色",today:"今天",resetView:"重置视图",hideAll:"隐藏全部应用",searchApps:"搜索应用",short:"简短",dataHeavy:"数据版",story:"故事版",white:"白色",black:"黑色",blue:"蓝色",square:"方形",downloadPoster:"下载海报",downloaded:"海报已下载。",downloadFail:"下载失败。长按预览保存。",copied:"已复制。",copyFail:"复制失败。文本已选中，请长按或按 Ctrl+C。",noDataCopy:"数据仍在加载，暂无可复制内容。",loading:"正在加载实时数据…",loaded:"实时数据已加载",partial:"部分数据未能加载，已显示加载成功的部分。点刷新重试。",failed:"数据未能加载。检查连接后点刷新。",sectionError:"此部分未能加载。点刷新重试。",appsLoading:"应用费用加载中…",appsError:"应用费用未能加载。点刷新重试。",noApps:"没有匹配的应用。",final:"完整日",vsPrevDay:"较前一天",vsPrevPeriod:"较上一周期",last24h:"过去 24 小时",m_txcount:"交易量",m_daa:"活跃地址",m_tvl:"TVL / 总锁定价值",m_stables_mcap:"稳定币",m_fees:"链费用",m_txcosts:"交易成本中位数",m_throughput:"每秒 gas (Mgas/s)",m_app_revenue:"应用费用",dailyTx:"每日交易量",dexVol:"DEX 交易量",todayNote:"今天指 UTC 日历日至今（每小时）。数据截至",dailyOnlyNote:"仅每日更新，所以今天显示最新完整日，不编造每小时数据。",lastDays:"个完整日，最新",axisFrom:"y 轴起始于",dragHint:"拖动旋转 · 双指或滚动缩放",noRangeData:"此范围暂无数据。",appsCount:"个应用有费用",periodExplain:"周期越长，有费用的应用越多，所以数量会变化。",circleNote:"所有有费用的应用环绕 Base。圆圈大小 = 所选周期费用。点应用看详情。",top10:"前 10 应用",share:"占比",feesWord:"费用",noChange:"此周期来源不提供百分比变化",mileText:"总交易量",mileWay:"进度",mileTo:"到",mileGo:"还差",mileBasis:"来源序列每日数据之和，截至",live:"实时",block:"区块",gas:"Gas",liveUnavailable:"实时区块暂时不可用 (Base RPC)。下方每日数据仍可用。",asOf:"截至",utcDay:"UTC 日",weeklyTitle:"Base 每周回顾",txWord:"交易量",daaAvg:"活跃地址（日均）",vsPrev7:"较之前 7 天",metricWord:"指标",rangeWord:"范围",zoomWord:"缩放",languageWord:"语言",posterPreview:"海报预览",viewsWord:"视图",mapPeriodWord:"地图周期",listPeriodWord:"列表周期",postStyleWord:"帖子风格",posterBgWord:"海报背景",posterSizeWord:"海报尺寸",modeWord:"2D 或 3D",searchNoResults:"没有匹配的应用",posterTitle:"数字看 Base",finalDay:"完整日"},
ko:{dark:"다크",light:"라이트",today:"오늘",resetView:"보기 초기화",hideAll:"앱 숨기기",searchApps:"앱 검색",short:"짧게",dataHeavy:"데이터 중심",story:"스토리",white:"흰색",black:"검정",blue:"파란색",square:"정사각형",downloadPoster:"포스터 다운로드",downloaded:"포스터가 다운로드됐습니다.",downloadFail:"다운로드 실패. 미리보기를 길게 눌러 저장하세요.",copied:"복사됐습니다.",copyFail:"복사 실패. 텍스트가 선택됐으니 길게 누르거나 Ctrl+C 하세요.",noDataCopy:"데이터 로딩 중이라 복사할 내용이 없습니다.",loading:"실시간 데이터 로딩 중…",loaded:"실시간 데이터 로드됨",partial:"일부 데이터를 불러오지 못했습니다. 불러온 부분만 표시합니다. 새로고침하세요.",failed:"데이터를 불러오지 못했습니다. 연결 확인 후 새로고침하세요.",sectionError:"이 섹션을 불러오지 못했습니다. 새로고침하세요.",appsLoading:"앱 수수료 로딩 중…",appsError:"앱 수수료를 불러오지 못했습니다. 새로고침하세요.",noApps:"일치하는 앱이 없습니다.",final:"확정",vsPrevDay:"전일 대비",vsPrevPeriod:"이전 기간 대비",last24h:"지난 24시간",m_txcount:"거래량",m_daa:"활성 주소",m_tvl:"TVL / 총 예치 가치",m_stables_mcap:"스테이블코인",m_fees:"체인 수수료",m_txcosts:"중간 거래 비용",m_throughput:"초당 가스 (Mgas/s)",m_app_revenue:"앱 수수료",dailyTx:"일일 거래량",dexVol:"DEX 거래량",todayNote:"오늘은 UTC 달력일 지금까지, 시간별입니다. 데이터 기준",dailyOnlyNote:"매일만 업데이트되어 오늘은 최근 확정일을 표시합니다.",lastDays:"확정일, 최근",axisFrom:"y축 시작",dragHint:"드래그 회전 · 핀치/스크롤 줌",noRangeData:"이 범위의 데이터가 없습니다.",appsCount:"개 앱 수수료 있음",periodExplain:"기간이 길수록 수수료 있는 앱이 많아 개수가 바뀝니다.",circleNote:"수수료 있는 모든 앱이 Base를 둘러쌉니다. 원 크기 = 선택 기간 수수료. 앱을 눌러보세요.",top10:"상위 10개 앱",share:"비중",feesWord:"수수료",noChange:"이 기간은 출처에서 변화율을 주지 않습니다",mileText:"총 거래량",mileWay:"진행",mileTo:"에서",mileGo:"남음",mileBasis:"출처 일별 데이터 합계, 기준",live:"실시간",block:"블록",gas:"가스",liveUnavailable:"실시간 블록을 가져올 수 없습니다 (Base RPC). 아래 일별 데이터는 정상입니다.",asOf:"기준",utcDay:"UTC 일",weeklyTitle:"Base 주간 요약",txWord:"거래량",daaAvg:"활성 주소 (일평균)",vsPrev7:"이전 7일 대비",metricWord:"지표",rangeWord:"범위",zoomWord:"줌",languageWord:"언어",posterPreview:"포스터 미리보기",viewsWord:"보기",mapPeriodWord:"지도 기간",listPeriodWord:"목록 기간",postStyleWord:"포스트 스타일",posterBgWord:"포스터 배경",posterSizeWord:"포스터 크기",modeWord:"2D 또는 3D",searchNoResults:"일치하는 앱 없음",posterTitle:"숫자로 보는 Base",finalDay:"확정일"},
es:{dark:"Oscuro",light:"Claro",today:"Hoy",resetView:"Restablecer vista",hideAll:"Ocultar apps",searchApps:"Buscar apps",short:"Corto",dataHeavy:"Con datos",story:"Historia",white:"Blanco",black:"Negro",blue:"Azul",square:"Cuadrado",downloadPoster:"Descargar póster",downloaded:"Póster descargado.",downloadFail:"La descarga falló. Mantén pulsada la vista previa para guardarla.",copied:"Copiado.",copyFail:"No se pudo copiar. El texto está seleccionado, mantén pulsado o Ctrl+C.",noDataCopy:"Los datos aún cargan, nada que copiar todavía.",loading:"Cargando datos en vivo…",loaded:"Datos en vivo cargados",partial:"Algunos datos no cargaron. Se muestra lo que sí cargó. Toca Actualizar.",failed:"No se pudieron cargar los datos. Revisa tu conexión y toca Actualizar.",sectionError:"Esta sección no cargó. Toca Actualizar.",appsLoading:"Cargando comisiones de apps…",appsError:"No cargaron las comisiones. Toca Actualizar.",noApps:"Ninguna app coincide.",final:"final",vsPrevDay:"vs día anterior",vsPrevPeriod:"vs periodo anterior",last24h:"últimas 24 horas",m_txcount:"Transacciones",m_daa:"Direcciones activas",m_tvl:"TVL / Valor total asegurado",m_stables_mcap:"Stablecoins",m_fees:"Comisiones de la cadena",m_txcosts:"Coste medio por tx",m_throughput:"Gas por segundo (Mgas/s)",m_app_revenue:"Comisiones de apps",dailyTx:"Transacciones diarias",dexVol:"Volumen DEX",todayNote:"Hoy es el día UTC hasta ahora, por horas. Datos al",dailyOnlyNote:"se actualiza a diario, Hoy muestra el último día final.",lastDays:"días finales, último",axisFrom:"el eje y empieza en",dragHint:"Arrastra para girar · pellizca o desplaza para zoom",noRangeData:"Sin datos para este rango.",appsCount:"apps con comisiones",periodExplain:"El conteo cambia por periodo porque más apps ganan comisiones en ventanas largas.",circleNote:"Todas las apps con comisiones rodean Base. Tamaño = comisiones del periodo. Toca una app.",top10:"Top 10 apps",share:"cuota",feesWord:"comisiones",noChange:"la fuente no da cambio porcentual en este periodo",mileText:"transacciones totales",mileWay:"del camino de",mileTo:"a",mileGo:"restantes",mileBasis:"Suma de datos diarios de la serie hasta",live:"En vivo",block:"Bloque",gas:"Gas",liveUnavailable:"Bloque en vivo no disponible (Base RPC). Los datos diarios siguen bien.",asOf:"al",utcDay:"día UTC",weeklyTitle:"Resumen semanal Base",txWord:"Transacciones",daaAvg:"Direcciones activas (media diaria)",vsPrev7:"vs 7 días anteriores",metricWord:"Métrica",rangeWord:"Rango",zoomWord:"Zoom",languageWord:"Idioma",posterPreview:"Vista previa del póster",viewsWord:"Vistas",mapPeriodWord:"Periodo del mapa",listPeriodWord:"Periodo de la lista",postStyleWord:"Estilo de publicación",posterBgWord:"Fondo del póster",posterSizeWord:"Tamaño del póster",modeWord:"2D o 3D",searchNoResults:"Ninguna app coincide",posterTitle:"Base en números",finalDay:"día final"},
ja:{dark:"ダーク",light:"ライト",today:"今日",resetView:"表示をリセット",hideAll:"アプリを隠す",searchApps:"アプリ検索",short:"短め",dataHeavy:"データ多め",story:"ストーリー",white:"白",black:"黒",blue:"青",square:"正方形",downloadPoster:"ポスターをダウンロード",downloaded:"ポスターをダウンロードしました。",downloadFail:"ダウンロード失敗。プレビューを長押しして保存してください。",copied:"コピーしました。",copyFail:"コピー失敗。テキスト選択中です。長押しまたは Ctrl+C。",noDataCopy:"データ読み込み中で、まだコピーできません。",loading:"ライブデータ読み込み中…",loaded:"ライブデータ読み込み完了",partial:"一部のデータが読み込めませんでした。読み込めた分を表示します。更新してください。",failed:"データを読み込めませんでした。接続を確認して更新してください。",sectionError:"このセクションを読み込めませんでした。更新してください。",appsLoading:"アプリ手数料読み込み中…",appsError:"アプリ手数料を読み込めませんでした。更新してください。",noApps:"一致するアプリがありません。",final:"確定",vsPrevDay:"前日比",vsPrevPeriod:"前期間比",last24h:"過去24時間",m_txcount:"取引数",m_daa:"アクティブアドレス",m_tvl:"TVL / 総預かり価値",m_stables_mcap:"ステーブルコイン",m_fees:"チェーン手数料",m_txcosts:"取引コスト中央値",m_throughput:"毎秒ガス (Mgas/s)",m_app_revenue:"アプリ手数料",dailyTx:"1日の取引数",dexVol:"DEX 出来高",todayNote:"今日は UTC の暦日ここまで、時間別。データ時点",dailyOnlyNote:"毎日更新のため、今日は最新の確定日を表示します。",lastDays:"確定日、最新",axisFrom:"y軸の開始",dragHint:"ドラッグで回転 · ピンチ/スクロールでズーム",noRangeData:"この期間のデータがありません。",appsCount:"アプリに手数料あり",periodExplain:"期間が長いほど手数料のあるアプリが増えるため数が変わります。",circleNote:"手数料のある全アプリが Base を囲みます。円の大きさ = 選択期間の手数料。アプリをタップ。",top10:"上位10アプリ",share:"シェア",feesWord:"手数料",noChange:"この期間は出典が変化率を出しません",mileText:"総取引数",mileWay:"の進み具合",mileTo:"から",mileGo:"残り",mileBasis:"出典シリーズの日次データ合計、時点",live:"ライブ",block:"ブロック",gas:"ガス",liveUnavailable:"ライブブロック取得不可 (Base RPC)。下の日次データは正常です。",asOf:"時点",utcDay:"UTC 日",weeklyTitle:"Base 週間まとめ",txWord:"取引数",daaAvg:"アクティブアドレス（日平均）",vsPrev7:"前7日比",metricWord:"指標",rangeWord:"期間",zoomWord:"ズーム",languageWord:"言語",posterPreview:"ポスタープレビュー",viewsWord:"表示",mapPeriodWord:"マップ期間",listPeriodWord:"リスト期間",postStyleWord:"投稿スタイル",posterBgWord:"ポスター背景",posterSizeWord:"ポスターサイズ",modeWord:"2D または 3D",searchNoResults:"一致するアプリなし",posterTitle:"数字で見る Base",finalDay:"確定日"},
ar:{dark:"داكن",light:"فاتح",today:"اليوم",resetView:"إعادة العرض",hideAll:"إخفاء التطبيقات",searchApps:"بحث التطبيقات",short:"قصير",dataHeavy:"بيانات",story:"قصة",white:"أبيض",black:"أسود",blue:"أزرق",square:"مربع",downloadPoster:"تنزيل الملصق",downloaded:"تم تنزيل الملصق.",downloadFail:"فشل التنزيل. اضغط مطولا على المعاينة للحفظ.",copied:"تم النسخ.",copyFail:"فشل النسخ. النص محدد، اضغط مطولا أو Ctrl+C.",noDataCopy:"البيانات ما زالت تحمل، لا شيء للنسخ بعد.",loading:"جار تحميل البيانات المباشرة…",loaded:"تم تحميل البيانات المباشرة",partial:"بعض البيانات لم تحمل. المعروض ما حمل. اضغط تحديث.",failed:"تعذر تحميل البيانات. تحقق من الاتصال واضغط تحديث.",sectionError:"تعذر تحميل هذا القسم. اضغط تحديث.",appsLoading:"جار تحميل رسوم التطبيقات…",appsError:"تعذر تحميل رسوم التطبيقات. اضغط تحديث.",noApps:"لا تطبيق يطابق البحث.",final:"نهائي",vsPrevDay:"مقارنة باليوم السابق",vsPrevPeriod:"مقارنة بالفترة السابقة",last24h:"آخر 24 ساعة",m_txcount:"المعاملات",m_daa:"العناوين النشطة",m_tvl:"TVL / القيمة الإجمالية",m_stables_mcap:"العملات المستقرة",m_fees:"رسوم السلسلة",m_txcosts:"وسيط تكلفة المعاملة",m_throughput:"الغاز بالثانية (Mgas/s)",m_app_revenue:"رسوم التطبيقات",dailyTx:"المعاملات اليومية",dexVol:"حجم DEX",todayNote:"اليوم هو يوم UTC حتى الآن بالساعة. البيانات حتى",dailyOnlyNote:"يحدث يوميا، لذا اليوم يعرض آخر يوم نهائي.",lastDays:"أيام نهائية، الأحدث",axisFrom:"محور y يبدأ من",dragHint:"اسحب للتدوير · قرص أو مرر للتقريب",noRangeData:"لا بيانات لهذه الفترة.",appsCount:"تطبيق برسوم",periodExplain:"يتغير العدد حسب الفترة لأن تطبيقات أكثر تكسب رسوما في النوافذ الأطول.",circleNote:"كل التطبيقات برسوم حول Base. حجم الدائرة = رسوم الفترة. اضغط تطبيقا.",top10:"أفضل 10 تطبيقات",share:"حصة",feesWord:"رسوم",noChange:"المصدر لا يعطي نسبة تغير لهذه الفترة",mileText:"إجمالي المعاملات",mileWay:"من الطريق من",mileTo:"إلى",mileGo:"متبقي",mileBasis:"مجموع البيانات اليومية في السلسلة حتى",live:"مباشر",block:"الكتلة",gas:"الغاز",liveUnavailable:"الكتلة المباشرة غير متاحة (Base RPC). البيانات اليومية تعمل.",asOf:"حتى",utcDay:"يوم UTC",weeklyTitle:"ملخص Base الأسبوعي",txWord:"المعاملات",daaAvg:"العناوين النشطة (متوسط يومي)",vsPrev7:"مقارنة بآخر 7 أيام",metricWord:"المؤشر",rangeWord:"الفترة",zoomWord:"التقريب",languageWord:"اللغة",posterPreview:"معاينة الملصق",viewsWord:"العروض",mapPeriodWord:"فترة الخريطة",listPeriodWord:"فترة القائمة",postStyleWord:"أسلوب المنشور",posterBgWord:"خلفية الملصق",posterSizeWord:"حجم الملصق",modeWord:"2D أو 3D",searchNoResults:"لا تطبيق يطابق",posterTitle:"Base بالأرقام",finalDay:"يوم نهائي"},
pt:{dark:"Escuro",light:"Claro",today:"Hoje",resetView:"Redefinir vista",hideAll:"Ocultar apps",searchApps:"Buscar apps",short:"Curto",dataHeavy:"Com dados",story:"História",white:"Branco",black:"Preto",blue:"Azul",square:"Quadrado",downloadPoster:"Baixar pôster",downloaded:"Pôster baixado.",downloadFail:"Download falhou. Pressione a prévia para salvar.",copied:"Copiado.",copyFail:"Não copiou. Texto selecionado, pressione ou Ctrl+C.",noDataCopy:"Dados ainda carregando, nada para copiar.",loading:"Carregando dados ao vivo…",loaded:"Dados ao vivo carregados",partial:"Alguns dados não carregaram. Mostrando o que carregou. Toque Atualizar.",failed:"Não foi possível carregar. Verifique a conexão e toque Atualizar.",sectionError:"Esta seção não carregou. Toque Atualizar.",appsLoading:"Carregando taxas de apps…",appsError:"Taxas de apps não carregaram. Toque Atualizar.",noApps:"Nenhum app corresponde.",final:"final",vsPrevDay:"vs dia anterior",vsPrevPeriod:"vs período anterior",last24h:"últimas 24 horas",m_txcount:"Transações",m_daa:"Endereços ativos",m_tvl:"TVL / Valor total assegurado",m_stables_mcap:"Stablecoins",m_fees:"Taxas da rede",m_txcosts:"Custo mediano por tx",m_throughput:"Gas por segundo (Mgas/s)",m_app_revenue:"Taxas de apps",dailyTx:"Transações diárias",dexVol:"Volume DEX",todayNote:"Hoje é o dia UTC até agora, por hora. Dados até",dailyOnlyNote:"atualiza diariamente, Hoje mostra o último dia final.",lastDays:"dias finais, último",axisFrom:"eixo y começa em",dragHint:"Arraste para girar · pinça ou role para zoom",noRangeData:"Sem dados neste período.",appsCount:"apps com taxas",periodExplain:"A contagem muda por período porque mais apps ganham taxas em janelas longas.",circleNote:"Todos os apps com taxas cercam a Base. Tamanho = taxas do período. Toque num app.",top10:"Top 10 apps",share:"fatia",feesWord:"taxas",noChange:"a fonte não dá variação percentual neste período",mileText:"transações totais",mileWay:"do caminho de",mileTo:"a",mileGo:"restantes",mileBasis:"Soma dos dados diários da série até",live:"Ao vivo",block:"Bloco",gas:"Gas",liveUnavailable:"Bloco ao vivo indisponível (Base RPC). Dados diários seguem ok.",asOf:"até",utcDay:"dia UTC",weeklyTitle:"Resumo semanal Base",txWord:"Transações",daaAvg:"Endereços ativos (média diária)",vsPrev7:"vs 7 dias anteriores",metricWord:"Métrica",rangeWord:"Período",zoomWord:"Zoom",languageWord:"Idioma",posterPreview:"Prévia do pôster",viewsWord:"Vistas",mapPeriodWord:"Período do mapa",listPeriodWord:"Período da lista",postStyleWord:"Estilo do post",posterBgWord:"Fundo do pôster",posterSizeWord:"Tamanho do pôster",modeWord:"2D ou 3D",searchNoResults:"Nenhum app corresponde",posterTitle:"Base em números",finalDay:"dia final"},
fr:{dark:"Sombre",light:"Clair",today:"Aujourd'hui",resetView:"Réinitialiser la vue",hideAll:"Masquer les apps",searchApps:"Chercher des apps",short:"Court",dataHeavy:"Données",story:"Histoire",white:"Blanc",black:"Noir",blue:"Bleu",square:"Carré",downloadPoster:"Télécharger l'affiche",downloaded:"Affiche téléchargée.",downloadFail:"Téléchargement échoué. Appui long sur l'aperçu pour enregistrer.",copied:"Copié.",copyFail:"Copie échouée. Texte sélectionné, appui long ou Ctrl+C.",noDataCopy:"Données en cours de chargement, rien à copier.",loading:"Chargement des données en direct…",loaded:"Données en direct chargées",partial:"Certaines données n'ont pas chargé. Affichage de ce qui a chargé. Touchez Actualiser.",failed:"Données non chargées. Vérifiez la connexion et touchez Actualiser.",sectionError:"Cette section n'a pas chargé. Touchez Actualiser.",appsLoading:"Chargement des frais d'apps…",appsError:"Frais d'apps non chargés. Touchez Actualiser.",noApps:"Aucune app ne correspond.",final:"final",vsPrevDay:"vs jour précédent",vsPrevPeriod:"vs période précédente",last24h:"dernières 24 heures",m_txcount:"Transactions",m_daa:"Adresses actives",m_tvl:"TVL / Valeur totale sécurisée",m_stables_mcap:"Stablecoins",m_fees:"Frais de chaîne",m_txcosts:"Coût médian par tx",m_throughput:"Gas par seconde (Mgas/s)",m_app_revenue:"Frais d'apps",dailyTx:"Transactions quotidiennes",dexVol:"Volume DEX",todayNote:"Aujourd'hui est le jour UTC jusqu'ici, par heure. Données au",dailyOnlyNote:"mis à jour chaque jour, Aujourd'hui montre le dernier jour final.",lastDays:"jours finaux, dernier",axisFrom:"l'axe y commence à",dragHint:"Glisser pour tourner · pincer ou défiler pour zoomer",noRangeData:"Pas de données pour cette période.",appsCount:"apps avec frais",periodExplain:"Le nombre change selon la période car plus d'apps gagnent des frais sur de longues fenêtres.",circleNote:"Toutes les apps avec frais entourent Base. Taille = frais de la période. Touchez une app.",top10:"Top 10 apps",share:"part",feesWord:"frais",noChange:"la source ne donne pas de variation pour cette période",mileText:"transactions totales",mileWay:"du chemin de",mileTo:"à",mileGo:"restantes",mileBasis:"Somme des données quotidiennes de la série jusqu'au",live:"En direct",block:"Bloc",gas:"Gas",liveUnavailable:"Bloc en direct indisponible (Base RPC). Les données quotidiennes fonctionnent.",asOf:"au",utcDay:"jour UTC",weeklyTitle:"Résumé hebdomadaire Base",txWord:"Transactions",daaAvg:"Adresses actives (moyenne quotidienne)",vsPrev7:"vs 7 jours précédents",metricWord:"Métrique",rangeWord:"Période",zoomWord:"Zoom",languageWord:"Langue",posterPreview:"Aperçu de l'affiche",viewsWord:"Vues",mapPeriodWord:"Période de la carte",listPeriodWord:"Période de la liste",postStyleWord:"Style de publication",posterBgWord:"Fond de l'affiche",posterSizeWord:"Taille de l'affiche",modeWord:"2D ou 3D",searchNoResults:"Aucune app ne correspond",posterTitle:"Base en chiffres",finalDay:"jour final"}
};
const I18N={
 en:{refresh:"Refresh",dashboard:"Dashboard",weekly:"Weekly recap",liveLoading:"Live block and gas loading…",heroH:"Base in numbers",heroSub:"The latest final day beside today so far, live.",todayEst:"Today so far · live estimate",todayEstNote:"Estimate from hourly data plus new blocks. Official total comes later.",keyH:"Key numbers",keySub:"Latest final day unless a card says otherwise.",chartH:"Base over time",chartSub:"Pick a metric and range. 2D and 3D are yours to switch.",compH:"Daily transactions vs other chains",compSub:"Base against Ethereum, Arbitrum, Optimism and Polygon. In 3D, smallest in front, Base tallest at the back.",appsH:"Top apps by fees",showAll:"Show all apps",mileH:"Milestone",mileSub:"Total Base transactions toward the next billion.",postH:"Copy daily post",postSub:"Ready text in your language. Copy only — nothing posts automatically.",copy:"Copy daily post",posterH:"Poster download",posterSub:"White, black or blue. 16:9 or square, with the Base square logo.",weeklyH:"Weekly recap",weeklySub:"Last 7 final days against the 7 before.",copyWeekly:"Copy weekly recap",sourcesH:"Sources",srcGtp:"transactions, active addresses, TVL, stablecoins, chain fees, median tx cost, gas per second, app fees, chain comparison (daily and hourly).",srcLlama:"top apps by fees, DEX volume.",srcRpc:"latest block, gas price and live transaction counting (mainnet.base.org).",srcBrand:"Base square logo and Basemark, used exactly as supplied.",footNote:"Numbers are fetched live in your browser from the sources above. Dates shown are the data dates, in UTC."},
 bn:{refresh:"রিফ্রেশ",dashboard:"ড্যাশবোর্ড",weekly:"সাপ্তাহিক recap",liveLoading:"Live block আর gas আসছে…",heroH:"সংখ্যায় Base",heroSub:"সর্বশেষ final দিন, পাশে আজ এখন পর্যন্ত live।",todayEst:"আজ এখন পর্যন্ত · live estimate",todayEstNote:"Hourly data আর নতুন block থেকে estimate। Official total পরে আসে।",keyH:"মূল সংখ্যা",keySub:"কার্ডে অন্য কিছু না লেখা থাকলে সর্বশেষ final দিন।",chartH:"সময়ের সাথে Base",chartSub:"Metric আর range বেছে নাও। 2D আর 3D নিজে বদলাতে পারো।",compH:"Daily transactions বনাম অন্য chain",compSub:"Ethereum, Arbitrum, Optimism আর Polygon-এর সাথে Base। 3D-তে ছোট সামনে, Base সবচেয়ে বড় পেছনে।",appsH:"Fees অনুযায়ী top apps",showAll:"সব apps দেখাও",mileH:"Milestone",mileSub:"পরের billion-এর দিকে মোট Base transactions।",postH:"Daily post copy করো",postSub:"তোমার ভাষায় ready text। শুধু copy — নিজে থেকে কিছু post হবে না।",copy:"Daily post copy করো",posterH:"Poster download",posterSub:"সাদা, কালো বা নীল। 16:9 বা square, Base square logo সহ।",weeklyH:"সাপ্তাহিক recap",weeklySub:"শেষ 7 final দিন বনাম তার আগের 7 দিন।",copyWeekly:"সাপ্তাহিক recap copy করো",sourcesH:"Sources",srcGtp:"transactions, active addresses, TVL, stablecoins, chain fees, median tx cost, gas per second, app fees, chain comparison (daily আর hourly)।",srcLlama:"fees অনুযায়ী top apps, DEX volume।",srcRpc:"সর্বশেষ block, gas price আর live transaction গণনা (mainnet.base.org)।",srcBrand:"Base square logo আর Basemark, ঠিক যেভাবে দেওয়া হয়েছে।",footNote:"সংখ্যাগুলো তোমার browser-এ live আসে উপরের source থেকে। তারিখগুলো data-র তারিখ, UTC-তে।"},
 hi:{refresh:"रिफ्रेश",dashboard:"डैशबोर्ड",weekly:"साप्ताहिक recap",liveLoading:"Live block और gas आ रहा है…",heroH:"आंकड़ों में Base",heroSub:"आखिरी final दिन, साथ में आज अब तक live।",todayEst:"आज अब तक · live estimate",todayEstNote:"Hourly data और नए blocks से estimate। Official total बाद में आता है।",keyH:"मुख्य आंकड़े",keySub:"कार्ड पर कुछ और न लिखा हो तो आखिरी final दिन।",chartH:"समय के साथ Base",chartSub:"Metric और range चुनें। 2D और 3D बदल सकते हैं।",compH:"Daily transactions बनाम अन्य chains",compSub:"Ethereum, Arbitrum, Optimism और Polygon के साथ Base। 3D में छोटा आगे, Base सबसे ऊंचा पीछे।",appsH:"Fees के अनुसार top apps",showAll:"सभी apps दिखाएं",mileH:"Milestone",mileSub:"अगले billion की ओर कुल Base transactions।",postH:"Daily post copy करें",postSub:"आपकी भाषा में ready text। सिर्फ copy — अपने आप कुछ post नहीं होगा।",copy:"Daily post copy करें",posterH:"Poster download",posterSub:"सफेद, काला या नीला। 16:9 या square, Base square logo के साथ।",weeklyH:"साप्ताहिक recap",weeklySub:"आखिरी 7 final दिन बनाम उससे पहले के 7 दिन।",copyWeekly:"साप्ताहिक recap copy करें",sourcesH:"Sources",srcGtp:"transactions, active addresses, TVL, stablecoins, chain fees, median tx cost, gas per second, app fees, chain comparison।",srcLlama:"fees के अनुसार top apps, DEX volume।",srcRpc:"आखिरी block, gas price और live transaction गिनती (mainnet.base.org)।",srcBrand:"Base square logo और Basemark, जैसे दिए गए हैं।",footNote:"आंकड़े आपके browser में live आते हैं। तारीखें data की हैं, UTC में।"},
 zh:{refresh:"刷新",dashboard:"仪表盘",weekly:"每周回顾",liveLoading:"正在加载实时区块和 gas…",heroH:"数字看 Base",heroSub:"最新完整日与今日至今的实时数据。",todayEst:"今日至今 · 实时估算",todayEstNote:"根据每小时数据和新区块估算。官方总数稍后公布。",keyH:"关键数字",keySub:"除非卡片另有说明，均为最新完整日。",chartH:"Base 走势",chartSub:"选择指标和范围，可切换 2D 和 3D。",compH:"每日交易量对比其他链",compSub:"Base 对比 Ethereum、Arbitrum、Optimism 和 Polygon。3D 中小的在前，Base 最高在后。",appsH:"按费用排名的热门应用",showAll:"显示全部应用",mileH:"里程碑",mileSub:"Base 总交易量迈向下一个十亿。",postH:"复制每日帖子",postSub:"你的语言的现成文本。仅复制，不会自动发布。",copy:"复制每日帖子",posterH:"下载海报",posterSub:"白色、黑色或蓝色。16:9 或方形，带 Base 方形标志。",weeklyH:"每周回顾",weeklySub:"最近 7 个完整日对比之前 7 天。",copyWeekly:"复制每周回顾",sourcesH:"数据来源",srcGtp:"交易量、活跃地址、TVL、稳定币、链费用、交易成本中位数、每秒 gas、应用费用、链对比。",srcLlama:"按费用排名的应用、DEX 交易量。",srcRpc:"最新区块、gas 价格和实时交易计数 (mainnet.base.org)。",srcBrand:"Base 方形标志和 Basemark，原样使用。",footNote:"数字在浏览器中实时获取。日期为数据日期（UTC）。"},
 ko:{refresh:"새로고침",dashboard:"대시보드",weekly:"주간 요약",liveLoading:"실시간 블록과 가스 불러오는 중…",heroH:"숫자로 보는 Base",heroSub:"최근 확정일과 오늘 지금까지의 실시간 수치.",todayEst:"오늘 지금까지 · 실시간 추정",todayEstNote:"시간별 데이터와 새 블록으로 추정한 값입니다. 공식 합계는 나중에 나옵니다.",keyH:"핵심 수치",keySub:"카드에 달리 적히지 않았다면 최근 확정일 기준입니다.",chartH:"시간에 따른 Base",chartSub:"지표와 범위를 고르세요. 2D와 3D를 바꿀 수 있습니다.",compH:"일일 거래량 vs 다른 체인",compSub:"Ethereum, Arbitrum, Optimism, Polygon과 비교한 Base. 3D에서는 작은 것이 앞, Base가 가장 높게 뒤에 있습니다.",appsH:"수수료 기준 상위 앱",showAll:"모든 앱 보기",mileH:"마일스톤",mileSub:"다음 10억을 향한 Base 총 거래량.",postH:"데일리 포스트 복사",postSub:"선택한 언어로 준비된 텍스트. 복사만 하며 자동 게시되지 않습니다.",copy:"데일리 포스트 복사",posterH:"포스터 다운로드",posterSub:"흰색, 검정 또는 파란색. 16:9 또는 정사각형, Base 사각 로고 포함.",weeklyH:"주간 요약",weeklySub:"최근 7개 확정일과 그 이전 7일 비교.",copyWeekly:"주간 요약 복사",sourcesH:"출처",srcGtp:"거래량, 활성 주소, TVL, 스테이블코인, 체인 수수료, 중간 거래 비용, 초당 가스, 앱 수수료, 체인 비교.",srcLlama:"수수료 기준 상위 앱, DEX 거래량.",srcRpc:"최신 블록, 가스 가격, 실시간 거래 카운트 (mainnet.base.org).",srcBrand:"공식 Base 사각 로고와 Basemark를 그대로 사용.",footNote:"수치는 브라우저에서 실시간으로 가져옵니다. 날짜는 UTC 기준 데이터 날짜입니다."},
 es:{refresh:"Actualizar",dashboard:"Panel",weekly:"Resumen semanal",liveLoading:"Cargando bloque y gas en vivo…",heroH:"Base en números",heroSub:"El último día final junto a hoy hasta ahora, en vivo.",todayEst:"Hoy hasta ahora · estimación en vivo",todayEstNote:"Estimación con datos por hora y bloques nuevos. El total oficial llega después.",keyH:"Cifras clave",keySub:"Último día final salvo que la tarjeta diga otra cosa.",chartH:"Base en el tiempo",chartSub:"Elige métrica y rango. Puedes cambiar entre 2D y 3D.",compH:"Transacciones diarias vs otras cadenas",compSub:"Base frente a Ethereum, Arbitrum, Optimism y Polygon. En 3D, el más pequeño delante y Base, el más alto, detrás.",appsH:"Apps principales por comisiones",showAll:"Mostrar todas las apps",mileH:"Hito",mileSub:"Transacciones totales de Base hacia el próximo mil millones.",postH:"Copiar publicación diaria",postSub:"Texto listo en tu idioma. Solo copiar, nada se publica solo.",copy:"Copiar publicación diaria",posterH:"Descargar póster",posterSub:"Blanco, negro o azul. 16:9 o cuadrado, con el logo cuadrado de Base.",weeklyH:"Resumen semanal",weeklySub:"Últimos 7 días finales frente a los 7 anteriores.",copyWeekly:"Copiar resumen semanal",sourcesH:"Fuentes",srcGtp:"transacciones, direcciones activas, TVL, stablecoins, comisiones de la cadena, coste medio por tx, gas por segundo, comisiones de apps y comparación de cadenas.",srcLlama:"apps por comisiones y volumen DEX.",srcRpc:"último bloque, precio del gas y conteo en vivo (mainnet.base.org).",srcBrand:"logo cuadrado de Base y Basemark oficiales, tal como se entregaron.",footNote:"Las cifras se cargan en vivo en tu navegador. Las fechas son las de los datos, en UTC."},
 ja:{refresh:"更新",dashboard:"ダッシュボード",weekly:"週間まとめ",liveLoading:"ライブブロックとガスを読み込み中…",heroH:"数字で見る Base",heroSub:"最新の確定日と、今日ここまでのライブ数値。",todayEst:"今日ここまで · ライブ推定",todayEstNote:"時間別データと新しいブロックからの推定です。公式合計は後で出ます。",keyH:"主要数値",keySub:"カードに記載がなければ最新の確定日です。",chartH:"Base の推移",chartSub:"指標と期間を選んでください。2D と 3D を切り替えられます。",compH:"1日の取引数 vs 他チェーン",compSub:"Ethereum、Arbitrum、Optimism、Polygon と比べた Base。3D では小さいものが前、Base が最も高く後ろです。",appsH:"手数料上位アプリ",showAll:"全アプリを表示",mileH:"マイルストーン",mileSub:"次の10億へ向けた Base の総取引数。",postH:"デイリーポストをコピー",postSub:"選んだ言語のテキスト。コピーだけで自動投稿はしません。",copy:"デイリーポストをコピー",posterH:"ポスターをダウンロード",posterSub:"白・黒・青。16:9 か正方形、Base の四角ロゴ入り。",weeklyH:"週間まとめ",weeklySub:"直近7確定日とその前7日の比較。",copyWeekly:"週間まとめをコピー",sourcesH:"出典",srcGtp:"取引数、アクティブアドレス、TVL、ステーブルコイン、チェーン手数料、取引コスト中央値、毎秒ガス、アプリ手数料、チェーン比較。",srcLlama:"手数料上位アプリ、DEX 出来高。",srcRpc:"最新ブロック、ガス価格、ライブ取引カウント (mainnet.base.org)。",srcBrand:"公式 Base 四角ロゴと Basemark をそのまま使用。",footNote:"数値はブラウザでライブ取得します。日付は UTC のデータ日付です。"},
 ar:{refresh:"تحديث",dashboard:"لوحة المعلومات",weekly:"ملخص الأسبوع",liveLoading:"جار تحميل الكتلة والغاز مباشرة…",heroH:"Base بالأرقام",heroSub:"آخر يوم نهائي بجانب اليوم حتى الآن مباشرة.",todayEst:"اليوم حتى الآن · تقدير مباشر",todayEstNote:"تقدير من البيانات بالساعة والكتل الجديدة. المجموع الرسمي يأتي لاحقا.",keyH:"الأرقام الأساسية",keySub:"آخر يوم نهائي ما لم تذكر البطاقة غير ذلك.",chartH:"Base عبر الوقت",chartSub:"اختر المؤشر والفترة. يمكنك التبديل بين 2D و3D.",compH:"المعاملات اليومية مقابل السلاسل الأخرى",compSub:"Base مقابل Ethereum وArbitrum وOptimism وPolygon. في 3D الأصغر في الأمام وBase الأعلى في الخلف.",appsH:"أفضل التطبيقات حسب الرسوم",showAll:"عرض كل التطبيقات",mileH:"إنجاز",mileSub:"إجمالي معاملات Base نحو المليار التالي.",postH:"نسخ منشور اليوم",postSub:"نص جاهز بلغتك. نسخ فقط، لا نشر تلقائي.",copy:"نسخ منشور اليوم",posterH:"تنزيل الملصق",posterSub:"أبيض أو أسود أو أزرق. 16:9 أو مربع، مع شعار Base المربع.",weeklyH:"ملخص الأسبوع",weeklySub:"آخر 7 أيام نهائية مقابل 7 قبلها.",copyWeekly:"نسخ ملخص الأسبوع",sourcesH:"المصادر",srcGtp:"المعاملات والعناوين النشطة وTVL والعملات المستقرة ورسوم السلسلة ووسيط تكلفة المعاملة والغاز بالثانية ورسوم التطبيقات ومقارنة السلاسل.",srcLlama:"التطبيقات حسب الرسوم وحجم DEX.",srcRpc:"آخر كتلة وسعر الغاز وعد المعاملات مباشرة (mainnet.base.org).",srcBrand:"شعار Base المربع وBasemark الرسميان كما هما.",footNote:"الأرقام تأتي مباشرة في متصفحك. التواريخ هي تواريخ البيانات بتوقيت UTC."},
 pt:{refresh:"Atualizar",dashboard:"Painel",weekly:"Resumo semanal",liveLoading:"Carregando bloco e gas ao vivo…",heroH:"Base em números",heroSub:"O último dia final ao lado de hoje até agora, ao vivo.",todayEst:"Hoje até agora · estimativa ao vivo",todayEstNote:"Estimativa com dados por hora e blocos novos. O total oficial vem depois.",keyH:"Números principais",keySub:"Último dia final, salvo indicação no cartão.",chartH:"Base ao longo do tempo",chartSub:"Escolha métrica e período. Alterne entre 2D e 3D.",compH:"Transações diárias vs outras redes",compSub:"Base contra Ethereum, Arbitrum, Optimism e Polygon. Em 3D, o menor na frente e a Base, a mais alta, atrás.",appsH:"Principais apps por taxas",showAll:"Mostrar todos os apps",mileH:"Marco",mileSub:"Total de transações da Base rumo ao próximo bilhão.",postH:"Copiar post diário",postSub:"Texto pronto no seu idioma. Só copiar, nada publica sozinho.",copy:"Copiar post diário",posterH:"Baixar pôster",posterSub:"Branco, preto ou azul. 16:9 ou quadrado, com o logo quadrado da Base.",weeklyH:"Resumo semanal",weeklySub:"Últimos 7 dias finais contra os 7 anteriores.",copyWeekly:"Copiar resumo semanal",sourcesH:"Fontes",srcGtp:"transações, endereços ativos, TVL, stablecoins, taxas da rede, custo mediano por tx, gas por segundo, taxas de apps e comparação de redes.",srcLlama:"apps por taxas e volume DEX.",srcRpc:"último bloco, preço do gas e contagem ao vivo (mainnet.base.org).",srcBrand:"logo quadrado da Base e Basemark oficiais, como fornecidos.",footNote:"Os números são buscados ao vivo no seu navegador. As datas são dos dados, em UTC."},
 fr:{refresh:"Actualiser",dashboard:"Tableau de bord",weekly:"Résumé hebdomadaire",liveLoading:"Chargement du bloc et du gas en direct…",heroH:"Base en chiffres",heroSub:"Le dernier jour final à côté d'aujourd'hui jusqu'ici, en direct.",todayEst:"Aujourd'hui jusqu'ici · estimation en direct",todayEstNote:"Estimation à partir des données horaires et des nouveaux blocs. Le total officiel vient plus tard.",keyH:"Chiffres clés",keySub:"Dernier jour final sauf mention sur la carte.",chartH:"Base dans le temps",chartSub:"Choisissez la métrique et la période. Basculez entre 2D et 3D.",compH:"Transactions quotidiennes vs autres chaînes",compSub:"Base face à Ethereum, Arbitrum, Optimism et Polygon. En 3D, le plus petit devant, Base le plus haut derrière.",appsH:"Meilleures apps par frais",showAll:"Afficher toutes les apps",mileH:"Étape",mileSub:"Transactions totales Base vers le prochain milliard.",postH:"Copier le post du jour",postSub:"Texte prêt dans votre langue. Copie seulement, rien ne se publie tout seul.",copy:"Copier le post du jour",posterH:"Télécharger l'affiche",posterSub:"Blanc, noir ou bleu. 16:9 ou carré, avec le logo carré Base.",weeklyH:"Résumé hebdomadaire",weeklySub:"Les 7 derniers jours finaux contre les 7 précédents.",copyWeekly:"Copier le résumé",sourcesH:"Sources",srcGtp:"transactions, adresses actives, TVL, stablecoins, frais de chaîne, coût médian par tx, gas par seconde, frais d'apps et comparaison des chaînes.",srcLlama:"apps par frais et volume DEX.",srcRpc:"dernier bloc, prix du gas et comptage en direct (mainnet.base.org).",srcBrand:"logo carré Base et Basemark officiels, tels que fournis.",footNote:"Les chiffres sont récupérés en direct dans votre navigateur. Les dates sont celles des données, en UTC."}
};
const POST_I18N={
 en:{did:"Base did",txOn:"transactions on",vs:"vs prev day",aa:"Active addresses",cost:"Median tx cost",title:"Base in numbers",tx:"Transactions",tvl:"TVL",st:"Stablecoins",fees:"Chain fees",leader:"App fees leader (24h)",dex:"DEX volume (24h)",story1:"Another big day on Base.",story2:"handled",story3:"with",story4:"active addresses and a median transaction cost of just",story5:"TVL sits at",story6:"and stablecoins at",story7:"while",story8:"led app fees over the last 24 hours."},
 bn:{did:"Base-এ হয়েছে",txOn:"transactions,",vs:"আগের দিনের তুলনায়",aa:"Active addresses",cost:"Median tx cost",title:"সংখ্যায় Base",tx:"Transactions",tvl:"TVL",st:"Stablecoins",fees:"Chain fees",leader:"App fees-এ শীর্ষ (24h)",dex:"DEX volume (24h)",story1:"Base-এ আরেকটা বড় দিন।",story2:"হয়েছে",story3:"সাথে",story4:"active addresses, median transaction cost মাত্র",story5:"TVL আছে",story6:"আর stablecoins",story7:"আর",story8:"শেষ 24 ঘণ্টায় app fees-এ শীর্ষে ছিল।"},
 hi:{did:"Base पर हुए",txOn:"transactions,",vs:"पिछले दिन से",aa:"Active addresses",cost:"Median tx cost",title:"आंकड़ों में Base",tx:"Transactions",tvl:"TVL",st:"Stablecoins",fees:"Chain fees",leader:"App fees में आगे (24h)",dex:"DEX volume (24h)",story1:"Base पर एक और बड़ा दिन।",story2:"हुए",story3:"साथ में",story4:"active addresses और median transaction cost सिर्फ",story5:"TVL है",story6:"और stablecoins",story7:"जबकि",story8:"पिछले 24 घंटों में app fees में आगे रहा।"},
 zh:{did:"Base 在",txOn:"完成了交易，日期",vs:"较前一天",aa:"活跃地址",cost:"交易成本中位数",title:"数字看 Base",tx:"交易量",tvl:"TVL",st:"稳定币",fees:"链费用",leader:"应用费用领先 (24h)",dex:"DEX 交易量 (24h)",story1:"Base 又是忙碌的一天。",story2:"完成了",story3:"活跃地址",story4:"，交易成本中位数仅",story5:"TVL 为",story6:"，稳定币为",story7:"同时",story8:"在过去 24 小时应用费用领先。"},
 ko:{did:"Base는",txOn:"에 거래를 처리했습니다:",vs:"전일 대비",aa:"활성 주소",cost:"중간 거래 비용",title:"숫자로 보는 Base",tx:"거래량",tvl:"TVL",st:"스테이블코인",fees:"체인 수수료",leader:"앱 수수료 1위 (24h)",dex:"DEX 거래량 (24h)",story1:"Base의 또 하나의 큰 하루.",story2:"처리했습니다",story3:"활성 주소",story4:", 중간 거래 비용은 단",story5:"TVL은",story6:", 스테이블코인은",story7:"한편",story8:"지난 24시간 앱 수수료 1위였습니다."},
 es:{did:"Base hizo",txOn:"transacciones el",vs:"vs día anterior",aa:"Direcciones activas",cost:"Coste medio por tx",title:"Base en números",tx:"Transacciones",tvl:"TVL",st:"Stablecoins",fees:"Comisiones de la cadena",leader:"Líder en comisiones de apps (24h)",dex:"Volumen DEX (24h)",story1:"Otro gran día en Base.",story2:"procesó",story3:"con",story4:"direcciones activas y un coste medio por transacción de solo",story5:"El TVL está en",story6:"y las stablecoins en",story7:"mientras",story8:"lideró las comisiones de apps en 24 horas."},
 ja:{did:"Base は",txOn:"に取引を処理しました:",vs:"前日比",aa:"アクティブアドレス",cost:"取引コスト中央値",title:"数字で見る Base",tx:"取引数",tvl:"TVL",st:"ステーブルコイン",fees:"チェーン手数料",leader:"アプリ手数料トップ (24h)",dex:"DEX 出来高 (24h)",story1:"Base のまた大きな1日。",story2:"処理しました",story3:"アクティブアドレス",story4:"、取引コスト中央値はわずか",story5:"TVL は",story6:"、ステーブルコインは",story7:"一方",story8:"が24時間のアプリ手数料トップでした。"},
 ar:{did:"سجلت Base",txOn:"معاملة في",vs:"مقارنة باليوم السابق",aa:"العناوين النشطة",cost:"وسيط تكلفة المعاملة",title:"Base بالأرقام",tx:"المعاملات",tvl:"TVL",st:"العملات المستقرة",fees:"رسوم السلسلة",leader:"الأول في رسوم التطبيقات (24h)",dex:"حجم DEX (24h)",story1:"يوم كبير آخر على Base.",story2:"عالجت",story3:"مع",story4:"عنوان نشط ووسيط تكلفة معاملة",story5:"TVL عند",story6:"والعملات المستقرة عند",story7:"بينما تصدر",story8:"رسوم التطبيقات في 24 ساعة."},
 pt:{did:"A Base fez",txOn:"transações em",vs:"vs dia anterior",aa:"Endereços ativos",cost:"Custo mediano por tx",title:"Base em números",tx:"Transações",tvl:"TVL",st:"Stablecoins",fees:"Taxas da rede",leader:"Líder em taxas de apps (24h)",dex:"Volume DEX (24h)",story1:"Outro grande dia na Base.",story2:"processou",story3:"com",story4:"endereços ativos e custo mediano por transação de apenas",story5:"O TVL está em",story6:"e as stablecoins em",story7:"enquanto",story8:"liderou as taxas de apps em 24 horas."},
 fr:{did:"Base a fait",txOn:"transactions le",vs:"vs jour précédent",aa:"Adresses actives",cost:"Coût médian par tx",title:"Base en chiffres",tx:"Transactions",tvl:"TVL",st:"Stablecoins",fees:"Frais de chaîne",leader:"Leader des frais d'apps (24h)",dex:"Volume DEX (24h)",story1:"Encore une grande journée sur Base.",story2:"a traité",story3:"avec",story4:"adresses actives et un coût médian par transaction de seulement",story5:"Le TVL est à",story6:"et les stablecoins à",story7:"tandis que",story8:"menait les frais d'apps sur 24 heures."}
};

/* Round-3 i18n completion: no user-visible English left outside proper names. */
const EXTRA3={
 en:{zoomIn:"Zoom in",zoomOut:"Zoom out",home:"Base Dashboard home",compAlt:"Chain comparison chart",mainAlt:"Base metric chart",hourlyThrough:"Hourly data through",liveBlocks:"plus live blocks to block",estNote:"Estimate: hourly total plus counted new blocks. It can differ from the official final total."},
 bn:{zoomIn:"Zoom বাড়াও",zoomOut:"Zoom কমাও",home:"Base Dashboard হোম",compAlt:"Chain তুলনার chart",mainAlt:"Base metric chart",hourlyThrough:"Hourly data পর্যন্ত",liveBlocks:"আর live block পর্যন্ত",estNote:"Estimate: hourly মোট আর গোনা নতুন block। Official final মোটের সাথে মিল নাও হতে পারে।",dark:"ডার্ক",light:"লাইট",resetView:"View ঠিক করো",hideAll:"অ্যাপ লুকাও",searchApps:"অ্যাপ খুঁজুন",short:"ছোট",dataHeavy:"তথ্যবহুল",story:"গল্প",square:"বর্গাকার",downloadPoster:"পোস্টার ডাউনলোড",final:"চূড়ান্ত",m_txcount:"লেনদেন",m_daa:"সক্রিয় ঠিকানা",m_tvl:"TVL / মোট সুরক্ষিত মূল্য",m_stables_mcap:"স্টেবলকয়েন",m_fees:"চেইন ফি",m_txcosts:"মধ্যমা লেনদেন খরচ",m_throughput:"প্রতি সেকেন্ডে গ্যাস (Mgas/s)",m_app_revenue:"অ্যাপ ফি",dailyTx:"দৈনিক লেনদেন",dexVol:"DEX পরিমাণ",top10:"সেরা 10 অ্যাপ",share:"অংশ",feesWord:"ফি",live:"লাইভ",block:"ব্লক",gas:"গ্যাস",asOf:"পর্যন্ত",txWord:"লেনদেন",daaAvg:"সক্রিয় ঠিকানা (দৈনিক গড়)",metricWord:"মেট্রিক",rangeWord:"পরিসর",zoomWord:"জুম",viewsWord:"দৃশ্য",mapPeriodWord:"মানচিত্রের সময়",listPeriodWord:"তালিকার সময়",postStyleWord:"পোস্টের ধরন",posterBgWord:"পোস্টারের পটভূমি",posterSizeWord:"পোস্টারের আকার",posterPreview:"পোস্টারের প্রিভিউ",mileText:"মোট লেনদেন",loaded:"লাইভ তথ্য এসেছে",loading:"লাইভ তথ্য আসছে…",last24h:"শেষ 24 ঘণ্টা",noChange:"এই সময়ের শতাংশ পরিবর্তন উৎস দেয় না",finalDay:"চূড়ান্ত দিন"},
 hi:{zoomIn:"Zoom बढ़ाएं",zoomOut:"Zoom घटाएं",home:"Base Dashboard होम",compAlt:"Chain तुलना chart",mainAlt:"Base metric chart",hourlyThrough:"Hourly data तक",liveBlocks:"और live block तक",estNote:"Estimate: hourly कुल और गिने गए नए block। Official final कुल से अलग हो सकता है।",resetView:"View ठीक करें",hideAll:"ऐप्स छिपाएं",searchApps:"ऐप खोजें",short:"छोटा",dataHeavy:"डेटा वाला",story:"कहानी",square:"वर्गाकार",downloadPoster:"पोस्टर डाउनलोड",final:"अंतिम",m_txcount:"लेनदेन",m_daa:"सक्रिय पते",m_tvl:"TVL / कुल सुरक्षित मूल्य",m_stables_mcap:"स्टेबलकॉइन",m_fees:"चेन फीस",m_txcosts:"मध्यम लेनदेन लागत",m_throughput:"प्रति सेकंड गैस (Mgas/s)",m_app_revenue:"ऐप फीस",dailyTx:"दैनिक लेनदेन",dexVol:"DEX मात्रा",top10:"शीर्ष 10 ऐप्स",share:"हिस्सा",feesWord:"फीस",live:"लाइव",block:"ब्लॉक",gas:"गैस",asOf:"तक",txWord:"लेनदेन",daaAvg:"सक्रिय पते (दैनिक औसत)",metricWord:"मेट्रिक",rangeWord:"सीमा",zoomWord:"ज़ूम",viewsWord:"दृश्य",mapPeriodWord:"मानचित्र अवधि",listPeriodWord:"सूची अवधि",postStyleWord:"पोस्ट शैली",posterBgWord:"पोस्टर पृष्ठभूमि",posterSizeWord:"पोस्टर आकार",posterPreview:"पोस्टर पूर्वावलोकन",mileText:"कुल लेनदेन",loaded:"लाइव डेटा आ गया",last24h:"पिछले 24 घंटे",noChange:"इस अवधि का प्रतिशत बदलाव स्रोत नहीं देता",finalDay:"अंतिम दिन"},
 zh:{zoomIn:"放大",zoomOut:"缩小",home:"Base Dashboard 首页",compAlt:"链对比图",mainAlt:"Base 指标图",hourlyThrough:"每小时数据截至",liveBlocks:"加实时区块至",estNote:"估算：每小时总和加已计新区块，可能与官方最终总数不同。"},
 ko:{zoomIn:"확대",zoomOut:"축소",home:"Base Dashboard 홈",compAlt:"체인 비교 차트",mainAlt:"Base 지표 차트",hourlyThrough:"시간별 데이터 기준",liveBlocks:"실시간 블록까지 더함",estNote:"추정치: 시간별 합계와 센 새 블록입니다. 공식 최종 합계와 다를 수 있습니다."},
 es:{zoomIn:"Acercar",zoomOut:"Alejar",home:"Inicio Base Dashboard",compAlt:"Gráfico de comparación de cadenas",mainAlt:"Gráfico de métrica Base",hourlyThrough:"Datos por hora hasta",liveBlocks:"más bloques en vivo hasta el bloque",estNote:"Estimación: total por hora más bloques nuevos contados. Puede diferir del total oficial final."},
 ja:{zoomIn:"拡大",zoomOut:"縮小",home:"Base Dashboard ホーム",compAlt:"チェーン比較チャート",mainAlt:"Base 指標チャート",hourlyThrough:"時間別データ時点",liveBlocks:"ライブブロックまで加算",estNote:"推定：時間別合計と数えた新しいブロックです。公式の最終合計と異なる場合があります。"},
 ar:{zoomIn:"تكبير",zoomOut:"تصغير",home:"الصفحة الرئيسية Base Dashboard",compAlt:"رسم مقارنة السلاسل",mainAlt:"رسم مؤشر Base",hourlyThrough:"البيانات بالساعة حتى",liveBlocks:"زائد الكتل المباشرة حتى الكتلة",estNote:"تقدير: مجموع الساعة زائد الكتل الجديدة المعدودة. قد يختلف عن المجموع الرسمي النهائي."},
 pt:{zoomIn:"Aproximar",zoomOut:"Afastar",home:"Início Base Dashboard",compAlt:"Gráfico de comparação de redes",mainAlt:"Gráfico de métrica Base",hourlyThrough:"Dados por hora até",liveBlocks:"mais blocos ao vivo até o bloco",estNote:"Estimativa: total por hora mais blocos novos contados. Pode diferir do total oficial final."},
 fr:{zoomIn:"Zoomer",zoomOut:"Dézoomer",home:"Accueil Base Dashboard",compAlt:"Graphique de comparaison des chaînes",mainAlt:"Graphique de métrique Base",hourlyThrough:"Données horaires jusqu'à",liveBlocks:"plus blocs en direct jusqu'au bloc",estNote:"Estimation : total horaire plus nouveaux blocs comptés. Peut différer du total officiel final."}
};
for(const l of LANGS)Object.assign(EXTRA[l],EXTRA3[l]||{});
Object.assign(I18N.bn,{postH:"প্রতিদিনের পোস্ট কপি করুন",copy:"প্রতিদিনের পোস্ট কপি করুন",posterH:"পোস্টার ডাউনলোড",posterSub:"সাদা, কালো বা নীল। 16:9 বা বর্গাকার, Base বর্গ লোগোসহ।",sourcesH:"উৎস",mileH:"মাইলফলক",heroSub:"সর্বশেষ চূড়ান্ত দিনের পাশে আজ এখন পর্যন্ত লাইভ।",todayEst:"আজ এখন পর্যন্ত · লাইভ অনুমান",todayEstNote:"Hourly তথ্য আর নতুন ব্লক থেকে অনুমান। Official মোট পরে আসে।",keySub:"কার্ডে অন্য কিছু না লেখা থাকলে সর্বশেষ চূড়ান্ত দিন।",chartH:"সময়ের সাথে Base",compH:"দৈনিক লেনদেন বনাম অন্য চেইন",appsH:"ফি অনুযায়ী সেরা অ্যাপ",showAll:"সব অ্যাপ দেখান",weekly:"সাপ্তাহিক সারাংশ",weeklyH:"সাপ্তাহিক সারাংশ",copyWeekly:"সাপ্তাহিক সারাংশ কপি করুন",dashboard:"ড্যাশবোর্ড",refresh:"রিফ্রেশ",liveLoading:"লাইভ ব্লক আর গ্যাস আসছে…",srcGtp:"লেনদেন, সক্রিয় ঠিকানা, TVL, স্টেবলকয়েন, চেইন ফি, মধ্যমা লেনদেন খরচ, প্রতি সেকেন্ডে গ্যাস, অ্যাপ ফি, চেইন তুলনা (দৈনিক ও hourly)।",srcLlama:"ফি অনুযায়ী সেরা অ্যাপ, DEX পরিমাণ।",srcRpc:"সর্বশেষ ব্লক, গ্যাসের দাম আর লাইভ লেনদেন গণনা (mainnet.base.org)।",srcBrand:"Base বর্গ লোগো আর Basemark, ঠিক যেভাবে দেওয়া হয়েছে।",footNote:"সংখ্যাগুলো আপনার browser-এ লাইভ আসে উপরের উৎস থেকে। তারিখগুলো তথ্যের তারিখ, UTC-তে।"});
Object.assign(I18N.hi,{postH:"दैनिक पोस्ट कॉपी करें",copy:"दैनिक पोस्ट कॉपी करें",posterH:"पोस्टर डाउनलोड",posterSub:"सफेद, काला या नीला। 16:9 या वर्गाकार, Base वर्ग लोगो सहित।",sourcesH:"स्रोत",mileH:"मील का पत्थर",appsH:"फीस के अनुसार शीर्ष ऐप्स",showAll:"सभी ऐप्स दिखाएं",weekly:"साप्ताहिक सारांश",weeklyH:"साप्ताहिक सारांश",copyWeekly:"साप्ताहिक सारांश कॉपी करें",srcGtp:"लेनदेन, सक्रिय पते, TVL, स्टेबलकॉइन, चेन फीस, मध्यम लेनदेन लागत, प्रति सेकंड गैस, ऐप फीस, चेन तुलना।",srcLlama:"फीस के अनुसार शीर्ष ऐप्स, DEX मात्रा।",srcRpc:"आखिरी ब्लॉक, गैस कीमत और लाइव लेनदेन गिनती (mainnet.base.org)।",srcBrand:"Base वर्ग लोगो और Basemark, जैसे दिए गए हैं।"});
Object.assign(POST_I18N.bn,{tx:"লেনদেন",txOn:"লেনদেন,",aa:"সক্রিয় ঠিকানা",cost:"মধ্যমা লেনদেন খরচ",fees:"চেইন ফি",leader:"অ্যাপ ফিতে শীর্ষ (24h)",dex:"DEX পরিমাণ (24h)",st:"স্টেবলকয়েন"});
Object.assign(POST_I18N.hi,{tx:"लेनदेन",txOn:"लेनदेन,",aa:"सक्रिय पते",cost:"मध्यम लेनदेन लागत",fees:"चेन फीस",leader:"ऐप फीस में आगे (24h)",dex:"DEX मात्रा (24h)",st:"स्टेबलकॉइन"});


/* Round-4 i18n: bn/hi fully in-script (no mixed English), source names + billion localized in all 10. */
const EXTRA4={
 en:{srcRpcName:"Base public RPC",srcBrandName:"Official Base brand assets",billionShort:"B"},
 bn:{srcRpcName:"Base পাবলিক RPC",srcBrandName:"অফিসিয়াল Base ব্র্যান্ড সম্পদ",billionShort:"বিলিয়ন",
  resetView:"দৃশ্য ঠিক করো",downloaded:"পোস্টার ডাউনলোড হয়েছে।",downloadFail:"ডাউনলোড হয়নি। প্রিভিউতে লম্বা চাপ দিয়ে সংরক্ষণ করো।",
  copied:"কপি হয়েছে।",copyFail:"কপি হয়নি। লেখাটা নির্বাচন করা আছে, লম্বা চাপ দাও বা Ctrl+C চাপো।",noDataCopy:"তথ্য এখনো আসছে, কপি করার কিছু নেই।",
  partial:"কিছু তথ্য আসেনি। যেগুলো এসেছে সেগুলো দেখাচ্ছে। রিফ্রেশ চাপো।",failed:"তথ্য আসেনি। সংযোগ দেখে রিফ্রেশ চাপো।",
  sectionError:"এই অংশটা আসেনি। রিফ্রেশ চাপো।",appsLoading:"অ্যাপ ফি আসছে…",appsError:"অ্যাপ ফি আসেনি। রিফ্রেশ চাপো।",
  noApps:"কোনো অ্যাপ মিলল না।",searchNoResults:"কোনো অ্যাপ মিলল না",vsPrevPeriod:"আগের সময়ের তুলনায়",
  todayNote:"আজ মানে UTC দিন এখন পর্যন্ত, প্রতি ঘণ্টার হিসাব। তথ্য পর্যন্ত",
  dailyOnlyNote:"প্রতিদিন হালনাগাদ হয়, তাই আজের জায়গায় সর্বশেষ চূড়ান্ত দিন দেখাচ্ছে, বানানো ঘণ্টার তথ্য নয়।",
  lastDays:"চূড়ান্ত দিন, সর্বশেষ",axisFrom:"y-অক্ষ শুরু",dragHint:"টেনে ঘোরাও · চিমটি বা স্ক্রল করে বড় করো",
  noRangeData:"এই পরিসরের তথ্য এখনো নেই।",appsCount:"অ্যাপের ফি আছে",
  periodExplain:"সময় বদলালে সংখ্যা বদলায়, কারণ লম্বা সময়ে বেশি অ্যাপ ফি পায়।",
  circleNote:"ফি পাওয়া সব অ্যাপ Base-কে ঘিরে আছে। বৃত্তের আকার = বেছে নেওয়া সময়ের ফি। বিস্তারিত দেখতে অ্যাপে চাপ দাও।",
  mileBasis:"উৎসের দৈনিক তথ্যের যোগফল, পর্যন্ত",liveUnavailable:"লাইভ ব্লক এখন পাওয়া যাচ্ছে না (Base RPC)। নিচের দৈনিক তথ্য ঠিক আছে।",
  weeklyTitle:"Base সাপ্তাহিক সারাংশ",zoomIn:"বড় করো",zoomOut:"ছোট করো",home:"Base ড্যাশবোর্ড হোম",
  compAlt:"চেইন তুলনার গ্রাফ",mainAlt:"Base মেট্রিক গ্রাফ",hourlyThrough:"ঘণ্টার তথ্য পর্যন্ত",liveBlocks:"আর লাইভ ব্লক পর্যন্ত",
  estNote:"অনুমান: ঘণ্টার মোট আর গোনা নতুন ব্লক। সরকারি চূড়ান্ত মোটের সঙ্গে মিল নাও হতে পারে।"},
 hi:{srcRpcName:"Base सार्वजनिक RPC",srcBrandName:"आधिकारिक Base ब्रांड संपत्ति",billionShort:"बिलियन",
  resetView:"दृश्य ठीक करें",downloaded:"पोस्टर डाउनलोड हो गया।",downloadFail:"डाउनलोड नहीं हुआ। प्रीव्यू को लंबा दबाकर सहेजें।",
  copied:"कॉपी हो गया।",copyFail:"कॉपी नहीं हुआ। पाठ चुना हुआ है, लंबा दबाएं या Ctrl+C दबाएं।",noDataCopy:"डेटा अभी आ रहा है, कॉपी करने को कुछ नहीं।",
  loading:"लाइव डेटा आ रहा है…",partial:"कुछ डेटा नहीं आया। जो आया वह दिख रहा है। रिफ्रेश दबाएं।",failed:"डेटा नहीं आया। कनेक्शन देखकर रिफ्रेश दबाएं।",
  sectionError:"यह हिस्सा नहीं आया। रिफ्रेश दबाएं।",appsLoading:"ऐप फीस आ रही है…",appsError:"ऐप फीस नहीं आई। रिफ्रेश दबाएं।",
  noApps:"कोई ऐप नहीं मिला।",searchNoResults:"कोई ऐप नहीं मिला",vsPrevPeriod:"पिछली अवधि से",
  todayNote:"आज यानी UTC दिन अब तक, घंटे के हिसाब से। डेटा तक",
  dailyOnlyNote:"रोज़ अपडेट होता है, इसलिए आज में आखिरी अंतिम दिन दिख रहा है।",
  lastDays:"अंतिम दिन, आखिरी",axisFrom:"y-अक्ष शुरू",dragHint:"खींचकर घुमाएं · चुटकी या स्क्रॉल से बड़ा करें",
  noRangeData:"इस सीमा का डेटा अभी नहीं है।",appsCount:"ऐप्स की फीस है",
  periodExplain:"अवधि बदलने पर संख्या बदलती है, क्योंकि लंबी अवधि में ज़्यादा ऐप फीस पाते हैं।",
  circleNote:"फीस वाले सभी ऐप Base के चारों ओर हैं। वृत्त का आकार = चुनी अवधि की फीस। विवरण के लिए ऐप दबाएं।",
  mileBasis:"स्रोत के दैनिक डेटा का योग, तक",liveUnavailable:"लाइव ब्लॉक अभी नहीं मिल रहा (Base RPC)। नीचे का दैनिक डेटा ठीक है।",
  weeklyTitle:"Base साप्ताहिक सारांश",zoomIn:"बड़ा करें",zoomOut:"छोटा करें",home:"Base डैशबोर्ड होम",
  compAlt:"चेन तुलना ग्राफ़",mainAlt:"Base मेट्रिक ग्राफ़",hourlyThrough:"घंटे का डेटा तक",liveBlocks:"और लाइव ब्लॉक तक",
  estNote:"अनुमान: घंटे का कुल और गिने गए नए ब्लॉक। सरकारी अंतिम कुल से अलग हो सकता है।"},
 zh:{srcRpcName:"Base 公共 RPC",srcBrandName:"官方 Base 品牌素材",billionShort:"十亿"},
 ko:{srcRpcName:"Base 공개 RPC",srcBrandName:"공식 Base 브랜드 자산",billionShort:"10억"},
 es:{srcRpcName:"RPC público de Base",srcBrandName:"Recursos oficiales de marca Base",billionShort:"mil millones"},
 ja:{srcRpcName:"Base 公開 RPC",srcBrandName:"公式 Base ブランド素材",billionShort:"10億"},
 ar:{srcRpcName:"RPC العام لـ Base",srcBrandName:"أصول علامة Base الرسمية",billionShort:"مليار"},
 pt:{srcRpcName:"RPC público da Base",srcBrandName:"Recursos oficiais da marca Base",billionShort:"bi"},
 fr:{srcRpcName:"RPC public Base",srcBrandName:"Ressources officielles de marque Base",billionShort:"Md"}
};
for(const l of LANGS)Object.assign(EXTRA[l],EXTRA4[l]||{});
Object.assign(I18N.bn,{todayEstNote:"ঘণ্টার তথ্য আর নতুন ব্লক থেকে অনুমান। সরকারি মোট পরে আসে।",
 chartSub:"মেট্রিক আর পরিসর বেছে নাও। 2D আর 3D নিজে বদলাতে পারো।",mileSub:"পরের বিলিয়নের দিকে মোট Base লেনদেন।",
 postSub:"তোমার ভাষায় তৈরি লেখা। শুধু কপি — নিজে থেকে কিছু পোস্ট হবে না।",weeklySub:"শেষ 7 চূড়ান্ত দিন বনাম তার আগের 7 দিন।",
 srcGtp:"লেনদেন, সক্রিয় ঠিকানা, TVL, স্টেবলকয়েন, চেইন ফি, মধ্যমা লেনদেন খরচ, প্রতি সেকেন্ডে গ্যাস, অ্যাপ ফি, চেইন তুলনা (দৈনিক ও ঘণ্টার)।",
 footNote:"সংখ্যাগুলো তোমার ব্রাউজারে লাইভ আসে উপরের উৎস থেকে। তারিখগুলো তথ্যের তারিখ, UTC-তে।"});
Object.assign(I18N.hi,{liveLoading:"लाइव ब्लॉक और गैस आ रहा है…",heroSub:"आखिरी अंतिम दिन, साथ में आज अब तक लाइव।",
 todayEst:"आज अब तक · लाइव अनुमान",todayEstNote:"घंटे के डेटा और नए ब्लॉकों से अनुमान। सरकारी कुल बाद में आता है।",
 keySub:"कार्ड पर कुछ और न लिखा हो तो आखिरी अंतिम दिन।",chartSub:"मेट्रिक और सीमा चुनें। 2D और 3D बदल सकते हैं।",
 compH:"दैनिक लेनदेन बनाम अन्य चेन",mileSub:"अगले बिलियन की ओर कुल Base लेनदेन।",
 postSub:"आपकी भाषा में तैयार पाठ। सिर्फ कॉपी — अपने आप कुछ पोस्ट नहीं होगा।",weeklySub:"आखिरी 7 अंतिम दिन बनाम उससे पहले के 7 दिन।",
 srcGtp:"लेनदेन, सक्रिय पते, TVL, स्टेबलकॉइन, चेन फीस, मध्यम लेनदेन लागत, प्रति सेकंड गैस, ऐप फीस, चेन तुलना (दैनिक और घंटे का)।",
 footNote:"आंकड़े आपके ब्राउज़र में लाइव आते हैं। तारीखें डेटा की हैं, UTC में।"});
Object.assign(POST_I18N.bn,{story4:"সক্রিয় ঠিকানা, মধ্যমা লেনদেন খরচ মাত্র",story6:"আর স্টেবলকয়েন",story8:"শেষ 24 ঘণ্টায় অ্যাপ ফিতে শীর্ষে ছিল।"});
Object.assign(POST_I18N.hi,{story4:"सक्रिय पते और मध्यम लेनदेन लागत सिर्फ",story6:"और स्टेबलकॉइन",story8:"पिछले 24 घंटों में ऐप फीस में आगे रहा।"});

/* ---------- data loading: independent sections, timeout + retry ---------- */
async function fetchJSON(url,timeoutMs){
 const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),timeoutMs||9000);
 try{const r=await fetch(url,{signal:ctl.signal});if(!r.ok)throw new Error(url+" "+r.status);return await r.json()}
 finally{clearTimeout(timer)}
}
async function fetchRetry(url,tries){
 let err;for(let i=0;i<(tries||2);i++){try{return await fetchJSON(url)}catch(e){err=e;await new Promise(r=>setTimeout(r,600*(i+1)))}}
 throw err;
}
function gtp(chain,metric){return fetchRetry(`https://api.growthepie.xyz/v1/metrics/chains/${chain}/${metric}.json`)}
function parseSeries(j){
 const ts=(j.details&&j.details.timeseries)||{};
 const clean=a=>(a||[]).filter(d=>d&&isFinite(d[0])&&isFinite(d[1])).map(d=>({t:d[0],v:d[1]})).sort((x,y)=>x.t-y.t);
 return{daily:clean(ts.daily&&ts.daily.data),hourly:clean(ts.hourly&&ts.hourly.data)};
}
let loadSeq=0;
async function loadData(){
 const seq=++loadSeq;
 $("#status").textContent=T("loading");
 const jobs=[];
 const track=(key,promise,onOk)=>{
   jobs.push(promise.then(j=>{if(seq!==loadSeq)return;onOk(j);state.loaded[key]=true;delete state.errors[key];renderAll()})
     .catch(e=>{if(seq!==loadSeq)return;state.errors[key]=String(e&&e.message||e);renderAll()}));
 };
 for(const m of METRIC_KEYS)track("base:"+m,gtp("base",m),j=>{const p=parseSeries(j);state.series["base:"+m]=p.daily;state.hourly[m]=p.hourly;if(m==="txcount")seedLiveCounter()});
 for(const c of CHAINS.filter(c=>c.key!=="base"))track(c.key,gtp(c.key,"txcount"),j=>{const p=parseSeries(j);state.series[c.key+":txcount"]=p.daily;state.hourly[c.key+":txcount"]=p.hourly});
 track("feesApps",fetchRetry("https://api.llama.fi/overview/fees/base?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=false"),
   j=>{state.feesApps=j;state.appsCache={}});
 track("dex",fetchRetry("https://api.llama.fi/overview/dexs/base?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true"),
   j=>{state.dex=j});
 await Promise.allSettled(jobs);
 if(seq!==loadSeq)return;
 const failed=Object.keys(state.errors).length,ok=Object.keys(state.loaded).length;
 state.statusKey=!ok?"failed":failed?"partial":"loaded";state.statusTime=Date.now();
 renderStatus();
 renderAll();
}
function renderStatus(){if(!state.statusKey)return;const time=state.statusTime?new Date(state.statusTime).toLocaleTimeString(LOCALE[lang]||[],{hour:"numeric",minute:"2-digit"}):"";
 $("#status").textContent=state.statusKey==="loaded"?`${T("loaded")} · ${time}`:T(state.statusKey)}
function latest(metric,chain){const s=state.series[(chain||"base")+":"+metric]||[];return s[s.length-1]||null}
function prevOf(metric,chain){const s=state.series[(chain||"base")+":"+metric]||[];return s[s.length-2]||null}
let renderTimer=null;
function renderAll(){clearTimeout(renderTimer);renderTimer=setTimeout(()=>{renderHero();renderCards();drawMain();drawComp();renderApps();renderMilestone();renderPost();renderWeekly();drawPoster()},60)}
/* ---------- hero + live counter (monotonic, no double count) ---------- */
function utcDayStart(now){return Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate())}
function persistLive(){if(state.liveValue!=null)store.set("bd-live-hwm",JSON.stringify({day:state.liveDay,value:Math.floor(state.liveValue),block:state.lastBlock}))}
function storedLive(dayKey){
 try{const o=JSON.parse(store.get("bd-live-hwm")||"null");if(o&&o.day===dayKey&&isFinite(o.value))return o.value}catch(e){}
 for(const k of["bd-live-value","bd-liveCounter","bd-today-estimate"]){
  const raw=store.get(k);if(!raw)continue;
  try{const o=JSON.parse(raw);if(o&&isFinite(o.value)&&(o.day==null||o.day===dayKey))return o.value}catch(e){}
  const n=Number(raw);if(isFinite(n)&&n>0)return n;
 }
 return null;
}
function seedLiveCounter(){
 const now=new Date(),start=utcDayStart(now),dayKey=start;
 if(state.liveDay!==dayKey){state.liveDay=dayKey;state.liveValue=storedLive(dayKey)}
 const hrs=(state.hourly.txcount||[]).filter(d=>d.t>=start&&d.t<start+86400000);
 if(!hrs.length)return;
 const sum=hrs.reduce((a,d)=>a+d.v,0);
 const lastHourEnd=hrs[hrs.length-1].t+3600000;
 state.hourlySum=sum;state.liveAsOf=lastHourEnd;
 const recent=hrs.slice(-3);const ratePerMs=recent.length?recent.reduce((a,d)=>a+d.v,0)/(recent.length*3600000):0;
 state.hourlyRatePerMs=ratePerMs;
 const gapMs=Math.max(0,Date.now()-lastHourEnd);
 const candidate=sum+ratePerMs*gapMs;
 const stored=storedLive(dayKey);
 const best=Math.max(candidate,stored||0,state.liveValue||0);
 state.liveValue=best;persistLive();
 updateLiveCounter(lastHourEnd);
}
let liveAnim=null,liveShown=null;
function updateLiveCounter(asOf){
 if(state.liveValue!=null){
  const target=state.liveValue;
  if(liveShown==null||target<liveShown){liveShown=target;$("#heroLive").textContent=fmtInt(target)}
  else if(target>liveShown&&!liveAnim){
   const step=()=>{const diff=target-liveShown;
    if(diff<=1){liveShown=target;liveAnim=null;$("#heroLive").textContent=fmtInt(target);return}
    liveShown+=Math.max(1,diff/28);$("#heroLive").textContent=fmtInt(liveShown);
    liveAnim=setTimeout(step,90)};
   liveAnim=setTimeout(step,90);
  }
  persistLive();
 }
 const note=$("#heroLiveNote");
 if(note){const through=state.liveAsOf||asOf;
  note.textContent=`${T("estNote")} ${T("utcDay")} · ${through?T("hourlyThrough")+" "+fmtTimeUTC(through):""}${state.lastBlock?" · "+T("liveBlocks")+" #"+state.lastBlock.toLocaleString("en-US"):""}.`;}
}
function renderHero(){
 const last=latest("txcount"),prev=prevOf("txcount");
 if(last){$("#heroFinalLabel").textContent=`${T("txWord")} · ${fmtDate(last.t)} · ${T("final")}`;
  $("#heroFinal").textContent=fmtInt(last.v);
  $("#heroDelta").innerHTML=deltaHTML(pct(last.v,prev&&prev.v));}
 else if(state.errors["base:txcount"]){$("#heroFinal").textContent="—";$("#heroDelta").textContent=T("sectionError")}
 seedLiveCounter();
}
function card(label,val,p,when){return `<div class="metric"><div class="label">${esc(label)}</div><div class="val">${esc(val)}</div><div>${deltaHTML(p)}</div><div class="when">${esc(when||"")}</div></div>`}
function renderCards(){
 const out=[];
 const add=(metric,label)=>{const l=latest(metric),p=prevOf(metric);
   if(l)out.push(card(label,metricFmt(metric,l.v),pct(l.v,p&&p.v),`${fmtDate(l.t)} · ${T("final")}`));
   else if(state.errors["base:"+metric])out.push(card(label,"—",null,T("sectionError")))};
 add("txcount",T("dailyTx"));add("daa",metricLabel("daa"));add("tvl",metricLabel("tvl"));
 add("stables_mcap",metricLabel("stables_mcap"));add("fees",metricLabel("fees"));add("app_revenue",metricLabel("app_revenue"));
 if(state.dex&&isFinite(state.dex.total24h))out.push(card(`${T("dexVol")} (24h)`,fmtUSD(state.dex.total24h),state.dex.change_1d,`DefiLlama · ${T("last24h")}`));
 else if(state.errors.dex)out.push(card(`${T("dexVol")} (24h)`,"—",null,T("sectionError")));
 add("txcosts",metricLabel("txcosts"));add("throughput",metricLabel("throughput"));
 $("#metricCards").innerHTML=out.join("")||`<p>${esc(T("loading"))}</p>`;
}
/* ---------- charts ---------- */
function rangeData(daily,hourly,range){
 if(range==="today"){
   const start=utcDayStart(new Date());
   return{pts:(hourly||[]).filter(d=>d.t>=start&&d.t<start+86400000),hourly:true};
 }
 const days=parseInt(range,10);
 return{pts:(daily||[]).slice(-days),hourly:false};
}
function setupCanvas(cv){
 const r=cv.parentElement.getBoundingClientRect();const dpr=Math.min(window.devicePixelRatio||1,2);
 const nw=Math.max(1,Math.round(r.width*dpr)),nh=Math.max(1,Math.round(r.height*dpr));
 if(cv.width!==nw||cv.height!==nh){cv.width=nw;cv.height=nh}
 const ctx=cv.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);return{ctx,w:r.width,h:r.height};
}
function axisFmt(v){if(!isFinite(v))return"—";const a=Math.abs(v);
 if(a>=1e9)return(v/1e9).toFixed(1)+"B";if(a>=1e6)return(v/1e6).toFixed(1)+"M";
 if(a>=1e3)return(v/1e3).toFixed(0)+"K";if(a>0&&a<1)return v.toFixed(4);
 return Math.round(v).toLocaleString("en-US")}
function clearChartHandlers(cv,tip){
 cv.onpointermove=cv.onpointerleave=cv.onpointerdown=cv.onpointerup=cv.onpointercancel=null;
 cv.onwheel=cv.ontouchmove=cv.ontouchend=cv.onclick=null;
 if(tip)tip.style.display="none";
}
function draw2D(cv,tip,seriesList,fmt,zeroBase){
 clearChartHandlers(cv,tip);cv.classList.remove("is-3d");
 const{ctx,w,h}=setupCanvas(cv);const dark=theme==="dark";
 ctx.clearRect(0,0,w,h);ctx.fillStyle=dark?"#000":"#fff";ctx.fillRect(0,0,w,h);
 const all=seriesList.flatMap(s=>s.pts);
 ctx.font="12px Inter, system-ui, sans-serif";
 if(!all.length){ctx.fillStyle=dark?"#fff":"#000";ctx.fillText(T("noRangeData"),24,44);return}
 let min=Math.min(...all.map(d=>d.v)),max=Math.max(...all.map(d=>d.v));
 if(zeroBase){min=Math.min(0,min);max+=(max-min)*0.07||1}
 else{const pad=(max-min)*0.08||Math.abs(max)*0.05||1;min-=pad;max+=pad*1.8}
 if(min===max){min*=0.9;max*=1.1}
 const padL=70,padR=20,padT=36,padB=44;
 const t0=Math.min(...all.map(d=>d.t)),t1=Math.max(...all.map(d=>d.t));
 const X=t=>padL+(t-t0)/((t1-t0)||1)*(w-padL-padR);
 const Y=v=>padT+(max-v)/(max-min)*(h-padT-padB);
 ctx.strokeStyle=dark?"#fff":"#000";ctx.globalAlpha=.25;ctx.fillStyle=dark?"#fff":"#000";
 for(let i=0;i<=4;i++){const v=min+(max-min)*i/4,y=Y(v);
  ctx.beginPath();ctx.moveTo(padL,y);ctx.lineTo(w-padR,y);ctx.stroke();
  ctx.globalAlpha=1;ctx.fillText(axisFmt(v),8,y+4);ctx.globalAlpha=.25}
 ctx.globalAlpha=1;
 const ticks=5;
 const hourlyAxis=(t1-t0)<=36*3600000;
 for(let i=0;i<ticks;i++){const t=t0+(t1-t0)*i/(ticks-1);const label=hourlyAxis?fmtTimeUTC(t):fmtDate(t);
  const x=X(t);ctx.fillText(label,Math.max(padL,Math.min(x-ctx.measureText(label).width/2,w-padR-ctx.measureText(label).width)),h-14)}
 for(const s of seriesList){if(!s.pts.length)continue;
  if(seriesList.length===1){ctx.beginPath();
   s.pts.forEach((d,i)=>i?ctx.lineTo(X(d.t),Y(d.v)):ctx.moveTo(X(d.t),Y(d.v)));
   ctx.lineTo(X(s.pts[s.pts.length-1].t),Y(Math.max(min,0)));ctx.lineTo(X(s.pts[0].t),Y(Math.max(min,0)));ctx.closePath();
   ctx.fillStyle="rgba(0,82,255,.16)";ctx.fill()}
  ctx.beginPath();s.pts.forEach((d,i)=>i?ctx.lineTo(X(d.t),Y(d.v)):ctx.moveTo(X(d.t),Y(d.v)));
  ctx.strokeStyle=s.color;ctx.lineWidth=s.color===BLUE?3:2;ctx.stroke();
  const last=s.pts[s.pts.length-1];ctx.fillStyle=s.color;
  ctx.beginPath();ctx.arc(X(last.t),Y(last.v),4,0,7);ctx.fill();
 }
 const showTip=e=>{
  const r=cv.getBoundingClientRect();
  const mx=(e.touches?e.touches[0].clientX:e.clientX)-r.left;
  const my=(e.touches?e.touches[0].clientY:e.clientY)-r.top;
  let best=null;
  for(const s of seriesList)for(const d of s.pts){
   const dx=X(d.t)-mx,dy=Y(d.v)-my,dist=dx*dx+dy*dy;
   if(!best||dist<best.dist)best={dist,d,s};
  }
  if(best){tip.style.display="block";
   tip.style.left=Math.max(6,Math.min(mx+14,w-220))+"px";
   tip.style.top=Math.max(6,Math.min(my-10,h-60))+"px";
   const when=best.d.t%86400000===0?fmtDate(best.d.t):fmtDate(best.d.t)+" "+fmtTimeUTC(best.d.t);
   tip.textContent=`${best.s.name} · ${when} · ${fmt(best.d.v)}`;}
 };
 cv.onpointermove=e=>{if(e.pointerType==="mouse")showTip(e)};
 cv.onpointerdown=showTip;
 cv.onpointerleave=()=>tip.style.display="none";
}
/* 3D mountains: lane 0 = front (smallest), last lane = back (Base, tallest).
   Back lanes are drawn first and sit higher on screen, so nothing hides them. */
function draw3D(cv,tip,seriesList,fmt,view){
 clearChartHandlers(cv,tip);cv.classList.add("is-3d");
 const{ctx,w,h}=setupCanvas(cv);ctx.fillStyle="#000";ctx.fillRect(0,0,w,h);
 const all=seriesList.flatMap(s=>s.pts);
 ctx.font="12px Inter, system-ui, sans-serif";
 if(!all.length){ctx.fillStyle="#fff";ctx.fillText(T("noRangeData"),24,44);return}
 const max=Math.max(...all.map(d=>d.v))||1;
 const t0=Math.min(...all.map(d=>d.t)),t1=Math.max(...all.map(d=>d.t));
 const lanes=seriesList.length;
 const plotW=w*0.80*view.zoom,cx=w/2;
 const laneGap=lanes>1?Math.min(30,h*0.055):0;
 /* Fit at the default view: front-lane bottom above the x labels, back-lane
    peak below the hint. Offset = lane depth + yaw x-term at default yaw. */
 const depthOff=((lanes-1)/2)*laneGap*Math.cos(.35)+0.4*w*0.18*Math.sin(.35);
 const baseY=h-44-depthOff;
 const plotH=Math.max(80,Math.min(h*0.58,(baseY-58-depthOff)/0.8525))*view.zoom;
 const proj=(x,y,lane)=>{
  const lx=(x-.5)*plotW;
  const depth=(lane-(lanes-1)/2)*laneGap;
  const cy=Math.cos(view.yaw),sy=Math.sin(view.yaw);
  const rx=lx*cy-depth*2.2*sy;
  const rz=lx*sy*0.18+depth*cy;
  const pitchScale=0.55+view.pitch*0.55;
  return{sx:cx+rx,sy:baseY-y*plotH*pitchScale-rz,depth:rz};
 };
 ctx.strokeStyle="rgba(0,82,255,.55)";ctx.lineWidth=1;
 for(let i=0;i<=10;i++){
  let a=proj(i/10,0,-0.7),b=proj(i/10,0,lanes-0.3);
  ctx.beginPath();ctx.moveTo(a.sx,a.sy);ctx.lineTo(b.sx,b.sy);ctx.stroke();
  a=proj(0,0,-0.7+i*(lanes+0.4)/10);b=proj(1,0,-0.7+i*(lanes+0.4)/10);
  ctx.beginPath();ctx.moveTo(a.sx,a.sy);ctx.lineTo(b.sx,b.sy);ctx.stroke();
 }
 /* Y scale drawn in the BACK plane (last lane = Base in comparison, the only
    lane in the main chart): gridlines use the same height mapping as the
    shapes, labels sit left with backing. Front lanes are depth-offset, so
    their exact latest values stay in their series labels at their dots. */
 ctx.font="11px Inter, system-ui, sans-serif";
 for(let gi=0;gi<=4;gi++){const frac=gi/4;
  const ga=proj(0,frac,lanes-1),gb=proj(1,frac,lanes-1);
  ctx.strokeStyle=gi===0?"rgba(255,255,255,.45)":"rgba(255,255,255,.22)";
  ctx.setLineDash(gi===0?[]:[5,5]);
  ctx.beginPath();ctx.moveTo(ga.sx,ga.sy);ctx.lineTo(gb.sx,gb.sy);ctx.stroke();
  ctx.setLineDash([]);
  const gl=axisFmt(max*frac),gw=ctx.measureText(gl).width;
  const gx=Math.max(8,ga.sx-gw-10);
  ctx.fillStyle="rgba(0,0,0,.85)";ctx.fillRect(gx-4,ga.sy-9,gw+8,17);
  ctx.fillStyle="#fff";ctx.fillText(gl,gx,ga.sy+4);
 }
 ctx.font="12px Inter, system-ui, sans-serif";
 const order=seriesList.map((s,i)=>({s,i,depth:proj(.5,0,i).depth})).sort((a,b)=>b.depth-a.depth);
 const labels=[];
 for(const{s,i}of order){if(!s.pts.length)continue;
  ctx.beginPath();
  s.pts.forEach((d,j)=>{const p=proj((d.t-t0)/((t1-t0)||1),d.v/max,i);j?ctx.lineTo(p.sx,p.sy):ctx.moveTo(p.sx,p.sy)});
  const last=s.pts[s.pts.length-1],first=s.pts[0];
  let p=proj((last.t-t0)/((t1-t0)||1),0,i);ctx.lineTo(p.sx,p.sy);
  p=proj((first.t-t0)/((t1-t0)||1),0,i);ctx.lineTo(p.sx,p.sy);ctx.closePath();
  ctx.globalAlpha=.88;ctx.fillStyle=s.color;ctx.fill();ctx.globalAlpha=1;
  ctx.strokeStyle="#fff";ctx.lineWidth=1.4;ctx.beginPath();
  s.pts.forEach((d,j)=>{const q=proj((d.t-t0)/((t1-t0)||1),d.v/max,i);j?ctx.lineTo(q.sx,q.sy):ctx.moveTo(q.sx,q.sy)});ctx.stroke();
  const lp=proj((last.t-t0)/((t1-t0)||1),last.v/max,i);
  ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(lp.sx,lp.sy,4,0,7);ctx.fill();
  ctx.fillStyle=s.color;ctx.beginPath();ctx.arc(lp.sx,lp.sy,2.6,0,7);ctx.fill();
  labels.push({text:`${s.name} ${fmt(last.v)}`,x:lp.sx,y:lp.sy-12,color:s.color});
 }
 labels.sort((a,b)=>a.y-b.y);
 ctx.font="bold 13px Inter, system-ui, sans-serif";
 let lastY=58;
 for(const lb of labels){lb.y=Math.max(lastY,lb.y);lastY=lb.y+19}
 for(let i=labels.length-1;i>=0;i--){labels[i].y=Math.min(labels[i].y,h-56-(labels.length-1-i)*19)}
 for(const lb of labels){
  const tw=ctx.measureText(lb.text).width;
  const x=Math.max(8,Math.min(lb.x-tw/2,w-tw-8));
  ctx.fillStyle="rgba(0,0,0,.85)";ctx.fillRect(x-5,lb.y-14,tw+10,19);
  ctx.strokeStyle=lb.color;ctx.strokeRect(x-5,lb.y-14,tw+10,19);
  ctx.fillStyle="#fff";ctx.fillText(lb.text,x,lb.y);
 }
 ctx.font="12px Inter, system-ui, sans-serif";ctx.fillStyle="#fff";
 const hourly3d=(t1-t0)<=36*3600000;
 const x0=hourly3d?fmtTimeUTC(t0):fmtDate(t0),x1=hourly3d?fmtTimeUTC(t1):fmtDate(t1);
 ctx.fillStyle="rgba(0,0,0,.78)";ctx.fillRect(10,h-28,ctx.measureText(x0).width+10,18);
 ctx.fillRect(w-20-ctx.measureText(x1).width,h-28,ctx.measureText(x1).width+10,18);
 ctx.fillStyle="#fff";ctx.fillText(x0,15,h-14);
 ctx.fillText(x1,w-15-ctx.measureText(x1).width,h-14);
 ctx.fillStyle="rgba(0,0,0,.85)";ctx.fillRect(10,10,ctx.measureText(T("dragHint")).width+14,22);
 ctx.fillStyle="#fff";ctx.fillText(T("dragHint"),17,25);
}
function attach3DControls(cv,view,redraw,key){
 const c=chartController(key||cv.id,cv,view,redraw);
 const begin=e=>{clearTimeout(c.timer);c.timer=0;c.releasedAt=null;c.resetting=false;c.vel={yaw:0,pitch:0,zoom:0}};
 cv.onpointerdown=e=>{
  if(e.pointerType==="mouse"&&e.button!==0)return;
  e.preventDefault();begin(e);
  c.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  c.last={x:e.clientX,y:e.clientY,t:performance.now()};
  if(c.pointers.size===2){const[a,b]=[...c.pointers.values()];c.pinchDist=Math.hypot(a.x-b.x,a.y-b.y)}
  try{cv.setPointerCapture(e.pointerId)}catch(_){}
  startChartLoop(c);
 };
 cv.onpointermove=e=>{
  if(!c.pointers.has(e.pointerId))return;
  e.preventDefault();
  const prev=c.pointers.get(e.pointerId);
  c.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(c.pointers.size>=2){
   const[a,b]=[...c.pointers.values()];
   const d=Math.hypot(a.x-b.x,a.y-b.y);
   if(c.pinchDist>0&&d>0)c.target.zoom=clampChartZoom(c.target.zoom*d/c.pinchDist);
   c.pinchDist=d;c.last={x:e.clientX,y:e.clientY,t:performance.now()};
  }else if(c.last){
   const dx=e.clientX-c.last.x,dy=e.clientY-c.last.y;
   const now=performance.now(),dt=Math.max(8,now-c.last.t)/1000;
   c.target.yaw=clampNum(c.target.yaw+dx*.0055,-1.1,1.1);
   c.target.pitch=clampNum(c.target.pitch+dy*.0042,.15,1.25);
   c.vel.yaw=clampNum(c.vel.yaw*.55+(dx*.0055/dt)*.45,-2.4,2.4);
   c.vel.pitch=clampNum(c.vel.pitch*.55+(dy*.0042/dt)*.45,-1.8,1.8);
   c.last={x:e.clientX,y:e.clientY,t:now};
  }
  startChartLoop(c);
 };
 const end=e=>{
  if(!c.pointers.has(e.pointerId))return;
  c.pointers.delete(e.pointerId);c.pinchDist=0;
  if(c.pointers.size===1){const[a]=[...c.pointers.values()];c.last={x:a.x,y:a.y,t:performance.now()};c.vel={yaw:0,pitch:0,zoom:0}}
  else if(c.pointers.size===0){c.last=null;scheduleChartAutoReset(c)}
  startChartLoop(c);
 };
 cv.onpointerup=end;cv.onpointercancel=end;
 cv.onwheel=e=>{e.preventDefault();begin(e);
  c.target.zoom=clampChartZoom(c.target.zoom*Math.exp(-e.deltaY*.0016));
  startChartLoop(c);scheduleChartAutoReset(c)};
 cv.ontouchmove=null;cv.ontouchend=null;
}
function rangeNote(range,pts,hourly){
 if(range==="today"){
  const last=pts[pts.length-1];
  return `${T("todayNote")} ${last?fmtTimeUTC(last.t+3600000):"—"}.`;
 }
 return `${range.replace("d","")} ${T("lastDays")} ${pts.length?fmtDate(pts[pts.length-1].t):"—"}.`;
}
let mainDrawSeq=0,posterSeq=0;
function drawMain(){
 const seq=++mainDrawSeq;const m=state.metric;
 const daily=state.series["base:"+m]||[],hourly=state.hourly[m]||[];
 let{pts,hourly:isHourly}=rangeData(daily,hourly,state.mainRange);
 let note="";
 if(state.mainRange==="today"&&DAILY_ONLY[m]){
  pts=daily.slice(-1);
  note=`${metricLabel(m)} ${T("dailyOnlyNote")} (${pts[0]?fmtDate(pts[0].t):"—"})`;
 }else note=rangeNote(state.mainRange,pts,isHourly);
 const zeroBase=!["tvl","stables_mcap","txcosts"].includes(m);
 if(!zeroBase&&pts.length)note+=` ${T("axisFrom")} ${axisFmt(Math.min(...pts.map(d=>d.v)))}.`;
 if(state.errors["base:"+m]&&!pts.length)note=T("sectionError");
 $("#mainNote").textContent=note;
 $("#mainReset").hidden=state.mainMode!=="3d";
 $("#mainCanvas").setAttribute("aria-label",`${T("mainAlt")}: ${metricLabel(m)} ${state.mainRange} ${state.mainMode.toUpperCase()}`);
 if(seq!==mainDrawSeq||m!==state.metric)return;
 const sel=$("#metricSel");if(sel&&sel.value!==m)sel.value=m;
 const list=[{name:metricLabel(m),color:BLUE,pts}];
 chartPaint.main={list,fmt:v=>metricFmt(m,v),zeroBase};
 paintChart("main");
}
function drawComp(){
 const built=CHAINS.map(c=>{
  const daily=state.series[c.key+":txcount"]||[];
  const hourly=c.key==="base"?(state.hourly.txcount||[]):(state.hourly[c.key+":txcount"]||[]);
  const{pts}=rangeData(daily,hourly,state.compRange);
  return{...c,pts,last:pts.length?pts[pts.length-1].v:0};
 });
 const others=built.filter(c=>c.key!=="base").sort((a,b)=>a.last-b.last);
 const base=built.find(c=>c.key==="base");
 const ordered=[...others,base];
 $("#compLegend").innerHTML=ordered.map(c=>`<span><i style="background:${c.color}"></i>${esc(c.name)}</span>`).join("");
 const anyPts=ordered.flatMap(c=>c.pts);
 $("#compNote").textContent=anyPts.length?rangeNote(state.compRange,base.pts.length?base.pts:anyPts,false):T("sectionError");
 $("#compReset").hidden=state.compMode!=="3d";
 $("#compCanvas").setAttribute("aria-label",`${T("compAlt")} ${state.compRange} ${state.compMode.toUpperCase()}`);
 chartPaint.comp={list:ordered,fmt:v=>fmtInt(v),zeroBase:true};
 paintChart("comp");
}
/* ---------- apps ---------- */
function appLogo(r){return safeUrl(r.logo||"")}
function logoHTML(r){
 const src=appLogo(r);
 if(src)return`<img src="${esc(src)}" alt="${esc(r.name||"")}" data-app="${esc(r.name||"")}" loading="lazy" data-fallback="${esc((r.name||"?").slice(0,1).toUpperCase())}">`;
 return`<span aria-hidden="true">${esc((r.name||"?").slice(0,1).toUpperCase())}</span>`;
}
function wireLogoFallbacks(root){
 root.querySelectorAll("img[data-fallback]").forEach(img=>{
  img.onerror=()=>{const s=document.createElement("span");s.textContent=img.dataset.fallback;s.setAttribute("aria-hidden","true");img.replaceWith(s)};
 });
}
function appsForPeriod(period){
 if(!state.feesApps||!Array.isArray(state.feesApps.protocols))return[];
 state.appsCache=state.appsCache||{};
 if(state.appsCache[period])return state.appsCache[period];
 let rows,windowLabel="";
 if(period==="15d"){
  const bd=(state.feesApps.totalDataChartBreakdown||[]).filter(e=>Array.isArray(e)&&e[1]);
  const now=Date.now();
  const complete=bd.filter(e=>e[0]*1000<utcDayStart(new Date(now)));
  const curEntries=complete.slice(-15),prevEntries=complete.slice(-30,-15);
  const sumRange=arr=>{const m={};for(const e of arr)for(const[k,v]of Object.entries(e[1]))if(isFinite(v))m[k]=(m[k]||0)+v;return m};
  const cur=sumRange(curEntries),prev=sumRange(prevEntries);
  const byName={};for(const p of state.feesApps.protocols)byName[p.displayName||p.name]=p;
  rows=Object.entries(cur).filter(([name,v])=>v>0&&!isBaseProtocol(name)).map(([name,v])=>{const p=byName[name]||{};
   return{name,logo:p.logo||"",fees:v,change:prev[name]>0?pct(v,prev[name]):null}});
  if(curEntries.length)windowLabel=`${fmtDate(curEntries[0][0]*1000)} – ${fmtDate(curEntries[curEntries.length-1][0]*1000)}`;
 }else{
  const key={"1d":"total24h","7d":"total7d","30d":"total30d"}[period];
  const chKey={"1d":"change_1d","7d":"change_7dover7d","30d":null}[period];
  rows=state.feesApps.protocols.filter(p=>(p[key]||0)>0&&!isBaseProtocol(p.displayName||p.name)).map(p=>({
   name:p.displayName||p.name,logo:p.logo||"",fees:p[key],change:chKey&&isFinite(p[chKey])?p[chKey]:null}));
  windowLabel=period==="1d"?T("last24h"):`${T("asOf")} ${fmtDate(Date.now())}`;
 }
 rows.sort((a,b)=>b.fees-a.fees);
 const total=rows.reduce((a,r)=>a+r.fees,0);
 rows.forEach((r,i)=>{r.rank=i+1;r.share=total?r.fees/total*100:0;r.windowLabel=windowLabel});
 state.appsCache[period]=rows;
 return rows;
}
function renderApps(){
 const rows=appsForPeriod(state.mapPeriod);
 const q=($("#appSearch").value||"").trim().toLowerCase();
 const matches=q?rows.filter(r=>r.name.toLowerCase().includes(q)):rows;
 $("#appsSub").textContent=T("circleNote");
 if(state.errors.feesApps&&!rows.length)$("#appsCount").textContent=T("appsError");
 else if(!rows.length)$("#appsCount").textContent=T("appsLoading");
 else if(q&&!matches.length)$("#appsCount").textContent=`${T("searchNoResults")} “${$("#appSearch").value.trim()}”. ${rows.length} ${T("appsCount")} · ${state.mapPeriod}.`;
 else{const wl=rows[0].windowLabel&&!rows[0].windowLabel.includes(state.mapPeriod)?rows[0].windowLabel:"";
  $("#appsCount").textContent=`${rows.length} ${T("appsCount")} · ${state.mapPeriod}${wl?" · "+wl:""}${q?` · ${matches.length} / ${rows.length}`:""}. ${T("periodExplain")}`;}
 const plane=$("#orbitPlane");plane.innerHTML="";
 const box=plane.parentElement;
 const sizeW=box.clientWidth||800,sizeH=box.clientHeight||sizeW;
 const unit=Math.min(sizeW,sizeH),cx0=sizeW/2,cy0=sizeH/2;
 const scale=Math.max(.42,Math.min(1,unit/920));
 const labelScale=scale*(state.mapMode==="3d"?1.25:1);
 const rings=[8,16,28,44,70,110,180,400];
 let idx=0,maxRadiusPct=0;
 const maxFees=rows[0]?rows[0].fees:1;
 rings.forEach((cap,ri)=>{
  const inRing=rows.slice(idx,idx+cap);if(!inRing.length)return;
  const radiusPct=ORBIT_INNER_RADIUS_PCT+ri*5.15;
  maxRadiusPct=Math.max(maxRadiusPct,radiusPct);
  const radiusPx=radiusPct/100*unit;
  const ring=document.createElement("div");ring.className="ring";
  ring.style.cssText=`left:${cx0}px;top:${cy0}px;width:${radiusPx*2}px;height:${radiusPx*2}px`;
  plane.appendChild(ring);
  const circumference=2*Math.PI*radiusPx;
  const maxBySpace=circumference/Math.max(inRing.length,1)*0.94;
  inRing.forEach((r,j)=>{
   const ang=(j/inRing.length)*Math.PI*2-Math.PI/2+ri*.35;
   const x=cx0+Math.cos(ang)*radiusPx,y=cy0+Math.sin(ang)*radiusPx;
   let d=(16+52*Math.sqrt(r.fees/maxFees))*scale;
   if(ri>=3)d=Math.min(d,34*scale+8);if(ri>=5)d=Math.min(d,26*scale+6);
   d=Math.max(7,Math.min(d,maxBySpace,64));
   const cx=Math.max(d/2,Math.min(sizeW-d/2,x)),cy=Math.max(d/2,Math.min(sizeH-d/2,y));
   const b=document.createElement("button");b.type="button";
   b.className="app-dot"+(q?(r.name.toLowerCase().includes(q)?" match":" dim"):"");
   b.style.cssText=`left:${cx}px;top:${cy}px;width:${d}px;height:${d}px;z-index:${100-ri};font-size:${Math.max(10,d*.42)}px`;
   b.title=`${r.rank}. ${r.name}`;b.dataset.name=r.name;
   b.setAttribute("aria-label",`${r.rank}. ${r.name}, ${fmtUSD(r.fees)} ${T("feesWord")}`);
   b.innerHTML=logoHTML(r);
   b.onclick=()=>showAppDetail(r.name,state.mapPeriod);
   plane.appendChild(b);
   if(r.rank<=60){
    /* Rank badge on the dot's top-right corner, away from the name below. */
    const s=document.createElement("span");s.className="app-rank";s.textContent=r.rank;
    s.style.cssText=`left:${cx+d*0.36}px;top:${cy-d*0.36}px;z-index:${300-ri};font-size:${Math.max(9,11*labelScale)}px`;
    plane.appendChild(s);
   }
   if(r.rank<=8||(state.mapZoom>=1.6&&r.rank<=24)){
    /* Name always below its dot (solid backing, above badges/dots), so a
       badge can never sit on the text in 2D or 3D. */
    const s=document.createElement("span");s.className="app-name";s.textContent=r.name;
    const lx=Math.max(98,Math.min(sizeW-98,cx+(cx-cx0)*0.10));
    s.dataset.lx=lx;s.dataset.ly=cy+d/2+4;
    s.style.cssText=`left:${lx}px;top:${cy+d/2+4}px;z-index:${320-ri};font-size:${Math.max(10,11*labelScale)}px`;
    plane.appendChild(s);
   }
  });
  idx+=cap;
 });
 /* Orbit extent (diameter as a fraction of the panel's short side) so the
    transform can fill the panel in every period, however many rings. */
 state.orbitExtent=maxRadiusPct?maxRadiusPct*2/100:0.97;
 wireLogoFallbacks(plane);
 const nameEls=[...plane.querySelectorAll(".app-name")].sort((a,b)=>a.dataset.ly-b.dataset.ly);
 for(let i=1;i<nameEls.length;i++){
  const a=nameEls[i-1],b=nameEls[i];
  if(Math.abs(a.dataset.lx-b.dataset.lx)<150&&Math.abs(a.dataset.ly-b.dataset.ly)<22){
   b.dataset.ly=+a.dataset.ly+22;b.style.top=b.dataset.ly+"px";
  }
 }
 applyMapTransform();
 renderTop10();renderAllApps(rows);
 if(state.selectedApp)showAppDetail(state.selectedApp,state.mapPeriod,true);
}
function applyMapTransform(){
 const plane=$("#orbitPlane"),box=plane.parentElement;
 const W=box.clientWidth||800,H=box.clientHeight||W,unit=Math.min(W,H);
 const extentPx=(state.orbitExtent||0.97)*unit;
 /* Fit the actual ring extent to the panel: 1d has fewer rings than 30d,
    so a fixed scale left 1d low with empty top. 3D also divides by the
    tilt foreshortening so the ellipse fills the height, capped by width. */
 let fit;
 if(state.mapMode==="3d"){
  const tilt=(30+state.view3d.map.pitch*18)*Math.PI/180;
  fit=Math.min(0.94*H/(extentPx*Math.cos(tilt)),0.97*W/extentPx,1.9);
  plane.style.transform=`translate(${state.mapPan.x}px,${state.mapPan.y}px) rotateX(${30+state.view3d.map.pitch*18}deg) rotateZ(${state.view3d.map.yaw*28}deg) scale(${fit*state.mapZoom})`;
 }else{
  fit=Math.min(0.97*W/extentPx,0.97*H/extentPx,1.9);
  plane.style.transform=`translate(${state.mapPan.x}px,${state.mapPan.y}px) scale(${fit*state.mapZoom})`;
 }
 /* Centre Base logo tracks the rings' centre (panel centre + pan) in the
    same frame, upright and square: it is an overlay outside the tilted
    plane, positioned by transform only. Base box is 56px in CSS, so
    scale = wanted size / 56, applied before the -50% centring shift. */
 const centre=$("#orbitCentre");
 if(centre){
  const c=orbitCentreLogo(W,H,state.mapPan.x,state.mapPan.y,
   ORBIT_INNER_RADIUS_PCT/100*unit,fit*state.mapZoom);
  centre.style.left="0px";centre.style.top="0px";
  centre.style.transform=`translate3d(${c.x}px,${c.y}px,0) scale(${c.size/56}) translate(-50%,-50%)`;
 }
}

/* Orbit motion: same target+ease model as the 3D charts. Zoom (buttons,
   wheel, pinch) and pan/rotate animate through applyMapTransform only —
   the app DOM is not rebuilt per frame. */
let orbitMotion=null;
function ensureOrbitMotion(){
 if(!orbitMotion)orbitMotion={
  target:{zoom:state.mapZoom,panX:state.mapPan.x,panY:state.mapPan.y,
   yaw:state.view3d.map.yaw,pitch:state.view3d.map.pitch},
  vel:{panX:0,panY:0,yaw:0,pitch:0},pointers:new Map(),last:null,pinchDist:0,
  raf:0,lastTs:0,timer:0,resetting:false,releasedAt:null,suppressClickUntil:0,
  labelZoomed:state.mapZoom>=1.6,moved:0};
 return orbitMotion;
}
function clampOrbitTarget(m){
 m.target.zoom=clampOrbitZoom(m.target.zoom);
 m.target.yaw=clampNum(m.target.yaw,-1,1);
 m.target.pitch=clampNum(m.target.pitch,0,1.3);
 const box=$("#orbit"),W=box?box.clientWidth||800:800,H=box?box.clientHeight||W:W;
 const maxX=Math.max(90,(m.target.zoom-.7)*W*.48),maxY=Math.max(90,(m.target.zoom-.7)*H*.48);
 m.target.panX=clampNum(m.target.panX,-maxX,maxX);
 m.target.panY=clampNum(m.target.panY,-maxY,maxY);
}
function cancelOrbitMotion(){const m=ensureOrbitMotion();
 clearTimeout(m.timer);m.timer=0;m.releasedAt=null;m.resetting=false;
 if(m.raf)cancelAnimationFrame(m.raf);m.raf=0;m.lastTs=0;m.pointers.clear();m.pinchDist=0;
 m.target={zoom:state.mapZoom,panX:state.mapPan.x,panY:state.mapPan.y,
  yaw:state.view3d.map.yaw,pitch:state.view3d.map.pitch};
 m.vel={panX:0,panY:0,yaw:0,pitch:0};}
function scheduleOrbitAutoReset(){
 const m=ensureOrbitMotion();clearTimeout(m.timer);m.releasedAt=Date.now();
 if(state.mapMode!=="3d")return;
 m.timer=setTimeout(()=>{m.timer=0;
  if(state.mapMode==="3d"&&m.pointers.size===0&&autoResetDue(m.releasedAt,Date.now())){
   m.resetting=true;m.target={...MAP_VIEW_DEFAULT};m.vel={panX:0,panY:0,yaw:0,pitch:0};
   startOrbitLoop()}},AUTO_RESET_MS);
}
function startOrbitLoop(){const m=ensureOrbitMotion();if(m.raf)return;m.lastTs=0;
 m.raf=requestAnimationFrame(ts=>orbitTick(ts))}
function orbitTick(ts){
 const m=ensureOrbitMotion();m.raf=0;
 const dt=m.lastTs?Math.min(50,ts-m.lastTs):16;m.lastTs=ts;
 if(m.pointers.size===0&&!m.resetting){
  const decay=Math.exp(-dt/1000*3.4);
  m.target.panX+=m.vel.panX*dt/1000;m.target.panY+=m.vel.panY*dt/1000;
  m.target.yaw+=m.vel.yaw*dt/1000;m.target.pitch+=m.vel.pitch*dt/1000;
  for(const k in m.vel){m.vel[k]*=decay;if(Math.abs(m.vel[k])<(k==="yaw"||k==="pitch"?.01:4))m.vel[k]=0}
  clampOrbitTarget(m);
 }
 const f=dampFactor(dt,m.resetting?5.2:18),t=m.target;
 state.mapZoom=Math.exp(Math.log(state.mapZoom)+(Math.log(t.zoom)-Math.log(state.mapZoom))*f);
 state.mapPan.x+=(t.panX-state.mapPan.x)*f;
 state.mapPan.y+=(t.panY-state.mapPan.y)*f;
 state.view3d.map.yaw+=(t.yaw-state.view3d.map.yaw)*f;
 state.view3d.map.pitch+=(t.pitch-state.view3d.map.pitch)*f;
 applyMapTransform();
 const diff=Math.max(Math.abs(Math.log(t.zoom/state.mapZoom)),
  Math.abs(t.panX-state.mapPan.x)/120,Math.abs(t.panY-state.mapPan.y)/120,
  Math.abs(t.yaw-state.view3d.map.yaw),Math.abs(t.pitch-state.view3d.map.pitch));
 const moving=Object.values(m.vel).some(v=>v!==0);
 if(diff<.001&&!moving){
  state.mapZoom=t.zoom;state.mapPan={x:t.panX,y:t.panY};
  state.view3d.map={yaw:t.yaw,pitch:t.pitch};m.resetting=false;applyMapTransform();
  if((state.mapZoom>=1.6)!==m.labelZoomed){m.labelZoomed=state.mapZoom>=1.6;renderApps()}
  return;
 }
 m.raf=requestAnimationFrame(orbitTick);
}
function zoomOrbitBy(factor,clientX,clientY){
 const m=ensureOrbitMotion();
 clearTimeout(m.timer);m.timer=0;m.releasedAt=null;m.resetting=false;
 const oldZoom=m.target.zoom,newZoom=clampOrbitZoom(oldZoom*factor),ratio=newZoom/oldZoom;
 if(clientX!=null){
  const r=$("#orbit").getBoundingClientRect();
  const ox=clientX-(r.left+r.width/2),oy=clientY-(r.top+r.height/2);
  m.target.panX=ox-(ox-m.target.panX)*ratio;
  m.target.panY=oy-(oy-m.target.panY)*ratio;
 }
 m.target.zoom=newZoom;clampOrbitTarget(m);startOrbitLoop();scheduleOrbitAutoReset();
}
function resetOrbitView(){
 const m=ensureOrbitMotion();
 clearTimeout(m.timer);m.timer=0;m.releasedAt=null;m.resetting=true;
 m.target={...MAP_VIEW_DEFAULT};m.vel={panX:0,panY:0,yaw:0,pitch:0};startOrbitLoop();
}
function attachOrbitControls(){
 const orbit=$("#orbit"),m=ensureOrbitMotion();
 orbit.addEventListener("click",e=>{
  if(Date.now()<m.suppressClickUntil){e.preventDefault();e.stopPropagation()}},true);
 orbit.addEventListener("pointerdown",e=>{
  if(e.pointerType==="mouse"&&e.button!==0)return;
  clearTimeout(m.timer);m.timer=0;m.releasedAt=null;m.resetting=false;
  m.vel={panX:0,panY:0,yaw:0,pitch:0};
  if(m.pointers.size===0){m.moved=0;m.start={x:e.clientX,y:e.clientY};
   const dot=e.target.closest?e.target.closest(".app-dot"):null;
   m.tapApp=dot?dot.dataset.name:null}
  m.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  m.last={x:e.clientX,y:e.clientY,t:performance.now()};
  if(m.pointers.size===2){const[a,b]=[...m.pointers.values()];m.pinchDist=Math.hypot(a.x-b.x,a.y-b.y);m.moved=99}
  /* No capture yet: a tap must still reach the app button. Capture starts
     once it is clearly a drag (see pointermove). */
 });
 orbit.addEventListener("pointermove",e=>{
  if(!m.pointers.has(e.pointerId))return;
  e.preventDefault();
  if(m.start)m.moved=Math.max(m.moved,Math.hypot(e.clientX-m.start.x,e.clientY-m.start.y));
  if(m.moved>=7){try{orbit.setPointerCapture(e.pointerId)}catch(_){}}
  m.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(m.pointers.size>=2){
   const[a,b]=[...m.pointers.values()];
   const d=Math.hypot(a.x-b.x,a.y-b.y),mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
   if(m.pinchDist>0&&d>0){
    const oldZoom=m.target.zoom,newZoom=clampOrbitZoom(oldZoom*d/m.pinchDist),ratio=newZoom/oldZoom;
    const r=orbit.getBoundingClientRect();
    const ox=mid.x-(r.left+r.width/2),oy=mid.y-(r.top+r.height/2);
    m.target.panX=ox-(ox-m.target.panX)*ratio;
    m.target.panY=oy-(oy-m.target.panY)*ratio;
    m.target.zoom=newZoom;
   }
   if(m.last){const dx=mid.x-m.last.x,dy=mid.y-m.last.y;
    if(state.mapMode==="3d"){m.target.yaw+=dx*.0055;m.target.pitch+=dy*.0042}
    else{m.target.panX+=dx;m.target.panY+=dy}}
   m.pinchDist=d;m.last={x:mid.x,y:mid.y,t:performance.now()};
  }else if(m.last){
   const dx=e.clientX-m.last.x,dy=e.clientY-m.last.y;
   const now=performance.now(),dt=Math.max(8,now-m.last.t)/1000;
   if(state.mapMode==="3d"){
    m.target.yaw+=dx*.0055;m.target.pitch+=dy*.0042;
    m.vel.yaw=clampNum(m.vel.yaw*.55+(dx*.0055/dt)*.45,-2.4,2.4);
    m.vel.pitch=clampNum(m.vel.pitch*.55+(dy*.0042/dt)*.45,-1.8,1.8);
   }else{
    m.target.panX+=dx;m.target.panY+=dy;
    m.vel.panX=clampNum(m.vel.panX*.55+(dx/dt)*.45,-1600,1600);
    m.vel.panY=clampNum(m.vel.panY*.55+(dy/dt)*.45,-1600,1600);
   }
   m.last={x:e.clientX,y:e.clientY,t:now};
  }
  clampOrbitTarget(m);startOrbitLoop();
 });
 const end=e=>{
  if(!m.pointers.has(e.pointerId))return;
  m.pointers.delete(e.pointerId);m.pinchDist=0;
  if(m.moved>=7)m.suppressClickUntil=Date.now()+400;
  else if(m.pointers.size===0&&m.tapApp){
   /* Tap on an app: open detail here and swallow the synthetic click so
      it does not fire twice. Keyboard clicks bypass pointer events. */
   m.suppressClickUntil=Date.now()+400;showAppDetail(m.tapApp,state.mapPeriod)}
  if(m.pointers.size===1){const[a]=[...m.pointers.values()];
   m.last={x:a.x,y:a.y,t:performance.now()};m.vel={panX:0,panY:0,yaw:0,pitch:0}}
  else if(m.pointers.size===0){m.last=null;scheduleOrbitAutoReset()}
  startOrbitLoop();
 };
 orbit.addEventListener("pointerup",end);
 orbit.addEventListener("pointercancel",end);
 orbit.addEventListener("wheel",e=>{e.preventDefault();
  zoomOrbitBy(Math.exp(-e.deltaY*.0016),e.clientX,e.clientY)},{passive:false});
}
function showAppDetail(name,period,quiet){
 const rows=appsForPeriod(period);
 const r=rows.find(x=>x.name===name);
 const el=$("#appDetail");
 if(!r){el.hidden=true;state.selectedApp=null;return}
 state.selectedApp=name;el.hidden=false;
 el.innerHTML=`<span class="logo-cell detail-logo">${logoHTML(r)}</span><span><strong>${r.rank}. ${esc(r.name)}</strong> · ${esc(period)} ${esc(T("feesWord"))} <strong>${fmtUSD(r.fees)}</strong> · ${esc(T("share"))} ${r.share.toFixed(2)}%`+
  (r.change!=null?` · ${deltaHTML(r.change,T("vsPrevPeriod"))}`:` · ${esc(T("noChange"))}`)+
  (r.windowLabel?` · ${esc(r.windowLabel)}`:"")+"</span>";
 wireLogoFallbacks(el);
 if(!quiet)el.scrollIntoView({behavior:"smooth",block:"nearest"});
}
function renderAllApps(rows){
 const q=($("#appSearch").value||"").trim().toLowerCase();
 const list=q?rows.filter(r=>r.name.toLowerCase().includes(q)):rows;
 const el=$("#allApps");
 el.innerHTML=list.length?list.map(r=>`<button type="button" data-name="${esc(r.name)}"><span>${r.rank}. ${esc(r.name)}</span><span>${fmtUSD(r.fees)}</span></button>`).join("")
  :`<p>${esc(T("noApps"))}</p>`;
 el.querySelectorAll("button").forEach(b=>b.onclick=()=>showAppDetail(b.dataset.name,state.mapPeriod));
 const btn=$("#showAllBtn");
 btn.textContent=state.showAll?T("hideAll"):T("showAll")||"Show all apps";
 btn.setAttribute("aria-expanded",state.showAll?"true":"false");
 el.hidden=!state.showAll;
}
function renderTop10(){
 const rows=appsForPeriod(state.listPeriod).slice(0,10);
 $("#listH").textContent=`${T("top10")} · ${state.listPeriod}`;
 const el=$("#top10");
 if(!rows.length){el.innerHTML=`<li>${esc(state.errors.feesApps?T("appsError"):T("appsLoading"))}</li>`;const n=$("#top10Note");if(n)n.textContent="";return}
 el.innerHTML=rows.map(r=>`<li data-app="${esc(r.name)}"><span class="rank">${r.rank}</span><span class="logo-cell">${logoHTML(r)}</span><span class="nm">${esc(r.name)}</span><span class="fee">${fmtUSD(r.fees)}</span><span class="share-cell">${r.share.toFixed(2)}% ${esc(T("share"))}</span><span class="chg">${r.change!=null?deltaHTML(r.change,""):"—"}</span></li>`).join("");
 wireLogoFallbacks(el);
 const note=$("#top10Note");if(note)note.textContent=rows.some(r=>r.change==null)?`— ${T("noChange")}.`:"";
}
/* ---------- milestone / post / weekly / poster ---------- */
function renderMilestone(){
 const s=state.series["base:txcount"]||[];
 if(!s.length){$("#mileText").textContent=state.errors["base:txcount"]?T("sectionError"):T("loading");return}
 let total=s.reduce((a,d)=>a+d.v,0)+(state.liveValue||0);
 try{const o=JSON.parse(store.get("bd-mile-hwm")||"null");
  if(o&&isFinite(o.value))total=Math.max(total,o.value);
  store.set("bd-mile-hwm",JSON.stringify({value:Math.floor(total),through:s[s.length-1].t}));
 }catch(e){}
 const next=Math.ceil((total+1)/1e9)*1e9,prev=next-1e9;
 const p=Math.max(0,Math.min(100,(total-prev)/1e9*100));
 $("#mileFill").style.width=p.toFixed(1)+"%";
 $("#mileText").innerHTML=`<strong>${fmtInt(total)}</strong> ${esc(T("mileText"))} · ${p.toFixed(1)}% ${esc(T("mileWay"))} ${prev/1e9} ${esc(T("billionShort"))} ${esc(T("mileTo"))} ${next/1e9} ${esc(T("billionShort"))} · ${fmtInt(next-total)} ${esc(T("mileGo"))} (${esc(T("mileBasis"))} ${fmtDate(s[s.length-1].t)}, ${esc(T("todayEst"))})`;
}
function postNumbers(){
 const tx=latest("txcount"),daa=latest("daa"),tvl=latest("tvl"),st=latest("stables_mcap"),fees=latest("fees"),cost=latest("txcosts");
 const rows=appsForPeriod("1d");
 return{date:tx?fmtDate(tx.t):"",tx:tx&&tx.v,txPct:pct(tx&&tx.v,prevOf("txcount")&&prevOf("txcount").v),
  daa:daa&&daa.v,daaDate:daa?fmtDate(daa.t):"",tvl:tvl&&tvl.v,tvlDate:tvl?fmtDate(tvl.t):"",
  st:st&&st.v,stDate:st?fmtDate(st.t):"",fees:fees&&fees.v,feesDate:fees?fmtDate(fees.t):"",
  cost:cost&&cost.v,costDate:cost?fmtDate(cost.t):"",
  dex:state.dex&&isFinite(state.dex.total24h)?state.dex.total24h:null,
  topApp:rows[0]?rows[0].name:null,topAppFees:rows[0]?rows[0].fees:null};
}
function renderPost(){
 const n=postNumbers();
 if(!n.tx||!isFinite(n.tx)){$("#postText").value="";return}
 const t=POST_I18N[lang]||POST_I18N.en;
 const p=n.txPct!=null?` (${n.txPct>=0?"+":""}${n.txPct.toFixed(1)}% ${t.vs})`:"";
 const costStr=n.cost!=null?fmtCost(n.cost):"—";
 let txt="";
 if(state.postStyle==="short"){
  txt=`${t.did} ${fmtInt(n.tx)} ${t.txOn} ${n.date}${p}.`;
  if(n.daa!=null)txt+=`\n\n${t.aa} (${n.daaDate}): ${fmtInt(n.daa)}.`;
  if(n.cost!=null)txt+=` ${t.cost} (${n.costDate}): ${costStr}.`;
 }else if(state.postStyle==="data"){
  const lines=[`${t.title} · ${n.date}`,"",`${t.tx}: ${fmtInt(n.tx)}${p}`];
  if(n.daa!=null)lines.push(`${t.aa} (${n.daaDate}): ${fmtInt(n.daa)}`);
  if(n.tvl!=null)lines.push(`${t.tvl} (${n.tvlDate}): ${fmtUSD(n.tvl)}`);
  if(n.st!=null)lines.push(`${t.st} (${n.stDate}): ${fmtUSD(n.st)}`);
  if(n.fees!=null)lines.push(`${t.fees} (${n.feesDate}): ${fmtUSD(n.fees)}`);
  if(n.topApp)lines.push(`${t.leader}: ${n.topApp} (${fmtUSD(n.topAppFees)})`);
  if(n.dex!=null)lines.push(`${t.dex}: ${fmtUSD(n.dex)}`);
  if(n.cost!=null)lines.push(`${t.cost} (${n.costDate}): ${costStr}`);
  txt=lines.join("\n");
 }else{
  txt=`${t.story1}\n\n${n.date} · Base ${t.story2} ${fmtInt(n.tx)} ${t.tx}${p}`;
  if(n.daa!=null&&n.cost!=null)txt+=`, ${t.story3} ${fmtInt(n.daa)} ${t.story4} ${costStr}`;
  txt+=".";
  const bits=[];
  if(n.tvl!=null)bits.push(`${t.story5} ${fmtUSD(n.tvl)} (${n.tvlDate})`);
  if(n.st!=null)bits.push(`${t.story6} ${fmtUSD(n.st)} (${n.stDate})`);
  if(bits.length)txt+=`\n\n${bits.join(" ")}.`;
  if(n.topApp){const lead=bits.length?t.story7.charAt(0).toUpperCase()+t.story7.slice(1):t.story7;txt+=`${bits.length?" ":" "}${lead} ${n.topApp} ${t.story8}`}
 }
 txt+="\n\nbasedashboard.me";
 $("#postText").value=txt;
}
function weeklyData(){
 const s=state.series["base:txcount"]||[];if(s.length<14)return null;
 const last7=s.slice(-7),prev7=s.slice(-14,-7);
 const from=last7[0].t,to=last7[6].t;
 const inWindow=(metric,a,b)=>(state.series["base:"+metric]||[]).filter(d=>d.t>=a&&d.t<=b);
 const sum=a=>a.reduce((x,d)=>x+d.v,0);
 const daa=inWindow("daa",from,to),fees=inWindow("fees",from,to);
 const tvl=latest("tvl"),st=latest("stables_mcap");
 return{from:fmtDate(from),to:fmtDate(to),tx:sum(last7),txPct:pct(sum(last7),sum(prev7)),
  daaAvg:daa.length?sum(daa)/daa.length:null,fees:fees.length?sum(fees):null,
  tvl:tvl&&tvl.v,tvlDate:tvl?fmtDate(tvl.t):"",st:st&&st.v,stDate:st?fmtDate(st.t):""};
}
function renderWeekly(){
 const w=weeklyData();
 if(!w){$("#recapCard").textContent=state.errors["base:txcount"]?T("sectionError"):T("loading");$("#weeklyText").value="";return}
 const mark="assets/Base_basemark_blue.svg"; /* logo stays blue in dark mode too */
 const pctStr=w.txPct!=null?` (${w.txPct>=0?"+":""}${w.txPct.toFixed(1)}% ${T("vsPrev7")})`:"";
 $("#recapCard").innerHTML=`<img class="basemark" src="${mark}" alt="Base">`+
  `<strong>${esc(T("weeklyTitle"))}</strong><br>${esc(w.from)} – ${esc(w.to)}<br>`+
  `${esc(T("txWord"))}: <strong>${fmtInt(w.tx)}</strong>${w.txPct!=null?" "+deltaHTML(w.txPct,T("vsPrev7")):""}<br>`+
  `${esc(T("daaAvg"))}: <strong>${fmtInt(w.daaAvg)}</strong><br>`+
  `${esc(metricLabel("fees"))}: <strong>${fmtUSD(w.fees)}</strong><br>`+
  `TVL (${esc(w.tvlDate)}): <strong>${fmtUSD(w.tvl)}</strong> · ${esc(metricLabel("stables_mcap"))} (${esc(w.stDate)}): <strong>${fmtUSD(w.st)}</strong>`;
 $("#weeklyText").value=`${T("weeklyTitle")} · ${w.from} – ${w.to}\n\n${T("txWord")}: ${fmtInt(w.tx)}${pctStr}\n${T("daaAvg")}: ${fmtInt(w.daaAvg)}\n${metricLabel("fees")}: ${fmtUSD(w.fees)}\nTVL (${w.tvlDate}): ${fmtUSD(w.tvl)}\n${metricLabel("stables_mcap")} (${w.stDate}): ${fmtUSD(w.st)}\n\nbasedashboard.me`;
}
async function copyText(text,noteEl,taEl){
 if(!text||!text.trim()){noteEl.textContent=T("noDataCopy");return}
 try{await navigator.clipboard.writeText(text);noteEl.textContent=T("copied");return}catch(e){}
 taEl.focus();taEl.select();taEl.setSelectionRange(0,text.length);
 let ok=false;try{ok=document.execCommand("copy")}catch(_){}
 noteEl.textContent=ok?T("copied"):T("copyFail");
}
const logoImgs={};
function loadImg(src){return new Promise(res=>{
 if(logoImgs[src])return res(logoImgs[src]);
 const i=new Image();i.onload=()=>{logoImgs[src]=i;res(i)};i.onerror=()=>res(null);i.src=src})}
async function drawPoster(forDownload){
 const seq=forDownload?null:++posterSeq;
 const square=state.posterSize==="sq";
 const W=square?1080:1600,H=square?1080:900;
 const cv=forDownload?document.createElement("canvas"):$("#posterCanvas");
 cv.width=W;cv.height=H;
 const ctx=cv.getContext("2d");const bg=state.posterBg;
 ctx.fillStyle=bg==="white"?"#fff":bg==="black"?"#000":BLUE;ctx.fillRect(0,0,W,H);
 const fg=bg==="white"?"#000":"#fff";ctx.fillStyle=fg;ctx.textBaseline="top";
 const rtl=lang==="ar";
 ctx.direction=rtl?"rtl":"ltr";
 const n=postNumbers();
 const logoSrc=bg==="blue"?"assets/Base_square_white.svg":"assets/Base_square_blue.svg";
 const logo=await loadImg(logoSrc);
 if(seq!==null&&seq!==posterSeq)return cv;
 const pad=Math.round(W*0.07),ls=Math.round(W*0.07);
 const logoX=rtl?W-pad-ls:pad;
 if(logo){
  if(bg==="black"){ctx.strokeStyle="rgba(255,255,255,.9)";ctx.lineWidth=2;
   if(ctx.roundRect){ctx.beginPath();ctx.roundRect(logoX-3,pad-3,ls+6,ls+6,Math.round(ls*.09));ctx.stroke()}
   else ctx.strokeRect(logoX-3,pad-3,ls+6,ls+6)}
  ctx.drawImage(logo,logoX,pad,ls,ls);
 }
 ctx.textAlign=rtl?"right":"left";
 const tx=rtl?W-pad:pad;
 let y=pad+ls+Math.round(H*0.045);
 ctx.font=`800 ${Math.round(W*0.042)}px Inter, system-ui, sans-serif`;
 ctx.fillText(T("posterTitle"),tx,y);y+=Math.round(W*0.055);
 ctx.font=`500 ${Math.round(W*0.023)}px Inter, system-ui, sans-serif`;
 ctx.globalAlpha=.88;ctx.fillText(`${n.date} · ${T("finalDay")}`,tx,y);ctx.globalAlpha=1;
 y+=Math.round(H*0.075);
 const lines=[
  [T("txWord"),fmtInt(n.tx)],
  [metricLabel("daa"),fmtInt(n.daa)],
  ["TVL",fmtUSD(n.tvl)],
  [metricLabel("stables_mcap"),fmtUSD(n.st)],
  [metricLabel("txcosts"),n.cost!=null?fmtCost(n.cost):"—"],
  [T("top10")+" · 1d",n.topApp?`${n.topApp} ${fmtUSD(n.topAppFees)}`:"—"],
 ];
 const footerY=H-Math.round(H*0.09);
 const avail=footerY-y;
 if(square){
  const step=avail/lines.length;
  for(const[k,v]of lines){
   ctx.font=`600 ${Math.round(W*0.024)}px Inter, system-ui, sans-serif`;ctx.globalAlpha=.85;
   ctx.fillText(k.toUpperCase(),tx,y);ctx.globalAlpha=1;
   ctx.font=`800 ${Math.round(W*0.045)}px Inter, system-ui, sans-serif`;
   ctx.fillText(v,tx,y+Math.round(W*0.032));y+=step;
  }
 }else{
  const cols=[lines.slice(0,3),lines.slice(3,6)];
  const colW=(W-pad*2)/2;
  cols.forEach((col,ci)=>{
   let cy=y;const step=avail/3;
   const cx=rtl?W-pad-ci*colW:pad+ci*colW;
   for(const[k,v]of col){
    ctx.font=`600 ${Math.round(W*0.021)}px Inter, system-ui, sans-serif`;ctx.globalAlpha=.85;
    ctx.fillText(k.toUpperCase(),cx,cy);ctx.globalAlpha=1;
    ctx.font=`800 ${Math.round(W*0.04)}px Inter, system-ui, sans-serif`;
    ctx.fillText(v,cx,cy+Math.round(W*0.03));cy+=step;
   }
  });
 }
 ctx.font=`700 ${Math.round(W*0.026)}px Inter, system-ui, sans-serif`;
 ctx.fillText("basedashboard.me",tx,footerY);
 return cv;
}
async function downloadPoster(){
 const note=$("#posterNote");
 try{
  const cv=await drawPoster(true);
  const name=state.posterSize==="sq"?"basedashboard-poster-square.png":"basedashboard-poster-16x9.png";
  const blob=await new Promise(res=>cv.toBlob(res,"image/png"));
  if(!blob)throw new Error("toBlob failed");
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.download=name;a.href=url;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
  note.textContent=T("downloaded");
 }catch(e){
  try{
   const cv=await drawPoster(true);
   const w=window.open(cv.toDataURL("image/png"),"_blank");
   note.textContent=w?T("downloadFail"):T("downloadFail");
  }catch(_){note.textContent=T("downloadFail")}
 }
}
/* ---------- live RPC ---------- */
async function rpc(method,params){
 const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),10000);
 try{
  const r=await fetch("https://mainnet.base.org",{method:"POST",signal:ctl.signal,
   headers:{"Content-Type":"application/json"},
   body:JSON.stringify({jsonrpc:"2.0",id:1,method,params:params||[]})});
  if(!r.ok)throw new Error("RPC "+r.status);
  const j=await r.json();if(j.error)throw new Error(j.error.message);return j.result;
 }finally{clearTimeout(timer)}
}
async function pollLive(){
 if(state.polling)return;
 state.polling=true;
 try{
  const[blockHex,gasHex]=await Promise.all([rpc("eth_blockNumber"),rpc("eth_gasPrice")]);
  const block=parseInt(blockHex,16),gas=parseInt(gasHex,16)/1e9;
  const today=utcDayStart(new Date());
  if(state.liveDay!==today){state.liveDay=today;state.liveValue=storedLive(today);liveShown=null;state.gapCalibrated=false;seedLiveCounter()}
  if(state.lastBlock!=null&&block>state.lastBlock){
   const gap=block-state.lastBlock;
   let added=0;
   const fetchGap=Math.min(gap,240),counts=[];
   for(let off=0;off<fetchGap;off+=30){
    const batch=await Promise.all(
     Array.from({length:Math.min(30,fetchGap-off)},(_,i)=>rpc("eth_getBlockTransactionCountByNumber",["0x"+(state.lastBlock+1+off+i).toString(16)])
      .then(h=>parseInt(h,16)).catch(()=>null)));
    counts.push(...batch);
   }
   const ok=counts.filter(c=>isFinite(c));
   if(ok.length){const avg=ok.reduce((a,c)=>a+c,0)/ok.length;state.txPerBlock=avg;
    added=ok.reduce((a,c)=>a+c,0)+(gap-ok.length)*avg}
   else added=gap*state.txPerBlock;
   if(state.liveValue==null)seedLiveCounter();
   if(state.liveValue!=null){state.liveValue+=added;persistLive()}
   updateLiveCounter();
  }
  if(!state.gapCalibrated&&state.liveValue!=null&&state.hourlySum!=null&&state.liveAsOf&&Date.now()>state.liveAsOf){
   state.gapCalibrated=true;
   const blocksGap=Math.max(0,Math.round((Date.now()-state.liveAsOf)/2000));
   if(blocksGap>0){
    const sample=Math.min(blocksGap,60),counts=[];
    for(let off=0;off<sample;off+=30){
     const batch=await Promise.all(Array.from({length:Math.min(30,sample-off)},(_,i)=>
      rpc("eth_getBlockTransactionCountByNumber",["0x"+(block-off-i).toString(16)]).then(h=>parseInt(h,16)).catch(()=>null)));
     counts.push(...batch);
    }
    const ok=counts.filter(c=>isFinite(c));
    if(ok.length){const avg=ok.reduce((a,c)=>a+c,0)/ok.length;state.txPerBlock=avg;
     const candidate=state.hourlySum+avg*blocksGap;
     if(candidate>state.liveValue){state.liveValue=candidate;persistLive()}}
   }
  }
  state.lastBlock=block;state.lastBlockTime=Date.now();
  updateLiveCounter();
  $("#liveText").textContent=`${T("live")} · ${T("block")} #${block.toLocaleString("en-US")} · ${T("gas")} ${gas.toFixed(3)} gwei`;
 }catch(e){
  $("#liveText").textContent=T("liveUnavailable");
 }finally{state.polling=false}
}
/* ---------- controls / i18n / theme ---------- */
function applyLang(){
 const dict=I18N[lang]||I18N.en;
 $$("[data-i18n]").forEach(el=>{const k=el.dataset.i18n;const v=T(k);if(v)el.textContent=v});
 document.documentElement.lang=lang;
 document.documentElement.dir=lang==="ar"?"rtl":"ltr";
 $("#langSel").value=lang;store.set("bd-lang",lang);
 $("#themeBtn").textContent=theme==="dark"?T("light"):T("dark");
 $("#themeBtn").setAttribute("aria-pressed",theme==="dark"?"true":"false");
 $("#appSearch").placeholder=T("searchApps");
 $("#appSearch").setAttribute("aria-label",T("searchApps"));
 const sel=$("#metricSel");
 sel.innerHTML=METRIC_KEYS.map(m=>`<option value="${m}">${esc(metricLabel(m))}</option>`).join("");
 sel.value=state.metric;
 $$("#postStyles button").forEach(b=>b.textContent=b.dataset.style==="short"?T("short"):b.dataset.style==="data"?T("dataHeavy"):T("story"));
 $$("#posterBg button").forEach(b=>b.textContent=T(b.dataset.bg));
 $$("#posterSize button").forEach(b=>b.textContent=b.dataset.size==="sq"?T("square"):"16:9");
 $("#posterDownload").textContent=T("downloadPoster");
 $("#metricSel").setAttribute("aria-label",T("metricWord"));
 $$(".ranges").forEach(c=>c.setAttribute("aria-label",T("rangeWord")));
 $$(".mode").forEach(c=>c.setAttribute("aria-label",T("modeWord")));
 $(".zoom").setAttribute("aria-label",T("zoomWord"));
 $("#zoomIn").setAttribute("aria-label",T("zoomIn"));
 $("#zoomOut").setAttribute("aria-label",T("zoomOut"));
 $("#homeLogo").setAttribute("aria-label",T("home"));
 state.appsCache={};
 $("#langSel").setAttribute("aria-label",T("languageWord"));
 $("#posterCanvas").setAttribute("aria-label",T("posterPreview"));
 $(".tabs").setAttribute("aria-label",T("viewsWord"));
 $("#mapPeriods").setAttribute("aria-label",T("mapPeriodWord"));
 $("#listPeriods").setAttribute("aria-label",T("listPeriodWord"));
 $("#postStyles").setAttribute("aria-label",T("postStyleWord"));
 $("#posterBg").setAttribute("aria-label",T("posterBgWord"));
 $("#posterSize").setAttribute("aria-label",T("posterSizeWord"));
 $("#copyNote").textContent="";$("#copyWeeklyNote").textContent="";$("#posterNote").textContent="";
 renderStatus();
 buildSegs();
}
function applyTheme(){
 document.documentElement.dataset.theme=theme;store.set("bd-theme",theme);
 $("#themeBtn").textContent=theme==="dark"?T("light"):T("dark");
 $("#themeBtn").setAttribute("aria-pressed",theme==="dark"?"true":"false");
}
function segButtons(container,items,current,onPick){
 container.innerHTML=items.map(([v,l])=>`<button type="button" data-v="${v}" class="${v===current?"active":""}" aria-pressed="${v===current}">${esc(l)}</button>`).join("");
 container.querySelectorAll("button").forEach(b=>b.onclick=()=>{
  container.querySelectorAll("button").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",x===b?"true":"false")});
  onPick(b.dataset.v)});
}
function modeButtons(container,current,onPick){
 container.querySelectorAll("button").forEach(b=>{
  b.classList.toggle("active",b.dataset.mode===current);
  b.setAttribute("aria-pressed",b.dataset.mode===current?"true":"false");
  b.onclick=()=>{
   container.querySelectorAll("button").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",x===b?"true":"false")});
   onPick(b.dataset.mode)};
 });
}
function buildSegs(){
 const ranges=[["today",T("today")],["7d","7d"],["30d","30d"],["90d","90d"],["180d","180d"],["365d","365d"]];
 $$(".ranges").forEach(c=>{const which=c.dataset.chart;
  segButtons(c,ranges,which==="main"?state.mainRange:state.compRange,v=>{
   if(which==="main"){state.mainRange=v;store.set("bd-main-range",v);drawMain()}
   else{state.compRange=v;store.set("bd-comp-range",v);drawComp()}})});
 $$(".mode[data-chart]").forEach(c=>{const which=c.dataset.chart;
  modeButtons(c,which==="main"?state.mainMode:state.compMode,v=>{
   if(which==="main"){state.mainMode=v;store.set("bd-main-mode",v);drawMain()}
   else{state.compMode=v;store.set("bd-comp-mode",v);drawComp()}})});
 const periods=[["1d","1d"],["7d","7d"],["15d","15d"],["30d","30d"]];
 segButtons($("#mapPeriods"),periods,state.mapPeriod,v=>{state.mapPeriod=v;store.set("bd-map-period",v);state.mapPan={x:0,y:0};cancelOrbitMotion();renderApps()});
 segButtons($("#listPeriods"),periods,state.listPeriod,v=>{state.listPeriod=v;store.set("bd-list-period",v);renderTop10()});
 modeButtons($("#mapMode"),state.mapMode,v=>{state.mapMode=v;store.set("bd-map-mode",v);state.mapPan={x:0,y:0};cancelOrbitMotion();renderApps();scheduleOrbitAutoReset()});
 $$("#postStyles button").forEach(b=>{
  b.classList.toggle("active",b.dataset.style===state.postStyle);
  b.setAttribute("aria-pressed",b.dataset.style===state.postStyle?"true":"false");
  b.onclick=()=>{state.postStyle=b.dataset.style;store.set("bd-post-style",b.dataset.style);$("#copyNote").textContent="";buildSegs();renderPost()}});
 $$("#posterBg button").forEach(b=>{
  b.classList.toggle("active",b.dataset.bg===state.posterBg);
  b.setAttribute("aria-pressed",b.dataset.bg===state.posterBg?"true":"false");
  b.onclick=()=>{state.posterBg=b.dataset.bg;store.set("bd-poster-bg",b.dataset.bg);$("#posterNote").textContent="";buildSegs();drawPoster()}});
 $$("#posterSize button").forEach(b=>{
  b.classList.toggle("active",b.dataset.size===state.posterSize);
  b.setAttribute("aria-pressed",b.dataset.size===state.posterSize?"true":"false");
  b.onclick=()=>{state.posterSize=b.dataset.size;store.set("bd-poster-size",b.dataset.size);$("#posterNote").textContent="";buildSegs();drawPoster()}});
}
function initControls(){
 buildSegs();
 attachOrbitControls();
 $("#zoomIn").onclick=()=>zoomOrbitBy(1.3);
 $("#zoomOut").onclick=()=>zoomOrbitBy(1/1.3);
 $("#zoomReset").onclick=()=>resetOrbitView();
 $("#mainReset").onclick=()=>resetChartView("main");
 $("#compReset").onclick=()=>resetChartView("comp");
 $("#metricSel").onchange=e=>{state.metric=e.target.value;store.set("bd-metric",state.metric);drawMain()};
 $("#metricSel").addEventListener("input",e=>{state.metric=e.target.value;store.set("bd-metric",state.metric);drawMain()});
 let searchTimer;
 $("#appSearch").oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>renderApps(),180)};
 $("#showAllBtn").onclick=()=>{state.showAll=!state.showAll;renderAllApps(appsForPeriod(state.mapPeriod))};
 $("#copyBtn").onclick=()=>copyText($("#postText").value,$("#copyNote"),$("#postText"));
 $("#copyWeeklyBtn").onclick=()=>copyText($("#weeklyText").value,$("#copyWeeklyNote"),$("#weeklyText"));
 $("#posterDownload").onclick=downloadPoster;
 $("#refreshBtn").onclick=()=>{loadData();pollLive()};
 $("#themeBtn").onclick=()=>{theme=theme==="dark"?"light":"dark";applyTheme();renderAll()};
 $("#langSel").onchange=e=>{lang=e.target.value;applyLang();renderAll();pollLive()};
 $("#tabDash").onclick=()=>switchTab("dash");
 $("#tabWeekly").onclick=()=>switchTab("weekly");
 let rz;window.addEventListener("resize",()=>{clearTimeout(rz);rz=setTimeout(()=>{drawMain();drawComp();renderApps()},200)});
 document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="visible"){pollLive();
   if(Date.now()-(state.lastLoad||0)>30*60*1000){state.lastLoad=Date.now();loadData()}}
 });
}
function switchTab(which){
 state.tab=which;store.set("bd-tab",which);
 $("#viewDash").hidden=which!=="dash";$("#viewWeekly").hidden=which!=="weekly";
 $("#tabDash").classList.toggle("active",which==="dash");
 $("#tabWeekly").classList.toggle("active",which==="weekly");
 $("#tabDash").setAttribute("aria-selected",which==="dash"?"true":"false");
 $("#tabWeekly").setAttribute("aria-selected",which==="weekly"?"true":"false");
 if(which==="dash"){drawMain();drawComp();renderApps()}else renderWeekly();
}
applyLang();applyTheme();initControls();switchTab(state.tab);
state.lastLoad=Date.now();
loadData();pollLive();
setInterval(pollLive,4000);
setInterval(()=>{state.lastLoad=Date.now();loadData()},60*60*1000);
