// Arabic home page /ar/ (static). The main homepage (/) is the app's landing, which picks its language in the browser and is
// served to crawlers in Hebrew, so Arabic searchers had no Arabic page about the app itself: /ar/ was a 404, and Arabic food,
// calculator and guide pages had no Arabic hub to link up to. Paired with / by hreflang (he ↔ ar). Used by build.js.
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const SITE='https://www.nextrep.co.il';
const PATH='/ar/';
const TITLE='NextRep | تطبيق تمارين وتغذية وحساب السعرات بالعربية';
const DESC='برنامج تمارين شخصي يعرف كم ترفع في كل مجموعة، حساب السعرات من صورة الطبق، وماكس مدرب ذكاء اصطناعي بالعربية يعرف أرقامك. أول 7 أيام مجانية، على الآيفون والأندرويد.';
const FEATURES=[
 ['برنامج تمارين يعرف كم ترفع','بعد كل تمرين يحسب التطبيق الوزن والتكرارات للمرة القادمة، فتتقدم أسبوعًا بعد أسبوع بدل أن تكرر نفس الأرقام. برامج للمبتدئين والمتقدمين، في النادي أو في البيت.'],
 ['السعرات من صورة الطبق','صوّر وجبتك واحصل على السعرات والبروتين والكربوهيدرات والدهون خلال ثوانٍ، أو ابحث في قاعدة بيانات تضم آلاف الأطعمة بمقادير منزلية مثل الكوب والملعقة والحبة.'],
 ['ماكس، مدربك في جيبك','ماكس مدرب ذكاء اصطناعي يعرف كل مجموعة ووجبة ووزن لك. لا نصائح عامة من الإنترنت، بل إجابات مبنية على أرقامك أنت، بالعربية.'],
];
const FAQ=[
 ['هل تطبيق NextRep متوفر باللغة العربية؟','نعم. التطبيق كله بالعربية: التمارين، التغذية، الإحصائيات وماكس المدرب. يمكن التبديل بين العربية والعبرية والإنجليزية في أي وقت.'],
 ['هل التطبيق مجاني؟','التنزيل مجاني، وأول 7 أيام مجانية مع كل الميزات. بعد ذلك تختار اشتراكًا شهريًا أو سنويًا، ويمكنك الإلغاء في أي وقت. الحاسبات وجدول السعرات والأدلة في هذا الموقع مجانية دائمًا.'],
 ['على أي أجهزة يعمل؟','على الآيفون من App Store وعلى الأندرويد من Google Play. تمارينك وبياناتك محفوظة في حسابك وتنتقل معك إلى أي جهاز جديد.'],
 ['هل يناسب المبتدئين؟','نعم. تختار هدفك (خسارة وزن، بناء عضل أو لياقة) وعدد أيام التمرين، ويبني التطبيق برنامجًا يبدأ من مستواك ويرفع الحمل تدريجيًا.'],
];
function page(HEAD,FOOT,guides){
  const alts=[['he','/'],['ar',PATH]];
  const app={"@context":"https://schema.org","@type":"MobileApplication","name":"NextRep","url":SITE+PATH,"description":DESC,"operatingSystem":"iOS, Android","applicationCategory":"HealthApplication","inLanguage":["ar","he","en"],"image":SITE+"/icon-512.png","offers":{"@type":"Offer","price":"0","priceCurrency":"ILS"},"publisher":{"@type":"Organization","name":"NextRep","url":SITE+"/"}};
  const faq={"@context":"https://schema.org","@type":"FAQPage","mainEntity":FAQ.map(([q,a])=>({"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}}))};
  const tools=[['/ar/calc/','حاسبة السعرات اليومية','كم سعرة تحتاج يوميًا حسب العمر والطول والوزن والنشاط'],['/ar/calc/bmi','حاسبة BMI','مؤشر كتلة الجسم والوزن المثالي حسب الطول والعمر'],['/ar/calc/protein','حاسبة البروتين','كم غرام بروتين تحتاج يوميًا لبناء العضلات'],['/ar/food/','جدول السعرات الحرارية','السعرات والقيم الغذائية لآلاف الأطعمة بمقادير منزلية']];
  const list=items=>`<div class="card list">${items.map(([href,t,d])=>`<a href="${href}" style="flex-direction:column;align-items:flex-start;gap:2px"><span style="font-weight:700">${esc(t)}</span><span style="font-size:13px;color:var(--mut)">${esc(d)}</span></a>`).join('')}</div>`;
  const cta=`<div class="cta"><img src="/img/kobi-happy.svg" alt=""><div style="flex:1"><b>NextRep</b><span>التنزيل مجاني، وأول 7 أيام مجانية مع كل الميزات.</span></div><a href="/?utm_source=seo&utm_medium=ar_home">ابدأ مجانًا</a></div>`;
  return HEAD('ar',TITLE,DESC,PATH,alts,`<script type="application/ld+json">${JSON.stringify([app,faq])}</script><style>.feat h2{font-size:18px;margin:0 0 6px}.feat p{margin:0;color:var(--mut);font-size:15px;line-height:1.6}</style>`)+
  `<h1>تطبيق تمارين وتغذية بالعربية</h1><div class="sub">NextRep يجمع برنامج التمارين وحساب السعرات ومدربًا شخصيًا بالذكاء الاصطناعي في تطبيق واحد، بالعربية.</div>
${FEATURES.map(([h,p])=>`<div class="card feat"><h2>${esc(h)}</h2><p>${esc(p)}</p></div>`).join('')}
${cta}
<h2 style="margin-top:18px">أدوات مجانية</h2>${list(tools)}
${guides.length?`<h2 style="margin-top:18px">أدلة</h2>${list(guides.map(g=>[g.path,g.title,g.desc]))}`:''}
<h2 style="margin-top:18px">أسئلة شائعة</h2><div class="card faq">${FAQ.map(([q,a])=>`<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>`+FOOT('ar',alts);
}
module.exports={page,PATH};
