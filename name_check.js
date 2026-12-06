(async()=>{
 const CDP='http://127.0.0.1:9229';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 let tabs=[];for(let i=0;i<25;i++){try{tabs=await(await fetch(CDP+'/json/list')).json();if(tabs.some(t=>t.type==='page'))break;}catch(e){}await sleep(400);}
 const p=tabs.find(t=>t.type==='page');const ws=new WebSocket(p.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
 let n=0;const pend={};ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend[m.id]){pend[m.id](m);delete pend[m.id];}};
 const send=(method,params)=>new Promise(r=>{const id=++n;pend[id]=r;ws.send(JSON.stringify({id,method,params:params||{}}));});
 const ev=async x=>{const r=await send('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});return r.result&&r.result.result?r.result.result.value:null;};
 await send('Page.navigate',{url:'https://karuna-ki-enhanced-v2.pages.dev/?sharecode=GYGKUIROG5'});await sleep(5000);
 const r=await ev("({title:document.title,h1:(document.querySelector('h1')||{}).textContent,logoAlt:(document.querySelector('.logo-hero')||{}).alt,favicon:(document.querySelector('link[rel=icon]')||{}).href})");
 console.log('首页:',JSON.stringify(r));
 const pass=r&&r.title.indexOf('無上靈氣')>=0&&r.h1&&r.h1.indexOf('無上靈氣')>=0&&r.logoAlt&&r.logoAlt.indexOf('無上靈氣')>=0;
 console.log(pass?'PASS 首页品牌名已更新':'FAIL 首页品牌名有残留');
 const mf=await ev("(async()=>{var d=await(await fetch('pwa.webmanifest?sharecode=GYGKUIROG5')).json();return {name:d.name,short:d.short_name}})()");
 console.log('Manifest:',JSON.stringify(mf),mf&&mf.name.indexOf('無上靈氣')>=0?'PASS':'FAIL');
 for(const l of ['zho','eng','vie']){
   await ev("(function(){var b=document.querySelector('[data-lang-switch] button[data-l="+l+"]');if(b)b.click()})()");await sleep(500);
   console.log('lang '+l+' h1:',await ev("(document.querySelector('h1')||{}).textContent"));
 }
 ws.close();process.exit(pass?0:2);
})().catch(e=>{console.log('ERR',e.message);process.exit(1);});
