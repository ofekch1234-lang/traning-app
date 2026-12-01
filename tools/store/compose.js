// Store screenshots, direction A (bold colour blocks + one enlarged detail). node final.js he|en
// Output: v2/out/<lang>-N.png at 1320x2868 (App Store 6.9") and v2/out/play-<lang>-N.png at 1320x2640 (Google Play, 2:1 limit)
const {chromium}=require('playwright'); const fs=require('fs'); const path=require('path');
const D=path.resolve(__dirname,'..'), F=D+'/fnt/node_modules/@fontsource/heebo/files/', IMG=D+'/../natwt/img/';
const LANG=process.argv[2]||'he', RTL=LANG==='he';
const b64=f=>fs.readFileSync(f).toString('base64');
const font=`@font-face{font-family:H;font-weight:900;src:url(data:font/woff2;base64,${b64(F+'heebo-hebrew-900-normal.woff2')})}
@font-face{font-family:H;font-weight:900;src:url(data:font/woff2;base64,${b64(F+'heebo-latin-800-normal.woff2')});unicode-range:U+0000-00FF}
@font-face{font-family:H;font-weight:500;src:url(data:font/woff2;base64,${b64(F+'heebo-hebrew-500-normal.woff2')})}
@font-face{font-family:H;font-weight:500;src:url(data:font/woff2;base64,${b64(F+'heebo-latin-500-normal.woff2')});unicode-range:U+0000-00FF}`;
const raw=k=>`data:image/png;base64,${b64(D+'/raw2/'+LANG+'-'+k+'.png')}`;
const max=`data:image/svg+xml;base64,${b64(IMG+'kobi-happy.svg')}`;
const LIME='#C6FF3D', INK='#0B0D08';
// [screen, headline line 1, headline line 2, sub, callout big, callout small, callout colour, background, phone tilt, callout side/top]
const T={he:[
 ['home','די לנחש','בחדר כושר.','תוכנית אישית ומאמן AI שמלווה אותך','7 ימים חינם','','ink','lime',-4,['l',238,7]],
 ['active2','כמה להרים','היום?','מקס זוכר כל סט ואומר לך','80 ק״ג × 10','30 בכל צד + מוט 20','lime','dark',0,['r',432,-3]],
 ['plates','כמה פלטות','בכל צד?','המוט נבנה מול העיניים','20 + 10','בכל צד, והמוט מוכן','white','glow',3,['l',560,-5]],
 ['scan','די לספור','קלוריות.','מצלמים את הצלחת, וזה נרשם לבד','543 קק״ל','56 ג׳ חלבון · נרשם ✓','white','dark',-3,['l',604,-4]],
 ['recipe','נמאס מחזה עוף','ואורז?','217 מתכונים בכמויות שמתאימות לך','692 קק״ל','64 ג׳ חלבון · 40 דק׳','ink','lime',3,['l',470,-5]],
 ['coach','מאמן אישי','בכיס שלך.','שואלים את מקס מתי שרוצים','עונה בשניות','ומכיר את המספרים שלך','lime','glow',-3,['r',792,4]],
 ['progress','תקוע על','אותו משקל?','רואים מה התקדם, ומה הצעד הבא','‎−2.4 ק״ג','בדרך ליעד: 76 ק״ג','lime','dark',0,['l',612,-4]]]};
 T.en=[
 ['home','Stop guessing','at the gym.','A personal plan and your own AI coach','7 days free','','ink','lime',4,['r',238,-7]],
 ['active2','How much','to lift today?','Max remembers every set and tells you','80 kg × 10','30 per side + 20 kg bar','lime','dark',0,['l',432,3]],
 ['plates','Which plates','on each side?','The bar builds itself on screen','20 + 10','per side, and the bar is ready','white','glow',-3,['r',560,5]],
 ['scan','Stop counting','calories.','Snap your plate and it logs itself','543 kcal','56 g protein · logged ✓','white','dark',3,['r',604,4]],
 ['recipe','Tired of chicken','and rice?','217 recipes in portions that fit you','692 kcal','64 g protein · 40 min','ink','lime',-3,['r',470,5]],
 ['coach','A personal coach','in your pocket.','Ask Max whenever you want','Answers in seconds','and knows your numbers','lime','glow',3,['l',772,-4]],
 ['progress','Stuck at the','same weight?','See what improved, and the next step','−2.4 kg','on the way to 76 kg','lime','dark',0,['r',612,4]]];
const css=(H)=>`${font} html,body{margin:0;width:430px;height:${H}px;overflow:hidden} body{font-family:H,sans-serif;position:relative;direction:${RTL?'rtl':'ltr'}}
.ph{position:absolute;left:50px;width:330px;height:714px;border-radius:52px;background:#050604;padding:9px;box-shadow:0 0 0 1.5px rgba(255,255,255,.14),0 40px 90px rgba(0,0,0,.6)}
.ph img{width:100%;height:100%;border-radius:44px;object-fit:cover;object-position:top;display:block}
.h{position:absolute;left:18px;right:18px;top:${H>900?50:40}px;text-align:center;font-weight:900;line-height:1.03;letter-spacing:-1px;white-space:nowrap}
.s{position:absolute;left:26px;right:26px;text-align:center;font-weight:500;font-size:19px;line-height:1.3}
.call{position:absolute;z-index:5;border-radius:22px;padding:13px 18px 12px;font-weight:900;font-size:31px;line-height:1.05;box-shadow:0 22px 50px rgba(0,0,0,.5);white-space:nowrap}
.call small{display:block;font-weight:500;font-size:14.5px;opacity:.82;margin-top:4px}`;
const frame=(t,H)=>{ const [k,a,b,s,cb,cs,cc,bgk,tilt,[side,top,rot]]=t; const lime=bgk==='lime';
  const bg=lime?LIME:bgk==='glow'?INK:'radial-gradient(120% 60% at 50% 0%,#263010 0%,#0B0D08 60%)';
  const len=Math.max(a.length,b.length), fs=len>15?41:len>12?47:len>10?52:58, y0=H>900?0:-14;
  const colors={ink:[INK,LIME],lime:[LIME,INK],white:['#fff',INK]}[cc];
  return `<body style="background:${bg}"><style>${css(H)}</style>
   ${bgk==='glow'?`<div style="position:absolute;left:-60px;top:${300+y0}px;width:560px;height:560px;border-radius:50%;background:${LIME};filter:blur(150px);opacity:.22"></div>`:''}
   <div class="h" style="color:${lime?INK:'#fff'};font-size:${fs}px">${a}<br><span style="color:${lime?INK:LIME}">${b}</span></div>
   <div class="s" style="top:${(H>900?50:40)+fs*2.06+14}px;color:${lime?'#1c2408':'#C9D0C8'}">${s}</div>
   <div class="ph" style="top:${264+y0}px;transform:rotate(${tilt}deg)"><img src="${raw(k)}"></div>
   <div class="call" style="${side==='l'?'left:10px':'right:10px'};top:${top+y0}px;background:${colors[0]};color:${colors[1]};transform:rotate(${rot}deg)${cs?'':';font-size:24px;padding:11px 18px'}">${cb}${cs?`<small>${cs}</small>`:''}</div>
   ${k==='home'?`<img src="${max}" style="position:absolute;z-index:6;${RTL?'left':'right'}:6px;top:${H-190}px;width:128px;filter:drop-shadow(0 16px 30px rgba(0,0,0,.5))">`:''}</body>`; };
(async()=>{ const br=await chromium.launch(); fs.mkdirSync(__dirname+'/out',{recursive:true});
  for(const [H,pre] of [[934,''],[860,'play-']]){ const p=await br.newPage({viewport:{width:430,height:H},deviceScaleFactor:1320/430});
    for(let i=0;i<T[LANG].length;i++){ await p.setContent(`<html dir="${RTL?'rtl':'ltr'}">${frame(T[LANG][i],H)}</html>`); await p.waitForTimeout(300);
      await p.screenshot({path:`${__dirname}/out/${pre}${LANG}-${i+1}.png`,clip:{x:0,y:0,width:430,height:H===934?2868*430/1320:860}}); } await p.close(); }
  const im=f=>`data:image/png;base64,${b64(__dirname+'/out/'+f)}`; const n=T[LANG].length;
  const q=await br.newPage({viewport:{width:1640,height:1500},deviceScaleFactor:1});
  await q.setContent(`<html><style>body{margin:0;background:#17191a;padding:20px} .r{display:flex;gap:16px;flex-wrap:wrap;direction:${RTL?'rtl':'ltr'}} .r img{width:385px;border-radius:16px}</style><div class="r">${[...Array(n)].map((_,i)=>`<img src="${im(LANG+'-'+(i+1)+'.png')}">`).join('')}</div></html>`);
  await q.waitForTimeout(500); await q.screenshot({path:`${__dirname}/sheet-${LANG}.png`,fullPage:true}); await br.close(); })();
