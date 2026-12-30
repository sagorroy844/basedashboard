"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const BLUE="#0052FF";
const CHAINS=[
 {key:"base",name:"Base",color:"#0052FF"},
 {key:"polygon_pos",name:"Polygon",color:"#8247E5"},
 {key:"optimism",name:"Optimism",color:"#FF0420"},
 {key:"arbitrum",name:"Arbitrum",color:"#28A0F0"},
 {key:"ethereum",name:"Ethereum",color:"#627EEA"},
];
const METRICS={
 txcount:{label:"Transactions",fmt:v=>fmtInt(v)},
 daa:{label:"Active addresses",fmt:v=>fmtInt(v)},
 tvl:{label:"TVL / Total value secured",fmt:v=>fmtUSD(v),dailyOnly:true},
 stables_mcap:{label:"Stablecoins",fmt:v=>fmtUSD(v),dailyOnly:true},
 fees:{label:"Chain fees",fmt:v=>fmtUSD(v)},
 txcosts:{label:"Median tx cost",fmt:v=>"$"+Number(v).toFixed(4)},
 throughput:{label:"Gas per second (Mgas/s)",fmt:v=>Number(v).toFixed(2)},
 app_revenue:{label:"App fees",fmt:v=>fmtUSD(v),dailyOnly:true},
};
const I18N={
 en:{refresh:"Refresh",dashboard:"Dashboard",weekly:"Weekly recap",liveLoading:"Live block and gas loading…",heroH:"Base in numbers",heroSub:"The latest final day beside today so far, live.",todayEst:"Today so far · live estimate",todayEstNote:"Estimate from hourly data plus new blocks. Official total comes later.",keyH:"Key numbers",keySub:"Latest final day unless a card says otherwise.",chartH:"Base over time",chartSub:"Pick a metric and range. 2D and 3D are yours to switch.",compH:"Daily transactions vs other chains",compSub:"Base against Ethereum, Arbitrum, Optimism and Polygon. In 3D, smallest in front, Base tallest at the back.",appsH:"Top apps by fees",showAll:"Show all apps",mileH:"Milestone",mileSub:"Total Base transactions toward the next billion.",postH:"Copy daily post",postSub:"Ready text in your language. Copy only — nothing posts automatically.",copy:"Copy daily post",posterH:"Poster download",posterSub:"White, black or blue. 16:9 or square, with the Base square logo.",weeklyH:"Weekly recap",weeklySub:"Last 7 final days against the 7 before.",copyWeekly:"Copy weekly recap",sourcesH:"Sources",srcGtp:"transactions, active addresses, TVL, stablecoins, chain fees, median tx cost, gas per second, app fees, chain comparison (daily and hourly).",srcLlama:"top apps by fees, DEX volume.",srcRpc:"latest block, gas price and live transaction counting (mainnet.base.org).",srcBrand:"Base square logo and Basemark, used exactly as supplied.",footNote:"Numbers are fetched live in your browser from the sources above. Dates shown are the data dates, in UTC."},
 bn:{refresh:"Refresh",dashboard:"Dashboard",weekly:"সাপ্তাহিক recap",liveLoading:"Live block আর gas আসছে…",heroH:"সংখ্যায় Base",heroSub:"সর্বশেষ final দিন, পাশে আজ এখন পর্যন্ত live।",todayEst:"আজ এখন পর্যন্ত · live estimate",todayEstNote:"Hourly data আর নতুন block থেকে estimate। Official total পরে আসে।",keyH:"মূল সংখ্যা",keySub:"কার্ডে অন্য কিছু না লেখা থাকলে সর্বশেষ final দিন।",chartH:"সময়ের সাথে Base",chartSub:"Metric আর range বেছে নাও। 2D আর 3D নিজে বদলাতে পারো।",compH:"Daily transactions বনাম অন্য chain",compSub:"Ethereum, Arbitrum, Optimism আর Polygon-এর সাথে Base। 3D-তে ছোট সামনে, Base সবচেয়ে বড় পেছনে।",appsH:"Fees অনুযায়ী top apps",showAll:"সব apps দেখাও",mileH:"Milestone",mileSub:"পরের billion-এর দিকে মোট Base transactions।",postH:"Daily post copy করো",postSub:"তোমার ভাষায় ready text। শুধু copy — নিজে থেকে কিছু post হবে না।",copy:"Daily post copy করো",posterH:"Poster download",posterSub:"সাদা, কালো বা নীল। 16:9 বা square, Base square logo সহ।",weeklyH:"সাপ্তাহিক recap",weeklySub:"শেষ 7 final দিন বনাম তার আগের 7 দিন।",copyWeekly:"সাপ্তাহিক recap copy করো",sourcesH:"Sources",srcGtp:"transactions, active addresses, TVL, stablecoins, chain fees, median tx cost, gas per second, app fees, chain comparison (daily আর hourly)।",srcLlama:"fees অনুযায়ী top apps, DEX volume।",srcRpc:"সর্বশেষ block, gas price আর live transaction গণনা (mainnet.base.org)।",srcBrand:"Base square logo আর Basemark, ঠিক যেভাবে দেওয়া হয়েছে।",footNote:"সংখ্যাগুলো তোমার browser-এ live আসে উপরের source থেকে। তারিখগুলো data-র তারিখ, UTC-তে।"},
 hi:{refresh:"Refresh",dashboard:"Dashboard",weekly:"साप्ताहिक recap",liveLoading:"Live block और gas आ रहा है…",heroH:"आंकड़ों में Base",heroSub:"आखिरी final दिन, साथ में आज अब तक live।",todayEst:"आज अब तक · live estimate",todayEstNote:"Hourly data और नए blocks से estimate। Official total बाद में आता है।",keyH:"मुख्य आंकड़े",keySub:"कार्ड पर कुछ और न लिखा हो तो आखिरी final दिन।",chartH:"समय के साथ Base",chartSub:"Metric और range चुनें। 2D और 3D बदल सकते हैं।",compH:"Daily transactions बनाम अन्य chains",compSub:"Ethereum, Arbitrum, Optimism और Polygon के साथ Base। 3D में छोटा आगे, Base सबसे ऊंचा पीछे।",appsH:"Fees के अनुसार top apps",showAll:"सभी apps दिखाएं",mileH:"Milestone",mileSub:"अगले billion की ओर कुल Base transactions।",postH:"Daily post copy करें",postSub:"आपकी भाषा में ready text। सिर्फ copy — अपने आप कुछ post नहीं होगा।",copy:"Daily post copy करें",posterH:"Poster download",posterSub:"सफेद, काला या नीला। 16:9 या square, Base square logo के साथ।",weeklyH:"साप्ताहिक recap",weeklySub:"आखिरी 7 final दिन बनाम उससे पहले के 7 दिन।",copyWeekly:"साप्ताहिक recap copy करें",sourcesH:"Sources",srcGtp:"transactions, active addresses, TVL, stablecoins, chain fees, median tx cost, gas per second, app fees, chain comparison।",srcLlama:"fees के अनुसार top apps, DEX volume।",srcRpc:"आखिरी block, gas price और live transaction गिनती (mainnet.base.org)।",srcBrand:"Base square logo और Basemark, जैसे दिए गए हैं।",footNote:"आंकड़े आपके browser में live आते हैं। तारीखें data की हैं, UTC में।"},
 zh:{refresh:"刷新",dashboard:"仪表盘",weekly:"每周回顾",liveLoading:"正在加载实时区块和 gas…",heroH:"数字看 Base",heroSub:"最新完整日与今日至今的实时数据。",todayEst:"今日至今 · 实时估算",todayEstNote:"根据每小时数据和新区块估算。官方总数稍后公布。",keyH:"关键数字",keySub:"除非卡片另有说明，均为最新完整日。",chartH:"Base 走势",chartSub:"选择指标和范围，可切换 2D 和 3D。",compH:"每日交易量对比其他链",compSub:"Base 对比 Ethereum、Arbitrum、Optimism 和 Polygon。3D 中小的在前，Base 最高在后。",appsH:"按费用排名的热门应用",showAll:"显示全部应用",mileH:"里程碑",mileSub:"Base 总交易量迈向下一个十亿。",postH:"复制每日帖子",postSub:"你的语言的现成文本。仅复制，不会自动发布。",copy:"复制每日帖子",posterH:"下载海报",posterSub:"白色、黑色或蓝色。16:9 或方形，带 Base 方形标志。",weeklyH:"每周回顾",weeklySub:"最近 7 个完整日对比之前 7 天。",copyWeekly:"复制每周回顾",sourcesH:"数据来源",srcGtp:"交易量、活跃地址、TVL、稳定币、链费用、交易成本中位数、每秒 gas、应用费用、链对比。",srcLlama:"按费用排名的应用、DEX 交易量。",srcRpc:"最新区块、gas 价格和实时交易计数 (mainnet.base.org)。",srcBrand:"Base 方形标志和 Basemark，原样使用。",footNote:"数字在浏览器中实时获取。日期为数据日期（UTC）。"},
 ko:{refresh:"새로고침",dashboard:"대시보드",weekly:"주간 요약",liveLoading:"실시간 블록과 가스 불러오는 중…",heroH:"숫자로 보는 Base",heroSub:"최근 확정일과 오늘 지금까지의 실시간 수치.",todayEst:"오늘 지금까지 · 실시간 추정",todayEstNote:"시간별 데이터와 새 블록으로 추정한 값입니다. 공식 합계는 나중에 나옵니다.",keyH:"핵심 수치",keySub:"카드에 달리 적히지 않았다면 최근 확정일 기준입니다.",chartH:"시간에 따른 Base",chartSub:"지표와 범위를 고르세요. 2D와 3D를 바꿀 수 있습니다.",compH:"일일 거래량 vs 다른 체인",compSub:"Ethereum, Arbitrum, Optimism, Polygon과 비교한 Base. 3D에서는 작은 것이 앞, Base가 가장 높게 뒤에 있습니다.",appsH:"수수료 기준 상위 앱",showAll:"모든 앱 보기",mileH:"마일스톤",mileSub:"다음 10억을 향한 Base 총 거래량.",postH:"데일리 포스트 복사",postSub:"선택한 언어로 준비된 텍스트. 복사만 하며 자동 게시되지 않습니다.",copy:"데일리 포스트 복사",posterH:"포스터 다운로드",posterSub:"흰색, 검정 또는 파란색. 16:9 또는 정사각형, Base 사각 로고 포함.",weeklyH:"주간 요약",weeklySub:"최근 7개 확정일과 그 이전 7일 비교.",copyWeekly:"주간 요약 복사",sourcesH:"출처",srcGtp:"거래량, 활성 주소, TVL, 스테이블코인, 체인 수수료, 중간 거래 비용, 초당 가스, 앱 수수료, 체인 비교.",srcLlama:"수수료 기준 상위 앱, DEX 거래량.",srcRpc:"최신 블록, 가스 가격, 실시간 거래 카운트 (mainnet.base.org).",srcBrand:"공식 Base 사각 로고와 Basemark를 그대로 사용.",footNote:"수치는 브라우저에서 실시간으로 가져옵니다. 날짜는 UTC 기준 데이터 날짜입니다."},
 es:{refresh:"Actualizar",dashboard:"Panel",weekly:"Resumen semanal",liveLoading:"Cargando bloque y gas en vivo…",heroH:"Base en números",heroSub:"El último día final junto a hoy hasta ahora, en vivo.",todayEst:"Hoy hasta ahora · estimación en vivo",todayEstNote:"Estimación con datos por hora y bloques nuevos. El total oficial llega después.",keyH:"Cifras clave",keySub:"Último día final salvo que la tarjeta diga otra cosa.",chartH:"Base en el tiempo",chartSub:"Elige métrica y rango. Puedes cambiar entre 2D y 3D.",compH:"Transacciones diarias vs otras cadenas",compSub:"Base frente a Ethereum, Arbitrum, Optimism y Polygon. En 3D, el más pequeño delante y Base, el más alto, detrás.",appsH:"Apps principales por comisiones",showAll:"Mostrar todas las apps",mileH:"Hito",mileSub:"Transacciones totales de Base hacia el próximo mil millones.",postH:"Copiar publicación diaria",postSub:"Texto listo en tu idioma. Solo copiar, nada se publica solo.",copy:"Copiar publicación diaria",posterH:"Descargar póster",posterSub:"Blanco, negro o azul. 16:9 o cuadrado, con el logo cuadrado de Base.",weeklyH:"Resumen semanal",weeklySub:"Últimos 7 días finales frente a los 7 anteriores.",copyWeekly:"Copiar resumen semanal",sourcesH:"Fuentes",srcGtp:"transacciones, direcciones activas, TVL, stablecoins, comisiones de la cadena, coste medio por tx, gas por segundo, comisiones de apps y comparación de cadenas.",srcLlama:"apps por comisiones y volumen DEX.",srcRpc:"último bloque, precio del gas y conteo en vivo (mainnet.base.org).",srcBrand:"logo cuadrado de Base y Basemark oficiales, tal como se entregaron.",footNote:"Las cifras se cargan en vivo en tu navegador. Las fechas son las de los datos, en UTC."},
 ja:{refresh:"更新",dashboard:"ダッシュボード",weekly:"週間まとめ",liveLoading:"ライブブロックとガスを読み込み中…",heroH:"数字で見る Base",heroSub:"最新の確定日と、今日ここまでのライブ数値。",todayEst:"今日ここまで · ライブ推定",todayEstNote:"時間別データと新しいブロックからの推定です。公式合計は後で出ます。",keyH:"主要数値",keySub:"カードに記載がなければ最新の確定日です。",chartH:"Base の推移",chartSub:"指標と期間を選んでください。2D と 3D を切り替えられます。",compH:"1日の取引数 vs 他チェーン",compSub:"Ethereum、Arbitrum、Optimism、Polygon と比べた Base。3D では小さいものが前、Base が最も高く後ろです。",appsH:"手数料上位アプリ",showAll:"全アプリを表示",mileH:"マイルストーン",mileSub:"次の10億へ向けた Base の総取引数。",postH:"デイリーポストをコピー",postSub:"選んだ言語のテキスト。コピーだけで自動投稿はしません。",copy:"デイリーポストをコピー",posterH:"ポスターをダウンロード",posterSub:"白・黒・青。16:9 か正方形、Base の四角ロゴ入り。",weeklyH:"週間まとめ",weeklySub:"直近7確定日とその前7日の比較。",copyWeekly:"週間まとめをコピー",sourcesH:"出典",srcGtp:"取引数、アクティブアドレス、TVL、ステーブルコイン、チェーン手数料、取引コスト中央値、毎秒ガス、アプリ手数料、チェーン比較。",srcLlama:"手数料上位アプリ、DEX 出来高。",srcRpc:"最新ブロック、ガス価格、ライブ取引カウント (mainnet.base.org)。",srcBrand:"公式 Base 四角ロゴと Basemark をそのまま使用。",footNote:"数値はブラウザでライブ取得します。日付は UTC のデータ日付です。"},
 ar:{refresh:"تحديث",dashboard:"لوحة المعلومات",weekly:"ملخص الأسبوع",liveLoading:"جار تحميل الكتلة والغاز مباشرة…",heroH:"Base بالأرقام",heroSub:"آخر يوم نهائي بجانب اليوم حتى الآن مباشرة.",todayEst:"اليوم حتى الآن · تقدير مباشر",todayEstNote:"تقدير من البيانات بالساعة والكتل الجديدة. المجموع الرسمي يأتي لاحقا.",keyH:"الأرقام الأساسية",keySub:"آخر يوم نهائي ما لم تذكر البطاقة غير ذلك.",chartH:"Base عبر الوقت",chartSub:"اختر المؤشر والفترة. يمكنك التبديل بين 2D و3D.",compH:"المعاملات اليومية مقابل السلاسل الأخرى",compSub:"Base مقابل Ethereum وArbitrum وOptimism وPolygon. في 3D الأصغر في الأمام وBase الأعلى في الخلف.",appsH:"أفضل التطبيقات حسب الرسوم",showAll:"عرض كل التطبيقات",mileH:"إنجاز",mileSub:"إجمالي معاملات Base نحو المليار التالي.",postH:"نسخ منشور اليوم",postSub:"نص جاهز بلغتك. نسخ فقط، لا نشر تلقائي.",copy:"نسخ منشور اليوم",posterH:"تنزيل الملصق",posterSub:"أبيض أو أسود أو أزرق. 16:9 أو مربع، مع شعار Base المربع.",weeklyH:"ملخص الأسبوع",weeklySub:"آخر 7 أيام نهائية مقابل 7 قبلها.",copyWeekly:"نسخ ملخص الأسبوع",sourcesH:"المصادر",srcGtp:"المعاملات والعناوين النشطة وTVL والعملات المستقرة ورسوم السلسلة ووسيط تكلفة المعاملة والغاز بالثانية ورسوم التطبيقات ومقارنة السلاسل.",srcLlama:"التطبيقات حسب الرسوم وحجم DEX.",srcRpc:"آخر كتلة وسعر الغاز وعد المعاملات مباشرة (mainnet.base.org).",srcBrand:"شعار Base المربع وBasemark الرسميان كما هما.",footNote:"الأرقام تأتي مباشرة في متصفحك. التواريخ هي تواريخ البيانات بتوقيت UTC."},
 pt:{refresh:"Atualizar",dashboard:"Painel",weekly:"Resumo semanal",liveLoading:"Carregando bloco e gas ao vivo…",heroH:"Base em números",heroSub:"O último dia final ao lado de hoje até agora, ao vivo.",todayEst:"Hoje até agora · estimativa ao vivo",todayEstNote:"Estimativa com dados por hora e blocos novos. O total oficial vem depois.",keyH:"Números principais",keySub:"Último dia final, salvo indicação no cartão.",chartH:"Base ao longo do tempo",chartSub:"Escolha métrica e período. Alterne entre 2D e 3D.",compH:"Transações diárias vs outras redes",compSub:"Base contra Ethereum, Arbitrum, Optimism e Polygon. Em 3D, o menor na frente e a Base, a mais alta, atrás.",appsH:"Principais apps por taxas",showAll:"Mostrar todos os apps",mileH:"Marco",mileSub:"Total de transações da Base rumo ao próximo bilhão.",postH:"Copiar post diário",postSub:"Texto pronto no seu idioma. Só copiar, nada publica sozinho.",copy:"Copiar post diário",posterH:"Baixar pôster",posterSub:"Branco, preto ou azul. 16:9 ou quadrado, com o logo quadrado da Base.",weeklyH:"Resumo semanal",weeklySub:"Últimos 7 dias finais contra os 7 anteriores.",copyWeekly:"Copiar resumo semanal",sourcesH:"Fontes",srcGtp:"transações, endereços ativos, TVL, stablecoins, taxas da rede, custo mediano por tx, gas por segundo, taxas de apps e comparação de redes.",srcLlama:"apps por taxas e volume DEX.",srcRpc:"último bloco, preço do gas e contagem ao vivo (mainnet.base.org).",srcBrand:"logo quadrado da Base e Basemark oficiais, como fornecidos.",footNote:"Os números são buscados ao vivo no seu navegador. As datas são dos dados, em UTC."},
 fr:{refresh:"Actualiser",dashboard:"Tableau de bord",weekly:"Résumé hebdomadaire",liveLoading:"Chargement du bloc et du gas en direct…",heroH:"Base en chiffres",heroSub:"Le dernier jour final à côté d'aujourd'hui jusqu'ici, en direct.",todayEst:"Aujourd'hui jusqu'ici · estimation en direct",todayEstNote:"Estimation à partir des données horaires et des nouveaux blocs. Le total officiel vient plus tard.",keyH:"Chiffres clés",keySub:"Dernier jour final sauf mention sur la carte.",chartH:"Base dans le temps",chartSub:"Choisissez la métrique et la période. Basculez entre 2D et 3D.",compH:"Transactions quotidiennes vs autres chaînes",compSub:"Base face à Ethereum, Arbitrum, Optimism et Polygon. En 3D, le plus petit devant, Base le plus haut derrière.",appsH:"Meilleures apps par frais",showAll:"Afficher toutes les apps",mileH:"Étape",mileSub:"Transactions totales Base vers le prochain milliard.",postH:"Copier le post du jour",postSub:"Texte prêt dans votre langue. Copie seulement, rien ne se publie tout seul.",copy:"Copier le post du jour",posterH:"Télécharger l'affiche",posterSub:"Blanc, noir ou bleu. 16:9 ou carré, avec le logo carré Base.",weeklyH:"Résumé hebdomadaire",weeklySub:"Les 7 derniers jours finaux contre les 7 précédents.",copyWeekly:"Copier le résumé",sourcesH:"Sources",srcGtp:"transactions, adresses actives, TVL, stablecoins, frais de chaîne, coût médian par tx, gas par seconde, frais d'apps et comparaison des chaînes.",srcLlama:"apps par frais et volume DEX.",srcRpc:"dernier bloc, prix du gas et comptage en direct (mainnet.base.org).",srcBrand:"logo carré Base et Basemark officiels, tels que fournis.",footNote:"Les chiffres sont récupérés en direct dans votre navigateur. Les dates sont celles des données, en UTC."}
};
let lang=localStorage.getItem("bd-lang")||"en";
let theme=localStorage.getItem("bd-theme")||"light";
const state={series:{},hourly:{},feesApps:null,dex:null,mainRange:localStorage.getItem("bd-main-range")||"30d",compRange:localStorage.getItem("bd-comp-range")||"30d",
 mainMode:localStorage.getItem("bd-main-mode")||"2d",compMode:localStorage.getItem("bd-comp-mode")||"2d",mapMode:localStorage.getItem("bd-map-mode")||"2d",
 mapPeriod:localStorage.getItem("bd-map-period")||"1d",listPeriod:localStorage.getItem("bd-list-period")||"1d",
 metric:"txcount",postStyle:"short",posterBg:"white",liveBase:null,liveExtra:0,lastBlock:null,view3d:{main:{yaw:-.35,pitch:.55,zoom:1},comp:{yaw:-.35,pitch:.55,zoom:1},map:{yaw:0,pitch:.9}}};
function fmtInt(v){return v==null||isNaN(v)?"—":Math.round(v).toLocaleString("en-US")}
function fmtUSD(v){if(v==null||isNaN(v))return"—";const a=Math.abs(v);if(a>=1e9)return"$"+(v/1e9).toFixed(2)+"B";if(a>=1e6)return"$"+(v/1e6).toFixed(2)+"M";if(a>=1e3)return"$"+(v/1e3).toFixed(1)+"K";return"$"+v.toFixed(2)}
function fmtDate(ts){return new Date(ts).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"})}
function pct(cur,prev){if(cur==null||prev==null||prev===0)return null;return (cur-prev)/Math.abs(prev)*100}
function deltaHTML(p,suffix=" vs prev day"){if(p==null||isNaN(p))return"";const up=p>=0;return `<span class="${up?"up":"down"}">${up?"▲":"▼"} ${Math.abs(p).toFixed(1)}%</span>${suffix}`}
async function fetchJSON(url){const r=await fetch(url);if(!r.ok)throw new Error(url+" "+r.status);return r.json()}
function gtp(chain,metric){return fetchJSON(`https://api.growthepie.xyz/v1/metrics/chains/${chain}/${metric}.json`)}
function parseSeries(j){const ts=j.details.timeseries;const daily=(ts.daily?.data||[]).map(d=>({t:d[0],v:d[1]}));const hourly=(ts.hourly?.data||[]).map(d=>({t:d[0],v:d[1]}));return{daily,hourly,updated:j.last_updated_utc}}

async function loadData(){
 $("#status").textContent="Loading live data…";
 const jobs=[];
 for(const m of Object.keys(METRICS)) jobs.push(gtp("base",m).then(j=>{const p=parseSeries(j);state.series["base:"+m]=p.daily;state.hourly[m]=p.hourly}).catch(e=>console.warn(m,e)));
 for(const c of CHAINS.filter(c=>c.key!=="base")) jobs.push(gtp(c.key,"txcount").then(j=>{const p=parseSeries(j);state.series[c.key+":txcount"]=p.daily;state.hourly[c.key+":txcount"]=p.hourly}).catch(e=>console.warn(c.key,e)));
 jobs.push(fetchJSON("https://api.llama.fi/overview/fees/base?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=false").then(j=>state.feesApps=j).catch(e=>console.warn("fees",e)));
 jobs.push(fetchJSON("https://api.llama.fi/overview/dexs/base?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true").then(j=>state.dex=j).catch(e=>console.warn("dex",e)));
 await Promise.all(jobs);
 const ok=Object.keys(state.series).length;
 $("#status").textContent=ok?`Live data loaded · ${new Date().toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}`:"Data could not be loaded. Check your connection and tap Refresh.";
 renderAll();
}
function latest(metric,chain="base"){const s=state.series[chain+":"+metric]||[];return s[s.length-1]||null}
function prevOf(metric,chain="base"){const s=state.series[chain+":"+metric]||[];return s[s.length-2]||null}
function renderAll(){renderHero();renderCards();drawMain();drawComp();renderApps();renderMilestone();renderPost();renderWeekly();drawPoster()}
function renderHero(){
 const last=latest("txcount"),prev=prevOf("txcount");
 if(last){$("#heroFinalLabel").textContent="Transactions · "+fmtDate(last.t)+" · final";$("#heroFinal").textContent=fmtInt(last.v);
 $("#heroDelta").innerHTML=deltaHTML(pct(last.v,prev?.v));}
 const now=new Date();const dayStart=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate());
 const hrs=(state.hourly.txcount||[]).filter(d=>d.t>=dayStart);
 if(hrs.length){state.liveBase=hrs.reduce((a,d)=>a+d.v,0);updateLiveCounter()}
 else $("#heroLive").textContent="—";
}
function updateLiveCounter(){if(state.liveBase!=null)$("#heroLive").textContent=fmtInt(state.liveBase+state.liveExtra)}
function card(label,val,p,when){return `<div class="metric"><div class="label">${label}</div><div class="val">${val}</div><div>${deltaHTML(p)}</div><div class="when">${when||""}</div></div>`}
function renderCards(){
 const out=[];
 const add=(metric,label)=>{const l=latest(metric),p=prevOf(metric);if(l)out.push(card(label,METRICS[metric].fmt(l.v),pct(l.v,p?.v),fmtDate(l.t)+" · final"))};
 add("txcount","Daily transactions");add("daa","Active addresses");add("tvl","TVL / Total value secured");
 add("stables_mcap","Stablecoins");add("fees","Chain fees");add("app_revenue","App fees");
 if(state.dex)out.push(card("DEX volume (24h)",fmtUSD(state.dex.total24h),state.dex.change_1d,"DefiLlama · last 24h"));
 add("txcosts","Median tx cost");add("throughput","Gas per second (Mgas/s)");
 $("#metricCards").innerHTML=out.join("")||"<p>No metric data loaded yet.</p>";
}
/* ---------- charts ---------- */
function rangeData(daily,hourly,range){
 if(range==="today"){const cut=Date.now()-24*3600*1000;return{pts:(hourly||[]).filter(d=>d.t>=cut),hourly:true}}
 const days=parseInt(range);return{pts:(daily||[]).slice(-days),hourly:false};
}
function setupCanvas(cv){const r=cv.parentElement.getBoundingClientRect();const dpr=window.devicePixelRatio||1;
 cv.width=r.width*dpr;cv.height=r.height*dpr;const ctx=cv.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);return{ctx,w:r.width,h:r.height}}
function axisFmt(v){if(Math.abs(v)>=1e9)return(v/1e9).toFixed(1)+"B";if(Math.abs(v)>=1e6)return(v/1e6).toFixed(1)+"M";if(Math.abs(v)>=1e3)return(v/1e3).toFixed(0)+"K";if(Math.abs(v)<1&&v!==0)return v.toFixed(4);return Math.round(v).toLocaleString()}
function draw2D(cv,tip,seriesList,fmt){
 const{ctx,w,h}=setupCanvas(cv);const dark=theme==="dark";
 ctx.clearRect(0,0,w,h);ctx.fillStyle=dark?"#000":"#fff";ctx.fillRect(0,0,w,h);
 const all=seriesList.flatMap(s=>s.pts);if(!all.length){ctx.fillStyle=dark?"#fff":"#000";ctx.font="16px system-ui";ctx.fillText("No data for this range yet.",24,44);return}
 let min=Math.min(...all.map(d=>d.v)),max=Math.max(...all.map(d=>d.v));if(min===max){min*=0.9;max*=1.1}
 const padL=64,padR=18,padT=24,padB=38;const X=t=>{const ts=all.map(d=>d.t);return padL+(t-Math.min(...ts))/(Math.max(...ts)-Math.min(...ts)||1)*(w-padL-padR)};
 const Y=v=>padT+(max-v)/(max-min)*(h-padT-padB);
 ctx.strokeStyle=dark?"#2a2a2a":"#e3e3e3";ctx.fillStyle=dark?"#bbb":"#555";ctx.font="12px system-ui";
 for(let i=0;i<=4;i++){const v=min+(max-min)*i/4,y=Y(v);ctx.beginPath();ctx.moveTo(padL,y);ctx.lineTo(w-padR,y);ctx.stroke();ctx.fillText(axisFmt(v),8,y+4)}
 const t0=Math.min(...all.map(d=>d.t)),t1=Math.max(...all.map(d=>d.t));
 ctx.fillText(fmtDate(t0),padL,h-12);const end=fmtDate(t1);ctx.fillText(end,w-padR-ctx.measureText(end).width,h-12);
 for(const s of seriesList){if(!s.pts.length)continue;
  if(seriesList.length===1){ctx.beginPath();s.pts.forEach((d,i)=>i?ctx.lineTo(X(d.t),Y(d.v)):ctx.moveTo(X(d.t),Y(d.v)));
   ctx.lineTo(X(s.pts[s.pts.length-1].t),h-padB);ctx.lineTo(X(s.pts[0].t),h-padB);ctx.closePath();
   ctx.fillStyle="rgba(0,82,255,.14)";ctx.fill()}
  ctx.beginPath();s.pts.forEach((d,i)=>i?ctx.lineTo(X(d.t),Y(d.v)):ctx.moveTo(X(d.t),Y(d.v)));
  ctx.strokeStyle=s.color;ctx.lineWidth=s.color===BLUE?3:2;ctx.stroke();
  const last=s.pts[s.pts.length-1];ctx.fillStyle=s.color;ctx.beginPath();ctx.arc(X(last.t),Y(last.v),4,0,7);ctx.fill();
 }
 cv.onpointermove=e=>{const r=cv.getBoundingClientRect(),mx=e.clientX-r.left;
  let best=null;for(const s of seriesList)for(const d of s.pts){const dx=Math.abs(X(d.t)-mx);if(!best||dx<best.dx)best={dx,d,s}}
  if(best){tip.style.display="block";tip.style.left=Math.min(mx+14,w-190)+"px";tip.style.top="18px";
   tip.textContent=`${best.s.name} · ${fmtDate(best.d.t)} · ${fmt(best.d.v)}`}};
 cv.onpointerleave=()=>tip.style.display="none";
}
/* 3D: painter-sorted filled mountains / ribbon on black grid floor, no stars */
function draw3D(cv,seriesList,fmt,view){
 const{ctx,w,h}=setupCanvas(cv);ctx.fillStyle="#000";ctx.fillRect(0,0,w,h);
 const all=seriesList.flatMap(s=>s.pts);if(!all.length){ctx.fillStyle="#fff";ctx.font="16px system-ui";ctx.fillText("No data for this range yet.",24,44);return}
 const max=Math.max(...all.map(d=>d.v))||1;
 const t0=Math.min(...all.map(d=>d.t)),t1=Math.max(...all.map(d=>d.t));
 const lanes=seriesList.length;
 const proj=(x,y,z)=>{ // x 0..1 time, y 0..1 height, z lane depth
  const cx=x-.5,cz=z-(lanes-1)/2;
  const cy=Math.cos(view.yaw),sy=Math.sin(view.yaw),cp=Math.cos(view.pitch),sp=Math.sin(view.pitch);
  const rx=cx*cy-cz*.28*sy, rz=cx*sy+cz*.28*cy;
  const ry=y*cp-rz*sp, depth=y*sp+rz*cp;
  const scale=Math.min(w,h*1.5)*1.05*view.zoom;
  return{sx:w/2+rx*scale,sy:h*.78-ry*scale*.62,depth};
 };
 // grid floor
 ctx.strokeStyle="rgba(0,82,255,.35)";ctx.lineWidth=1;
 for(let i=0;i<=10;i++){const a=proj(i/10,0,-.6),b=proj(i/10,0,lanes-.4);ctx.beginPath();ctx.moveTo(a.sx,a.sy);ctx.lineTo(b.sx,b.sy);ctx.stroke();
  const c=proj(0,0,-.6+i*(lanes+.2)/10),d=proj(1,0,-.6+i*(lanes+.2)/10);ctx.beginPath();ctx.moveTo(c.sx,c.sy);ctx.lineTo(d.sx,d.sy);ctx.stroke()}
 // order lanes far -> near by projected depth of lane centre
 const order=seriesList.map((s,i)=>({s,i,depth:proj(.5,0,i).depth})).sort((a,b)=>a.depth-b.depth);
 for(const{s,i}of order){if(!s.pts.length)continue;
  ctx.beginPath();
  s.pts.forEach((d,j)=>{const p=proj((d.t-t0)/((t1-t0)||1),d.v/max,i);j?ctx.lineTo(p.sx,p.sy):ctx.moveTo(p.sx,p.sy)});
  const last=s.pts[s.pts.length-1],first=s.pts[0];
  let p=proj((last.t-t0)/((t1-t0)||1),0,i);ctx.lineTo(p.sx,p.sy);
  p=proj((first.t-t0)/((t1-t0)||1),0,i);ctx.lineTo(p.sx,p.sy);ctx.closePath();
  ctx.globalAlpha=.82;ctx.fillStyle=s.color;ctx.fill();ctx.globalAlpha=1;
  ctx.strokeStyle="#fff";ctx.lineWidth=1.4;ctx.beginPath();
  s.pts.forEach((d,j)=>{const q=proj((d.t-t0)/((t1-t0)||1),d.v/max,i);j?ctx.lineTo(q.sx,q.sy):ctx.moveTo(q.sx,q.sy)});ctx.stroke();
  const peak=s.pts.reduce((a,d)=>d.v>a.v?d:a,s.pts[0]);
  const lp=proj((peak.t-t0)/((t1-t0)||1),peak.v/max,i);
  ctx.font="bold 13px system-ui";ctx.fillStyle="#fff";
  const label=`${s.name} ${fmt(last.v)}`;const tw=ctx.measureText(label).width;
  ctx.fillText(label,Math.max(6,Math.min(lp.sx-tw/2,w-tw-6)),Math.max(18,lp.sy-10));
 }
 ctx.fillStyle="#bbb";ctx.font="12px system-ui";
 ctx.fillText(fmtDate(t0),14,h-12);const e=fmtDate(t1);ctx.fillText(e,w-14-ctx.measureText(e).width,h-12);
 ctx.fillText("Drag to rotate · pinch or scroll to zoom",14,22);
}
function attach3DControls(cv,view,redraw){
 let drag=null,pinch=null;
 cv.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY};cv.setPointerCapture(e.pointerId)};
 cv.onpointermove=e=>{if(!drag)return;view.yaw+=(e.clientX-drag.x)*.008;view.pitch=Math.max(.15,Math.min(1.25,view.pitch+(e.clientY-drag.y)*.006));drag={x:e.clientX,y:e.clientY};redraw()};
 cv.onpointerup=cv.onpointercancel=()=>drag=null;
 cv.onwheel=e=>{e.preventDefault();view.zoom=Math.max(.55,Math.min(2.2,view.zoom*(e.deltaY<0?1.08:.93)));redraw()};
 cv.ontouchmove=e=>{if(e.touches.length===2){e.preventDefault();const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
  if(pinch)view.zoom=Math.max(.55,Math.min(2.2,view.zoom*d/pinch));pinch=d;redraw()}};
 cv.ontouchend=()=>pinch=null;
}
function drawMain(){
 const m=state.metric,meta=METRICS[m];
 const daily=state.series["base:"+m]||[],hourly=state.hourly[m]||[];
 let{pts}=rangeData(daily,hourly,state.mainRange);
 let note="";
 if(state.mainRange==="today"&&meta.dailyOnly){pts=daily.slice(-1);note=`${meta.label} updates daily only, so Today shows the latest final day (${pts[0]?fmtDate(pts[0].t):"—"}), not invented hourly data.`}
 else if(state.mainRange==="today")note="Today = last 24 hours, hourly (UTC).";
 else note=`Last ${state.mainRange.replace("d","")} final days · latest ${pts.length?fmtDate(pts[pts.length-1].t):"—"}.`;
 $("#mainNote").textContent=note;
 const list=[{name:meta.label,color:BLUE,pts}];
 if(state.mainMode==="3d"){draw3D($("#mainCanvas"),list,meta.fmt,state.view3d.main);attach3DControls($("#mainCanvas"),state.view3d.main,drawMain)}
 else draw2D($("#mainCanvas"),$("#mainTip"),list,meta.fmt);
}
function drawComp(){
 // order smallest (by latest) front -> Base tallest back: lanes front-to-back ascending, Base forced last lane
 const built=CHAINS.map(c=>{
   const daily=state.series[c.key+":txcount"]||[];
   const hourly=c.key==="base"?(state.hourly.txcount||[]):(state.hourly[c.key+":txcount"]||[]);
   const{pts}=rangeData(daily,hourly,state.compRange);
   return{...c,pts,last:pts.length?pts[pts.length-1].v:0};
 });
 const others=built.filter(c=>c.key!=="base").sort((a,b)=>a.last-b.last);
 const ordered=[...others,built.find(c=>c.key==="base")];
 $("#compLegend").innerHTML=CHAINS.map(c=>`<span><i style="background:${c.color}"></i>${c.name}</span>`).join("");
 if(state.compMode==="3d"){draw3D($("#compCanvas"),ordered,v=>fmtInt(v),state.view3d.comp);attach3DControls($("#compCanvas"),state.view3d.comp,drawComp)}
 else draw2D($("#compCanvas"),$("#compTip"),ordered,v=>fmtInt(v));
}

/* ---------- apps ---------- */
function appsForPeriod(period){
 if(!state.feesApps?.protocols)return[];
 let rows;
 if(period==="15d"){
   const bd=state.feesApps.totalDataChartBreakdown||[];
   // last 15 complete days = entries before the final (partial/current) entry if present; use last 15 entries, compare previous 15
   const sumRange=arr=>{const m={};for(const[,obj]of arr)for(const[k,v]of Object.entries(obj))m[k]=(m[k]||0)+(v||0);return m};
   const cur=sumRange(bd.slice(-16,-1).length===15?bd.slice(-16,-1):bd.slice(-15));
   const prev=sumRange(bd.slice(-31,-16));
   const byName={};for(const p of state.feesApps.protocols)byName[p.displayName||p.name]=p;
   rows=Object.entries(cur).filter(([,v])=>v>0).map(([name,v])=>{const p=byName[name]||{};
     return{name,logo:p.logo||"",fees:v,change:prev[name]>0?pct(v,prev[name]):null}});
 }else{
   const key={ "1d":"total24h","7d":"total7d","30d":"total30d"}[period];
   const chKey={ "1d":"change_1d","7d":"change_7dover7d","30d":null}[period];
   rows=state.feesApps.protocols.filter(p=>(p[key]||0)>0).map(p=>({name:p.displayName||p.name,logo:p.logo||"",fees:p[key],change:chKey?p[chKey]:null}));
 }
 rows.sort((a,b)=>b.fees-a.fees);
 const total=rows.reduce((a,r)=>a+r.fees,0);
 rows.forEach((r,i)=>{r.rank=i+1;r.share=total?r.fees/total*100:0});
 return rows;
}
function renderApps(){
 const rows=appsForPeriod(state.mapPeriod);
 $("#appsCount").textContent=rows.length?`${rows.length} apps with fees · ${state.mapPeriod} · circle size = ${state.mapPeriod} fees · tap an app for details`:"App fees loading…";
 $("#appsSub").textContent=`Every app with fees circles Base. Circle size = ${state.mapPeriod} fees. Tap an app for details.`;
 const plane=$("#orbitPlane");plane.innerHTML="";
 const size=plane.parentElement.clientWidth||800;
 const rings=[8,16,28,44,70,110,180,300];
 let idx=0;
 rings.forEach((cap,ri)=>{
   const inRing=rows.slice(idx,idx+cap);if(!inRing.length)return;
   const radiusPct=11+ri*5.4; // % of container
   const ring=document.createElement("div");ring.className="ring";
   ring.style.width=ring.style.height=(radiusPct*2)+"%";plane.appendChild(ring);
   inRing.forEach((r,j)=>{
     const ang=(j/inRing.length)*Math.PI*2 - Math.PI/2 + ri*.35;
     const x=50+Math.cos(ang)*radiusPct, y=50+Math.sin(ang)*radiusPct;
     const maxFees=rows[0]?.fees||1;
     let d=Math.max(15,Math.min(62,14+48*Math.sqrt(r.fees/maxFees)));
     if(ri>=3)d=Math.min(d,30); if(ri>=5)d=Math.min(d,22);
     const b=document.createElement("button");b.className="app-dot";b.type="button";
     b.style.cssText=`left:${x}%;top:${y}%;width:${d}px;height:${d}px;z-index:${100-ri}`;
     b.title=`${r.rank}. ${r.name}`;
     b.innerHTML=r.logo?`<img src="${r.logo}" alt="" loading="lazy" onerror="this.remove()">`:"";
     b.onclick=()=>showAppDetail(r,state.mapPeriod);
     plane.appendChild(b);
     if(r.rank<=24){const s=document.createElement("span");s.className="app-rank";s.textContent=r.rank;
       s.style.cssText=`left:${x}%;top:calc(${y}% - ${d/2+2}px);z-index:${101-ri}`;plane.appendChild(s)}
     if(r.rank<=8){const s=document.createElement("span");s.className="app-name";s.textContent=r.name;
       s.style.cssText=`left:${x}%;top:calc(${y}% + ${d/2+3}px)`;plane.appendChild(s)}
   });
   idx+=cap;
 });
 applyMapTransform();
 renderTop10();renderAllApps(rows);
}
function applyMapTransform(){
 const plane=$("#orbitPlane");
 if(state.mapMode==="3d")plane.style.transform=`rotateX(${state.view3d.map.pitch*38}deg) rotateZ(${state.view3d.map.yaw*40}deg) scale(.92)`;
 else plane.style.transform="";
}
function showAppDetail(r,period){
 const el=$("#appDetail");el.hidden=false;
 el.innerHTML=`<strong>${r.rank}. ${r.name}</strong> · ${period} fees <strong>${fmtUSD(r.fees)}</strong> · share ${r.share.toFixed(2)}%`+
  (r.change!=null?` · ${deltaHTML(r.change," vs previous period")}`:" · no percent change from source for this period");
 el.scrollIntoView({behavior:"smooth",block:"nearest"});
}
function renderAllApps(rows){
 const q=($("#appSearch").value||"").toLowerCase();
 const list=q?rows.filter(r=>r.name.toLowerCase().includes(q)):rows;
 $("#allApps").innerHTML=list.slice(0,400).map(r=>`<button type="button" data-rank="${r.rank}"><span>${r.rank}. ${r.name}</span><span>${fmtUSD(r.fees)}</span></button>`).join("")||"<p>No app matches.</p>";
 $$("#allApps button").forEach(b=>b.onclick=()=>{const r=rows.find(x=>x.rank==b.dataset.rank);if(r)showAppDetail(r,state.mapPeriod)});
 if(q)$("#allApps").hidden=false;
}
function renderTop10(){
 const rows=appsForPeriod(state.listPeriod).slice(0,10);
 $("#listH").textContent=`Top 10 apps · ${state.listPeriod}`;
 $("#top10").innerHTML=rows.map(r=>`<li><span class="rank">${r.rank}</span>${r.logo?`<img src="${r.logo}" alt="" loading="lazy" onerror="this.remove()">`:""}<span class="nm">${r.name}</span><span class="fee">${fmtUSD(r.fees)}</span><span>${r.change!=null?deltaHTML(r.change,""):""}</span></li>`).join("")||"<li>Loading…</li>";
}
/* ---------- milestone / post / weekly / poster ---------- */
function renderMilestone(){
 const s=state.series["base:txcount"]||[];if(!s.length)return;
 const total=s.reduce((a,d)=>a+d.v,0);const next=Math.ceil((total+1)/1e9)*1e9;const prev=next-1e9;
 const p=(total-prev)/1e9*100;
 $("#mileFill").style.width=p.toFixed(1)+"%";
 $("#mileText").innerHTML=`<strong>${fmtInt(total)}</strong> total transactions · ${p.toFixed(1)}% of the way from ${prev/1e9}B to ${next/1e9}B · ${fmtInt(next-total)} to go (sum of daily data to ${fmtDate(s[s.length-1].t)})`;
}
function postNumbers(){
 const tx=latest("txcount"),daa=latest("daa"),tvl=latest("tvl"),st=latest("stables_mcap"),fees=latest("fees"),cost=latest("txcosts");
 const rows=appsForPeriod("1d");
 return{date:tx?fmtDate(tx.t):"",tx:tx?.v,txPct:pct(tx?.v,prevOf("txcount")?.v),daa:daa?.v,tvl:tvl?.v,st:st?.v,fees:fees?.v,cost:cost?.v,
  dex:state.dex?.total24h,topApp:rows[0]?.name,topAppFees:rows[0]?.fees};
}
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
function renderPost(){
 const n=postNumbers();if(!n.tx){$("#postText").value="";return}
 const t=POST_I18N[lang]||POST_I18N.en;
 const p=n.txPct!=null?` (${n.txPct>=0?"+":""}${n.txPct.toFixed(1)}% ${t.vs})`:"";
 let txt="";
 if(state.postStyle==="short")txt=`${t.did} ${fmtInt(n.tx)} ${t.txOn} ${n.date}${p}.\n\n${t.aa}: ${fmtInt(n.daa)}. ${t.cost}: $${Number(n.cost).toFixed(4)}.\n\nbasedashboard.me`;
 else if(state.postStyle==="data")txt=`${t.title} · ${n.date}\n\n${t.tx}: ${fmtInt(n.tx)}${p}\n${t.aa}: ${fmtInt(n.daa)}\n${t.tvl}: ${fmtUSD(n.tvl)}\n${t.st}: ${fmtUSD(n.st)}\n${t.fees}: ${fmtUSD(n.fees)}\n${t.leader}: ${n.topApp} (${fmtUSD(n.topAppFees)})\n${t.dex}: ${fmtUSD(n.dex)}\n${t.cost}: $${Number(n.cost).toFixed(4)}\n\nbasedashboard.me`;
 else txt=`${t.story1}\n\n${n.date} · Base ${t.story2} ${fmtInt(n.tx)} transactions${p}, ${t.story3} ${fmtInt(n.daa)} ${t.story4} $${Number(n.cost).toFixed(4)}.\n\n${t.story5} ${fmtUSD(n.tvl)} ${t.story6} ${fmtUSD(n.st)}, ${t.story7} ${n.topApp} ${t.story8}\n\nbasedashboard.me`;
 $("#postText").value=txt;
}
function weeklyData(){
 const s=state.series["base:txcount"]||[];if(s.length<14)return null;
 const last7=s.slice(-7),prev7=s.slice(-14,-7);
 const sum=a=>a.reduce((x,d)=>x+d.v,0);
 const daa=(state.series["base:daa"]||[]).slice(-7);
 const fees=(state.series["base:fees"]||[]).slice(-7);
 return{from:fmtDate(last7[0].t),to:fmtDate(last7[6].t),tx:sum(last7),txPct:pct(sum(last7),sum(prev7)),
  daaAvg:daa.length?sum(daa)/daa.length:null,fees:sum(fees),tvl:latest("tvl")?.v,st:latest("stables_mcap")?.v};
}
function renderWeekly(){
 const w=weeklyData();if(!w)return;
 $("#recapCard").innerHTML=`<img src="assets/Base_square_blue.svg" alt="Base"><br><strong>Base weekly recap</strong><br>${w.from} – ${w.to}<br>`+
  `Transactions: <strong>${fmtInt(w.tx)}</strong> ${deltaHTML(w.txPct," vs previous 7 days")}<br>`+
  `Active addresses (daily avg): <strong>${fmtInt(w.daaAvg)}</strong><br>Chain fees: <strong>${fmtUSD(w.fees)}</strong><br>`+
  `TVL: <strong>${fmtUSD(w.tvl)}</strong> · Stablecoins: <strong>${fmtUSD(w.st)}</strong>`;
 $("#weeklyText").value=`Base weekly recap · ${w.from} – ${w.to}\n\nTransactions: ${fmtInt(w.tx)} (${w.txPct>=0?"+":""}${w.txPct.toFixed(1)}% vs previous 7 days)\nActive addresses (daily avg): ${fmtInt(w.daaAvg)}\nChain fees: ${fmtUSD(w.fees)}\nTVL: ${fmtUSD(w.tvl)}\nStablecoins: ${fmtUSD(w.st)}\n\nbasedashboard.me`;
}
async function copyText(text,noteEl){
 try{await navigator.clipboard.writeText(text);noteEl.textContent="Copied."}
 catch(e){const ta=noteEl.id==="copyNote"?$("#postText"):$("#weeklyText");ta.focus();ta.select();
  let ok=false;try{ok=document.execCommand("copy")}catch(_){}
  noteEl.textContent=ok?"Copied.":"Copy did not work here — the text is selected, long-press or Ctrl+C to copy."}
}
const logoImgs={};
function loadImg(src){return new Promise(res=>{if(logoImgs[src])return res(logoImgs[src]);const i=new Image();i.onload=()=>{logoImgs[src]=i;res(i)};i.onerror=()=>res(null);i.src=src})}
async function drawPoster(targetW,targetH,forDownload){
 const cv=forDownload?document.createElement("canvas"):$("#posterCanvas");
 const W=targetW||1600,H=targetH||900;cv.width=W;cv.height=H;
 const ctx=cv.getContext("2d");const bg=state.posterBg;
 ctx.fillStyle=bg==="white"?"#fff":bg==="black"?"#000":BLUE;ctx.fillRect(0,0,W,H);
 const fg=bg==="white"?"#000":"#fff";ctx.fillStyle=fg;
 const n=postNumbers();
 const logoSrc=bg==="blue"?"assets/Base_square_white.svg":"assets/Base_square_blue.svg";
 const logo=await loadImg(logoSrc);
 const ls=Math.round(W*.075);
 if(logo){if(bg==="black"){ctx.strokeStyle="#fff";ctx.lineWidth=3;ctx.strokeRect(W*.06-4,H*.07-4,ls+8,ls+8)}ctx.drawImage(logo,W*.06,H*.07,ls,ls)}
 ctx.textBaseline="top";
 ctx.font=`800 ${Math.round(W*.045)}px system-ui`;ctx.fillText("Base in numbers",W*.06,H*.07+ls+H*.035);
 ctx.font=`500 ${Math.round(W*.024)}px system-ui`;ctx.globalAlpha=.85;ctx.fillText(n.date+" · final day",W*.06,H*.07+ls+H*.11);ctx.globalAlpha=1;
 const lines=[["Transactions",fmtInt(n.tx)],["Active addresses",fmtInt(n.daa)],["TVL",fmtUSD(n.tvl)],["Stablecoins",fmtUSD(n.st)],["Median tx cost","$"+Number(n.cost||0).toFixed(4)]];
 let y=H*.07+ls+H*.20;const step=(H-y-H*.14)/lines.length;
 for(const[k,v]of lines){ctx.font=`600 ${Math.round(W*.023)}px system-ui`;ctx.globalAlpha=.8;ctx.fillText(k.toUpperCase(),W*.06,y);
  ctx.globalAlpha=1;ctx.font=`800 ${Math.round(W*.04)}px system-ui`;ctx.fillText(v,W*.06,y+W*.028);y+=step}
 ctx.font=`700 ${Math.round(W*.026)}px system-ui`;ctx.fillText("basedashboard.me",W*.06,H-H*.085);
 return cv;
}
async function downloadPoster(w,h,name){const cv=await drawPoster(w,h,true);
 const a=document.createElement("a");a.download=name;a.href=cv.toDataURL("image/png");a.click()}
/* ---------- live RPC ---------- */
async function rpc(method,params=[]){
 const r=await fetch("https://mainnet.base.org",{method:"POST",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})});
 if(!r.ok)throw new Error("RPC "+r.status);const j=await r.json();if(j.error)throw new Error(j.error.message);return j.result;
}
async function pollLive(){
 try{
  const[blockHex,gasHex]=await Promise.all([rpc("eth_blockNumber"),rpc("eth_gasPrice")]);
  const block=parseInt(blockHex,16),gas=parseInt(gasHex,16)/1e9;
  if(state.lastBlock!=null&&block>state.lastBlock&&block-state.lastBlock<=20){
    for(let b=state.lastBlock+1;b<=block;b++){
      try{const blk=await rpc("eth_getBlockByNumber",["0x"+b.toString(16),false]);
        if(blk?.transactions)state.liveExtra+=blk.transactions.length;}catch(e){}
    }
    updateLiveCounter();
  }
  state.lastBlock=block;
  $("#liveText").textContent=`Live · Block #${block.toLocaleString("en-US")} · Gas ${gas.toFixed(3)} gwei`;
 }catch(e){$("#liveText").textContent="Live block unavailable right now (Base RPC). Daily data below still works."}
}
/* ---------- controls / i18n / theme ---------- */
function applyLang(){
 const dict=I18N[lang]||I18N.en;
 $$("[data-i18n]").forEach(el=>{const k=el.dataset.i18n;if(dict[k])el.textContent=dict[k]});
 document.documentElement.lang=lang;document.documentElement.dir=lang==="ar"?"rtl":"ltr";
 $("#langSel").value=lang;localStorage.setItem("bd-lang",lang);
}
function applyTheme(){
 document.documentElement.dataset.theme=theme;localStorage.setItem("bd-theme",theme);
 $("#themeBtn").textContent=theme==="dark"?"Light":"Dark";
}
function segButtons(container,items,current,onPick){
 container.innerHTML=items.map(([v,l])=>`<button type="button" data-v="${v}" class="${v===current?"active":""}">${l}</button>`).join("");
 container.querySelectorAll("button").forEach(b=>b.onclick=()=>{container.querySelectorAll("button").forEach(x=>x.classList.toggle("active",x===b));onPick(b.dataset.v)});
}
function initControls(){
 const ranges=[["today","Today"],["7d","7d"],["30d","30d"],["90d","90d"],["180d","180d"],["365d","365d"]];
 $$(".ranges").forEach(c=>{const which=c.dataset.chart;
   segButtons(c,ranges,which==="main"?state.mainRange:state.compRange,v=>{
     if(which==="main"){state.mainRange=v;localStorage.setItem("bd-main-range",v);drawMain()}
     else{state.compRange=v;localStorage.setItem("bd-comp-range",v);drawComp()}})});
 $$(".mode[data-chart]").forEach(c=>{const which=c.dataset.chart;
   const cur=which==="main"?state.mainMode:state.compMode;
   c.querySelectorAll("button").forEach(b=>{b.classList.toggle("active",b.dataset.mode===cur);
     b.onclick=()=>{c.querySelectorAll("button").forEach(x=>x.classList.toggle("active",x===b));
       if(which==="main"){state.mainMode=b.dataset.mode;localStorage.setItem("bd-main-mode",b.dataset.mode);drawMain()}
       else{state.compMode=b.dataset.mode;localStorage.setItem("bd-comp-mode",b.dataset.mode);drawComp()}}})});
 const periods=[["1d","1d"],["7d","7d"],["15d","15d"],["30d","30d"]];
 segButtons($("#mapPeriods"),periods,state.mapPeriod,v=>{state.mapPeriod=v;localStorage.setItem("bd-map-period",v);renderApps()});
 segButtons($("#listPeriods"),periods,state.listPeriod,v=>{state.listPeriod=v;localStorage.setItem("bd-list-period",v);renderTop10()});
 $$("#mapMode button").forEach(b=>{b.classList.toggle("active",b.dataset.mode===state.mapMode);
   b.onclick=()=>{$$("#mapMode button").forEach(x=>x.classList.toggle("active",x===b));state.mapMode=b.dataset.mode;localStorage.setItem("bd-map-mode",b.dataset.mode);applyMapTransform()}});
 // drag to rotate orbit in 3D
 let drag=null;const orbit=$("#orbit");
 orbit.addEventListener("pointerdown",e=>{if(state.mapMode==="3d"&&!e.target.closest(".app-dot"))drag={x:e.clientX,y:e.clientY}});
 orbit.addEventListener("pointermove",e=>{if(!drag)return;state.view3d.map.yaw+=(e.clientX-drag.x)*.01;
   state.view3d.map.pitch=Math.max(0,Math.min(1.4,state.view3d.map.pitch+(e.clientY-drag.y)*.008));drag={x:e.clientX,y:e.clientY};applyMapTransform()});
 orbit.addEventListener("pointerup",()=>drag=null);
 $("#metricSel").onchange=e=>{state.metric=e.target.value;drawMain()};
 $("#appSearch").oninput=()=>renderAllApps(appsForPeriod(state.mapPeriod));
 $("#showAllBtn").onclick=()=>{const el=$("#allApps");el.hidden=!el.hidden};
 $$("#postStyles button").forEach(b=>b.onclick=()=>{$$("#postStyles button").forEach(x=>x.classList.toggle("active",x===b));state.postStyle=b.dataset.style;renderPost()});
 $$("#posterBg button").forEach(b=>b.onclick=()=>{$$("#posterBg button").forEach(x=>x.classList.toggle("active",x===b));state.posterBg=b.dataset.bg;drawPoster()});
 $("#copyBtn").onclick=()=>copyText($("#postText").value,$("#copyNote"));
 $("#copyWeeklyBtn").onclick=()=>copyText($("#weeklyText").value,$("#copyWeeklyNote"));
 $("#poster169").onclick=()=>downloadPoster(1600,900,"basedashboard-poster-16x9.png");
 $("#posterSq").onclick=()=>downloadPoster(1080,1080,"basedashboard-poster-square.png");
 $("#refreshBtn").onclick=()=>{state.liveExtra=0;loadData();pollLive()};
 $("#themeBtn").onclick=()=>{theme=theme==="dark"?"light":"dark";applyTheme();drawMain();drawComp();renderApps()};
 $("#langSel").onchange=e=>{lang=e.target.value;applyLang();renderPost()};
 $("#tabDash").onclick=()=>switchTab("dash");$("#tabWeekly").onclick=()=>switchTab("weekly");
 let rz;window.addEventListener("resize",()=>{clearTimeout(rz);rz=setTimeout(()=>{drawMain();drawComp();renderApps()},200)});
}
function switchTab(which){
 $("#viewDash").hidden=which!=="dash";$("#viewWeekly").hidden=which!=="weekly";
 $("#tabDash").classList.toggle("active",which==="dash");$("#tabWeekly").classList.toggle("active",which==="weekly");
 if(which==="dash"){drawMain();drawComp();renderApps()}
}
applyLang();applyTheme();initControls();
loadData();pollLive();setInterval(pollLive,4000);
