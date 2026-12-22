/* AI Search: send a question to Claude / ChatGPT / Gemini / Perplexity */
(function(){
  var AI={claude:{n:"Claude",base:"https://claude.ai/new",send:"q",fill:"q"},
    chatgpt:{n:"ChatGPT",base:"https://chatgpt.com/",send:"q",fill:"prompt"},
    gemini:{n:"Gemini",base:"https://gemini.google.com/app"},
    perplexity:{n:"Perplexity",base:"https://www.perplexity.ai/search",send:"q"}};
  var L=["A","B","C","D","E"], dlg, cur, blob, imgs;
  function srcText(o,lang){ if(!o) return ""; var a=[]; if(lang!=="hi"||!o.hi) a.push(o.en||""); if(lang!=="en"&&o.hi) a.push(o.hi); return a.join("<br>")||o.hi||""; }
  function plain(h){ var d=new DOMParser().parseFromString(String(h||"").replace(/<(br|\/p|\/div|\/tr|\/li)[^>]*>/gi,"$&\n").replace(/<img[^>]*>|<svg[\s\S]*?<\/svg>/gi," [image] "),"text/html"); return d.body.textContent.replace(/[ \t]+/g," ").replace(/\n\s*\n+/g,"\n").trim(); }
  function collect(q,lang){
    var h=srcText(q.question,lang), out=[]; if(q.question_image) out.push(q.question_image);
    Object.keys(q.options).forEach(function(k){ h+=srcText(q.options[k],lang); });
    var d=new DOMParser().parseFromString(h,"text/html");
    d.querySelectorAll("img").forEach(function(i){ var s=i.getAttribute("src"); if(s) out.push(s); });
    d.querySelectorAll("svg").forEach(function(s){ s.setAttribute("xmlns","http://www.w3.org/2000/svg"); out.push("data:image/svg+xml;charset=utf-8,"+encodeURIComponent(s.outerHTML)); });
    return out.filter(function(v,i){ return out.indexOf(v)===i; });
  }
  function build(c,doubt){
    var q=c.q, t="Ye SSC exam ka sawaal hai. Simple Hinglish mein step by step samjhao, shortcut trick bhi batao.\n\nSawaal:\n"+plain(srcText(q.question,c.lang))+"\n\nOptions:\n";
    var keys=Object.keys(q.options);
    keys.forEach(function(k,i){ t+=L[i]+") "+plain(srcText(q.options[k],c.lang))+"\n"; });
    var a=parseInt(q.answer,10), s=parseInt(c.sel,10);
    t+="\nDiya gaya sahi jawab: "+(L[a-1]||"-")+"\nMera jawab: "+(L[s-1]||"attempt nahi kiya");
    var e=plain(srcText(q.solution_text,c.lang)); if(e) t+="\n\nDiya gaya explanation:\n"+e;
    if(doubt) t+="\n\nMera follow-up sawaal: "+doubt;
    if(imgs.length) t+="\n\n(Sawaal ki image saath mein attach kar raha hoon.)";
    return t;
  }
  function load(src){ return new Promise(function(ok,no){ var i=new Image(); i.crossOrigin="anonymous"; i.onload=function(){ok(i);}; i.onerror=no;
    i.src=/^data:/.test(src)?src:"https://wsrv.nl/?output=png&url="+encodeURIComponent(new URL(src,location.href).href); }); }
  function stitch(list){ return Promise.all(list.map(load)).then(function(a){
    var W=Math.max.apply(null,a.map(function(i){return i.width||600;})), H=16;
    a.forEach(function(i){ H+=(i.height||400)+16; });
    var c=document.createElement("canvas"); c.width=W+32; c.height=H; var x=c.getContext("2d"); x.fillStyle="#fff"; x.fillRect(0,0,c.width,H);
    var y=16; a.forEach(function(i){ var h=i.height||400; x.drawImage(i,16,y,i.width||600,h); y+=h+16; });
    return new Promise(function(ok,no){ c.toBlob(function(b){ b?ok(b):no(); },"image/png"); });
  }); }
  function $(s){ return dlg.querySelector(s); }
  function say(m){ $(".ai-msg").textContent=m; }
  function copyText(t){ return navigator.clipboard.writeText(t); }
  function copyImg(){ return navigator.clipboard.write([new ClipboardItem({"image/png":blob})]); }
  function openTab(u){ var w=window.open(u,"_blank"); if(w){ w.opener=null; return; } var a=$(".ai-link"); a.href=u; a.hidden=false; }
  function go(id){
    var p=AI[id], text=build(cur,$("textarea").value.trim()), hasImg=imgs.length>0;
    var key=hasImg?p.fill:p.send, url=p.base;
    if(key && encodeURIComponent(text).length<7000) url+="?"+key+"="+encodeURIComponent(text); else key=null;
    $(".ai-link").hidden=true; $(".ai-after").hidden=false;
    var job=hasImg&&blob?copyImg():(!key?copyText(text):Promise.resolve());
    job.then(function(){
      say(hasImg&&blob ? "Image copy ho gayi. "+p.n+" me chat box par Paste karo (Ctrl+V / long press)."+(key?" Sawaal pehle se likha hoga; follow-up likhke Send karo.":" Fir yahan 'Sawaal copy' dabake wo bhi paste karo.")
        : key ? p.n+" khul raha hai." : "Sawaal copy ho gaya. "+p.n+" me Paste karke Send karo.");
      openTab(url);
    }).catch(function(){ say("Copy allow nahi hua. Neeche ke copy buttons use karo."); openTab(url); });
  }
  function make(){
    var css=document.createElement("style");
    css.textContent=".ai-dlg{width:min(420px,92vw);border:1px solid #8886;border-radius:14px;padding:18px;background:var(--card,#fff);color:var(--text,inherit)}.ai-dlg::backdrop{background:#0009}.ai-dlg h3{margin:0 0 10px}.ai-dlg textarea{width:100%;box-sizing:border-box;min-height:64px;padding:8px;border-radius:8px;font:inherit;background:transparent;color:inherit;border:1px solid #8886}.ai-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}.ai-dlg button,.ai-link{min-height:42px;border-radius:8px;border:1px solid #8888;background:transparent;color:inherit;font-weight:700;cursor:pointer}.ai-dlg button:disabled{opacity:.45}.ai-msg{font-size:13px;line-height:1.5;margin:10px 0}.ai-link{display:block;text-align:center;line-height:42px}.ai-link[hidden],.ai-after[hidden],.ai-dlg button[hidden]{display:none}.ai-btn{border:1px solid var(--accent,#888);background:transparent;color:var(--accent,inherit);border-radius:6px;padding:0 12px;min-height:30px;font-weight:700;cursor:pointer}";
    document.head.appendChild(css);
    dlg=document.createElement("dialog"); dlg.className="ai-dlg";
    dlg.innerHTML='<h3>AI Search</h3><textarea placeholder="Apna doubt likho (optional)"></textarea><div class="ai-grid">'+Object.keys(AI).map(function(k){return '<button type="button" data-ai="'+k+'">'+AI[k].n+"</button>";}).join("")+'</div><div class="ai-msg" aria-live="polite"></div><a class="ai-link" target="_blank" rel="noopener" hidden>AI kholo</a><div class="ai-after ai-grid" hidden><button type="button" data-x="text">Sawaal copy</button><button type="button" data-x="img">Image copy</button><button type="button" data-x="save">Image download</button></div><div class="ai-grid"><button type="button" data-x="share" hidden>Phone app me bhejo</button><button type="button" data-x="close">Band karo</button></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener("keydown",function(e){ e.stopPropagation(); });
    dlg.addEventListener("click",function(e){
      var b=e.target.closest("button"); if(!b) return;
      if(b.dataset.ai) return go(b.dataset.ai);
      var x=b.dataset.x;
      if(x==="close") return dlg.close();
      if(x==="text") copyText(build(cur,$("textarea").value.trim())).then(function(){say("Sawaal copy ho gaya.");});
      if(x==="img"&&blob) copyImg().then(function(){say("Image copy ho gayi.");},function(){say("Copy nahi hua, Image download use karo.");});
      if(x==="save"&&blob){ var a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="question.png"; a.click(); }
      if(x==="share"){ var t=build(cur,$("textarea").value.trim()); copyText(t).catch(function(){});
        navigator.share({files:[new File([blob],"question.png",{type:"image/png"})],text:t}).catch(function(){}); }
    });
  }
  window.AskAI={ build:function(c){ imgs=collect(c.q,c.lang); return build(c,""); },
    open:function(q,sel,lang){
      if(!dlg) make();
      var mine=cur={q:q,sel:sel,lang:lang||"en"}; imgs=collect(q,cur.lang); blob=null;
      $("textarea").value=""; $(".ai-link").hidden=true; $(".ai-after").hidden=true; $('[data-x="share"]').hidden=true;
      var btns=dlg.querySelectorAll("[data-ai],[data-x=img],[data-x=save]");
      function ready(v){ btns.forEach(function(b){b.disabled=!v;}); }
      say(""); ready(!imgs.length); dlg.showModal();
      if(imgs.length){ say("Image tayyar ho rahi hai...");
        stitch(imgs).then(function(b){ if(cur!==mine) return; blob=b; ready(true); say("Is sawaal me image hai. AI chunne par image copy hogi, wahan paste karna.");
          var f=new File([b],"question.png",{type:"image/png"}); if(navigator.canShare&&navigator.canShare({files:[f]})) $('[data-x="share"]').hidden=false;
        }).catch(function(){ if(cur!==mine) return; ready(true); say("Image load nahi hui. Iska screenshot lekar AI chat me attach karo."); });
      }
    }
  };
})();
