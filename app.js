"use strict";
(function(){
var $=function(s,r){return (r||document).querySelector(s)},app=$("#app");
var D=null,IMG={},tab="today",day=0,seg="place",q="",back=null;
var esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})};
/* ---------- storage of the unlocked key (never the passphrase) ---------- */
function idb(mode,fn){return new Promise(function(ok,no){var r=indexedDB.open("trip",1);r.onupgradeneeded=function(){r.result.createObjectStore("k")};r.onerror=function(){no(r.error)};r.onsuccess=function(){var t=r.result.transaction("k",mode),x=fn(t.objectStore("k"));t.oncomplete=function(){r.result.close();ok(x&&x.result)};t.onerror=function(){no(t.error)}}})}
var getKey=function(){return idb("readonly",function(s){return s.get("key")}).catch(function(){})};
var putKey=function(k){return idb("readwrite",function(s){return s.put(k,"key")}).catch(function(){})};
var delKey=function(){return idb("readwrite",function(s){return s.delete("key")}).catch(function(){})};
/* ---------- crypto: [4 magic][16 salt][12 iv][AES-GCM] ---------- */
function norm(p){return p.normalize("NFKC").trim().toLowerCase().replace(/[\s\-_.]+/g," ")}
function derive(p,salt){return crypto.subtle.importKey("raw",new TextEncoder().encode(norm(p)),"PBKDF2",false,["deriveKey"]).then(function(b){return crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt:salt,iterations:600000},b,{name:"AES-GCM",length:256},false,["decrypt"])})}
function open_(buf,key){return crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(buf,20,12)},key,new Uint8Array(buf,32))}
function load(){return fetch("trip.bin").then(function(r){if(!r.ok)throw Error("net");return r.arrayBuffer()})}
function unpack(b){ // [u32 json length][json][images]
  var n=new DataView(b).getUint32(0),j=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),o=4+n;
  j.img.forEach(function(m){IMG[m[0]]=URL.createObjectURL(new Blob([new Uint8Array(b,o,m[1])],{type:"image/webp"}));o+=m[1]});D=j}
function gate(msg){
  app.innerHTML='<form class="gate"><h1>Family trip</h1><p>Enter the family passphrase. You only do this once on this phone.</p><label for="pw">Passphrase</label><input id="pw" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false"><label style="margin:-4px 0 14px;display:flex;gap:8px;align-items:center;min-height:32px"><input id="sh" type="checkbox" style="width:22px;height:22px;margin:0">Show it</label><button class="btn f">Open</button><p class="err" role="alert"></p></form>';
  $(".err").textContent=msg||"";$("#sh").onchange=function(){$("#pw").type=this.checked?"text":"password"};
  $("form").onsubmit=function(e){e.preventDefault();var b=$(".gate .btn"),p=$("#pw").value;if(!p)return;b.disabled=true;b.textContent="Opening…";$(".err").textContent="";var key,buf;
    load().then(function(x){buf=x;return derive(p,new Uint8Array(buf,4,16))}).then(function(k){key=k;return open_(buf,k)}).then(function(x){unpack(x);putKey(key);if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();start()})
    .catch(function(er){b.disabled=false;b.textContent="Open";$(".err").textContent=er&&er.name==="OperationError"?"That passphrase doesn’t match. Check the words and try again.":"The trip data couldn’t be loaded. Connect to the internet and try again."})}}
/* ---------- time ---------- */
function parts(tz){var o={};new Intl.DateTimeFormat("en-CA",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date()).forEach(function(p){o[p.type]=p.value});return{d:o.year+"-"+o.month+"-"+o.day,m:+o.hour*60+ +o.minute,hm:o.hour+":"+o.minute}}
function nowDay(){var c=parts("Asia/Shanghai").d,r=parts("Europe/Rome").d,L=D.days,z=L.length-1;
  if(r<L[0].date)return -1;if(r===L[z].date)return z;for(var i=0;i<=z;i++)if(L[i].date===c)return i;return z+1}
function curItem(d){var n=parts(d.tz).m,k=-1;d.items.forEach(function(i,x){if(i.m!=null&&i.m<=n)k=x});return k}
/* ---------- pieces ---------- */
var PIN='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
function omUrl(p){return "om://map?v=1&ll="+p.ll.join(",")+"&n="+encodeURIComponent(p.en)}
function placeBtns(ids){return ids?'<div class="acts">'+ids.map(function(id){var p=D.places[id],n=esc(p.en.split(" (")[0].split(",")[0]);return '<span class="pg"><button class="btn" data-show="'+id+'"><span class="z" lang="zh">中</span>'+n+'</button>'+(p.ll?'<a class="btn pin" href="'+omUrl(p)+'" aria-label="'+n+' in Organic Maps">'+PIN+'</a>':"")+'</span>'}).join("")+"</div>":""}
function items(L,cur){return '<ol class="tl">'+L.map(function(i,x){return '<li class="'+(i.kind||"")+(cur!=null&&x<cur?" past":"")+(x===cur?" now":"")+'"'+(x===cur?' id="now"':"")+'><div class="t">'+i.t+(x===cur?'<span class="badge nowb">Now</span>':"")+'</div><h3>'+i.title+(i.veg?'<span class="badge veg">Veg</span>':"")+(i.todo?'<span class="badge">'+i.todo+"</span>":"")+"</h3><p>"+i.body+"</p>"+placeBtns(i.pl)+"</li>"}).join("")+"</ol>"}
function mapFig(id,big){var m=D.maps[id];return '<'+(big?"div":"button")+' class="map" '+(big?"":'data-map="'+id+'" aria-label="Open map: '+esc(m.t)+'"')+'><img src="'+IMG[id]+'" width="1015" height="1083" alt="Map: '+esc(m.t)+'"><svg viewBox="0 0 1015 1083" aria-hidden="true">'+m.pins.map(function(p,i){var r=big?19:27;return '<circle cx="'+p[1]+'" cy="'+p[2]+'" r="'+r+'" fill="'+(D.places[p[0]].cat==="hotel"?"#b3132b":"#111")+'" stroke="#fff" stroke-width="4"/><text x="'+p[1]+'" y="'+(p[2]+(big?8:11))+'" text-anchor="middle" font-family="S,sans-serif" font-weight="700" font-size="'+(big?22:31)+'" fill="#fff">'+(i+1)+"</text>"}).join("")+'<g id="me"></g></svg></'+(big?"div":"button")+">"}
function legend(id){return '<ul class="legend">'+D.maps[id].pins.map(function(p,i){var x=D.places[p[0]];return '<li><button data-show="'+p[0]+'"><i'+(x.cat==="hotel"?' style="background:#b3132b"':"")+">"+(i+1)+"</i><span>"+esc(x.en)+(x.approx?" <em>(approximate)</em>":"")+' <em lang="zh">'+x.zh+"</em></span></button></li>"}).join("")+"</ul>"}
function strip(){return '<div class="strip" role="group" aria-label="Days">'+D.days.map(function(d,i){return '<button class="c-'+d.city+'" data-day="'+i+'" aria-current="'+(i===day)+'"><small>'+d.wd+"</small>"+d.d+"</button>"}).join("")+"</div>"}
function dayView(i,live){var d=D.days[i],cur=live?curItem(d):null,h=d.hotel&&D.places[d.hotel];
  return '<div class="c-'+d.city+'"><header class="plate"><div class="row"><div class="zh" lang="zh">'+d.zh+'</div><div class="dt">'+d.wd+" "+d.d+" "+d.mon+'</div></div><p class="gl">'+d.gl+"</p><h1>"+d.title+"</h1><p>"+d.intro+"</p></header>"+items(d.items,cur)
  +(d.notes?'<div class="card">'+d.notes.map(function(n){return"<p>"+n+"</p>"}).join("").replace("<p>",'<p style="margin:0">')+"</div>":"")
  +(d.alt?"<h2>"+d.alt.title+"</h2>"+items(d.alt.items)+mapFig(d.alt.map)+legend(d.alt.map):"")
  +(d.maps?"<h2>Map</h2>"+d.maps.map(function(m){return mapFig(m)+legend(m)}).join('<div style="height:16px"></div>'):"")
  +(D.dkml[i]?'<div class="card"><h3>This day in Organic Maps</h3><p>'+D.dkml[i].n+' places as one bookmark list, numbered in order. Import it once; it works offline.</p><div class="acts"><button class="btn" data-dkml="'+i+'">Get the list for '+d.d+" "+d.mon+"</button></div></div>":"")+"<h2>Tonight</h2>"+(h&&d.night===h.en||h&&d.night!=="On the plane"?'<div class="card"><h3>'+h.en+"</h3>"+placeBtns([d.hotel])+"</div>":'<div class="card">'+d.night+"</div>")+"</div>"}
/* ---------- tabs ---------- */
var V={
 today:function(){var n=nowDay();
  if(n<0){var c=Math.round((Date.parse(D.days[0].date)-Date.parse(parts("Europe/Rome").d))/864e5),o=D.book.filter(function(b){return b.st==="open"});
   return '<header class="plate c-hk"><div class="row"><div class="zh" lang="zh">香港 澳門 广州 深圳</div></div><p class="gl">Hong Kong, Macau, Guangzhou, Shenzhen</p><h1>'+(c===1?"We leave tomorrow":c+" days to go")+'</h1><p>From 27 December this page opens on the current day.</p></header><div class="card"><button class="btn f" data-go="days">See the first day</button></div><h2>Still to book</h2>'+o.map(book).join("")}
  if(n>=D.days.length)return '<header class="plate"><div class="zh" lang="zh">回家</div><h1>Welcome home</h1></header>';
  var t=parts(D.days[n].tz);return '<p class="fine" style="margin:0 0 8px">'+(D.days[n].tz==="Europe/Rome"?"Italy":"China")+" time "+t.hm+" · "+(D.days[n].tz==="Europe/Rome"?"China "+parts("Asia/Shanghai").hm:"Italy "+parts("Europe/Rome").hm)+"</p>"+dayView(n,true)},
 days:function(){return strip()+dayView(day,nowDay()===day)},
 show:function(){var h='<div class="seg"><button class="btn" data-seg="place" aria-pressed="'+(seg==="place")+'">Places</button><button class="btn" data-seg="say" aria-pressed="'+(seg==="say")+'">Phrases</button></div>';
  if(seg==="say")return h+D.phr.map(function(g,gi){return "<h2>"+g[0]+"</h2>"+g[1].map(function(p,i){return '<button class="pl" data-say="'+gi+","+i+'"><span>'+p[0]+'</span><b lang="zh" style="font-size:19px;font-weight:600">'+(p[1].length>26?p[1].slice(0,26)+"…":p[1])+"</b></button>"}).join("")}).join("");
  return h+'<input class="search" type="search" placeholder="Search hotels, stations, food…" aria-label="Search places" value="'+esc(q)+'"><div id="pls">'+pls()+"</div>"},
 book:function(){var g="";return "<h1 style='font-size:28px'>Bookings</h1>"+D.book.map(function(b){var h=b.g!==g?"<h2>"+b.g+"</h2>":"";g=b.g;return h+book(b)}).join("")},
 more:function(){if(!back)return '<h1 style="font-size:28px;margin-bottom:12px">More</h1><div class="grid"><button class="tile sos" data-sub="sos">Emergency<small>Ambulance, insurance, consulates</small></button><button class="tile" data-sub="food">Food<small>What to order, vegetarian notes</small></button><button class="tile" data-sub="maps">Maps<small>All maps and pins</small></button>'+D.info.map(function(i){return '<button class="tile" data-sub="'+i.id+'">'+i.title+"<small>"+i.sub+"</small></button>"}).join("")+'<button class="tile" data-sub="about">This app<small>Version, offline, reset</small></button></div>';
  return '<button class="btn" data-sub="" style="margin-bottom:12px">‹ More</button>'+sub(back)}};
function pls(){var N={hk:"Hong Kong",mo:"Macau",zh:"Zhuhai",gz:"Guangzhou",sz:"Shenzhen"},f=q.toLowerCase(),o="";
  Object.keys(N).forEach(function(c){var L=Object.keys(D.places).filter(function(k){var p=D.places[k];return p.city===c&&(!f||(p.en+p.zh+p.addr).toLowerCase().indexOf(f)>=0)});
   L.sort(function(a,b){var r={hotel:0,transport:1};return (r[D.places[a].cat]??2)-(r[D.places[b].cat]??2)});
   if(L.length)o+="<h2>"+N[c]+"</h2>"+L.map(function(k){var p=D.places[k];return '<button class="pl" data-show="'+k+'">'+esc(p.en)+'<b lang="zh">'+p.zh+"</b></button>"}).join("")});return o||'<p>Nothing matches. Try the English or the Chinese name.</p>'}
function tel(n){var c=/^\+(852|853|86|39)/.exec(n)[0],r=n.slice(c.length),o=[];while(r.length>4){o.unshift(r.slice(-4));r=r.slice(0,-4)}return c+" "+[r].concat(o).join(" ")}
function book(b){return '<div class="card"><h3>'+b.title+(b.st==="ok"?'<span class="badge ok">✓ Booked</span>':'<span class="badge">To book</span>')+'</h3><div class="when">'+b.when+"</div>"+(b.rows.length?"<dl>"+b.rows.map(function(r){return"<dt>"+r[0]+"</dt><dd>"+r[1]+"</dd>"}).join("")+"</dl>":"")+(b.note?"<p>"+b.note+"</p>":"")+'<div class="acts">'+(b.tel||[]).map(function(t){return '<a class="btn" href="tel:'+t[1]+'">Call '+t[0]+"</a>"}).join("")+(b.pl?'<button class="btn" data-show="'+b.pl+'"><span class="z" lang="zh">中</span>Address</button>':"")+"</div></div>"}
function sub(s){
 if(s==="sos")return "<h1>Emergency</h1>"+D.sos.nums.map(function(n){return "<h2>"+n[0]+'</h2><div class="acts" style="margin:0">'+n[1].map(function(x){return '<a class="btn f" style="background:#b3132b;border-color:#b3132b;font-size:19px" href="tel:'+x[1]+'">'+x[0]+" "+x[1]+"</a>"}).join("")+"</div>"}).join("")+"<h2>Insurance and consulates</h2>"+D.sos.cons.map(function(c){return '<div class="card"><h3>'+c[0]+"</h3><p>"+c[2]+'</p><div class="acts"><a class="btn" href="tel:'+c[1]+'">'+tel(c[1])+"</a></div></div>"}).join("");
 if(s==="food")return "<h1>Food</h1><p class='fine'>"+D.foodnote+"</p>"+D.food.map(function(g){return "<h2>"+g[0]+"</h2>"+g[1].map(function(f){return '<div class="card"><h3>'+f[1]+"</h3><p>"+f[2]+'</p><p class="fine">'+f[3]+"</p>"+(f[4]?"<p>"+f[4]+"</p>":"")+'<div class="acts"><button class="btn" data-show="'+f[0]+'"><span class="z" lang="zh">中</span>Address</button></div>'+"</div>"}).join("")}).join("");
 if(s==="maps")return '<h1>Maps</h1><div class="card"><h3>Our pins in Organic Maps</h3><p>Save the file, then open it with Organic Maps. All '+D.npins+' places appear as bookmarks and work offline.</p><div class="acts"><button class="btn f" data-kml>All places</button></div><h3 style="margin-top:14px">One list per day</h3><p>Only the places of that day, numbered in order. In Organic Maps you can hide the lists you don’t need.</p><div class="acts">'+D.days.map(function(d,i){return D.dkml[i]?'<button class="btn" data-dkml="'+i+'">'+d.wd+" "+d.d+" "+d.mon+"</button>":""}).join("")+'</div></div>'+Object.keys(D.maps).map(function(m){return "<h2>"+D.maps[m].t+"</h2>"+mapFig(m)}).join("");
 if(s==="about")return '<h1>This app</h1><div class="card info"><dl><dt>Updated</dt><dd>'+D.updated+"</dd><dt>Version</dt><dd>"+D.v+'</dd></dl><p>Everything is saved on this phone and opens without internet. With a connection, the app looks for a newer version by itself each time it opens.</p><p>Test it: switch on airplane mode, close the app, open it from the home screen.</p><div class="acts"><button class="btn" data-upd>Check for updates</button><button class="btn" data-lock>Forget the passphrase</button></div></div><p class="fine">Maps © OpenStreetMap contributors (openstreetmap.org/copyright). Font: Barlow, SIL Open Font License.</p>';
 var i=D.info.find(function(x){return x.id===s});return "<h1>"+i.title+'</h1><div class="card info" style="margin-top:12px">'+i.html+"</div>"}
/* ---------- render ---------- */
var ICON={today:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',days:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',show:'<path d="M12 3v18M5 7h14v8H5z"/>',book:'<path d="M3 8a2 2 0 0 0 0 8v3h18v-3a2 2 0 0 1 0-8V5H3z"/><path d="M14 5v14" stroke-dasharray="2 3"/>',more:'<path d="M4 7h16M4 12h16M4 17h16"/>'},NAME={today:"Today",days:"Days",show:"Show 中",book:"Bookings",more:"More"};
function render(keep){var y=scrollY;app.innerHTML="<main>"+V[tab]()+"</main><nav>"+Object.keys(NAME).map(function(k){return '<button data-tab="'+k+'"'+(k===tab?' aria-current="page"':"")+'><svg viewBox="0 0 24 24" aria-hidden="true">'+ICON[k]+"</svg>"+NAME[k]+"</button>"}).join("")+"</nav>";
 scrollTo(0,keep?y:0);var a=$('.strip [aria-current=true]');if(a)a.parentNode.scrollLeft=a.offsetLeft-130;
 var s=$(".search");if(s)s.oninput=function(){q=s.value;$("#pls").innerHTML=pls()};
 if(tab==="today"&&!keep){var n=$("#now");if(n&&n.previousElementSibling)setTimeout(function(){n.scrollIntoView({block:"center"})},50)}
 conv()}
function conv(){var c=$("#conv");if(!c)return;var R={EUR:1,CNY:7.2,HKD:9,MOP:9.3};c.innerHTML=Object.keys(R).map(function(k){return '<label>'+k+'<input inputmode="decimal" data-cur="'+k+'"></label>'}).join("");var I=[].slice.call(c.querySelectorAll("input"));
 function set(src,v){I.forEach(function(i){if(i!==src)i.value=isNaN(v)?"":(v*R[i.dataset.cur]).toFixed(i.dataset.cur==="EUR"?2:0)})}
 I.forEach(function(i){i.oninput=function(){set(i,parseFloat(i.value.replace(",","."))/R[i.dataset.cur])}});I[1].value=100;set(I[1],100/R.CNY)}
/* ---------- overlays ---------- */
var wl=null,geo=null;
function push(el){el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");document.body.appendChild(el);history.pushState({o:1},"");document.body.style.overflow="hidden";var b=$("[data-close]",el);if(b)b.focus({preventScroll:true})}
function pop(){var L=document.querySelectorAll(".show,.viewer"),e=L[L.length-1];if(e){if(e.className==="viewer"&&geo!=null){navigator.geolocation.clearWatch(geo);geo=null}e.remove()}if(L.length<2){document.body.style.overflow="";if(wl){wl.release();wl=null}}}
addEventListener("popstate",pop);addEventListener("keydown",function(e){if(e.key==="Escape"&&$(".show,.viewer"))history.back()});
function awake(){if(navigator.wakeLock)navigator.wakeLock.request("screen").then(function(l){wl=l},function(){})}
function links(id){var p=D.places[id],o="",ios=/iPhone|iPad/.test(navigator.userAgent);
 if(p.ll)o+='<a class="btn" href="'+omUrl(p)+'">Organic Maps</a>';
 if(p.city==="hk"||p.city==="mo")o+='<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.zh+" "+(p.city==="hk"?"香港":"澳門"))+'">Google Maps</a>';
 else o+='<a class="btn" target="_blank" rel="noopener" href="https://uri.amap.com/search?keyword='+encodeURIComponent(p.zh)+"&city="+encodeURIComponent({gz:"广州",sz:"深圳",zh:"珠海"}[p.city])+'&callnative=1">Amap</a>'+(ios?'<a class="btn" href="https://maps.apple.com/?q='+encodeURIComponent(p.zh)+'">Apple Maps</a>':"");
 return o}
function copy(t,b){navigator.clipboard.writeText(t).then(function(){b.textContent="Copied ✓";setTimeout(function(){b.textContent="Copy"},1600)},function(){b.textContent="Press and hold the text"})}
function showPlace(id){var p=D.places[id],e=document.createElement("div"),tr=p.city==="hk"||p.city==="mo";e.className="show";e.setAttribute("aria-label",p.en);
 e.innerHTML='<div class="en">'+esc(p.en)+'</div><div class="big" lang="'+(tr?"zh-Hant":"zh-Hans")+'">'+p.zh+"</div>"+(p.addr?'<p class="ad" lang="zh">'+p.addr+"</p>":"")+'<p class="say" lang="zh">'+(p.say||(tr?"唔該，請載我哋去呢度。":"师傅，请送我们去这里。"))+'<br><span class="en" style="font-size:16px" lang="en">Please take us here.</span></p><div class="acts">'+(p.phone?'<a class="btn" href="tel:'+p.phone+'">Call '+tel(p.phone)+"</a>":"")+links(id)+"</div>"+(p.approx?'<p class="en fine">The pin is approximate: look for the name or number on site.</p>':"")+'<div class="bot"><button class="btn" data-copy>Copy</button><button class="btn f" data-close>Close</button></div>';
 $("[data-copy]",e).onclick=function(){copy(p.zh+(p.addr?" "+p.addr:""),this)};push(e);awake()}
function showSay(k){var a=k.split(","),p=D.phr[a[0]][1][a[1]],e=document.createElement("div"),tr=false;e.className="show";
 function draw(){var t=tr?p[2]:p[1];e.innerHTML='<div class="en">'+p[0]+'</div><div class="big" lang="'+(tr?"zh-Hant":"zh-Hans")+'" style="'+(t.length>22?"font-size:31px;line-height:1.45":"")+'">'+t+"</div>"+(!tr&&p[3]?'<p class="en" style="font-size:20px">'+p[3]+"</p>":"")+(p[4]?'<p class="en">'+p[4]+"</p>":"")+(p[2]?'<div class="acts"><button class="btn" data-tr>'+(tr?"Mainland version":"Hong Kong and Macau version")+"</button></div>":"")+'<div class="bot"><button class="btn" data-copy>Copy</button><button class="btn f" data-close>Close</button></div>';
  $("[data-copy]",e).onclick=function(){copy(t,this)};var x=$("[data-tr]",e);if(x)x.onclick=function(ev){ev.stopPropagation();tr=!tr;draw()}}
 draw();push(e);awake()}
function showMap(id){var m=D.maps[id],e=document.createElement("div"),z=1;e.className="viewer";
 e.innerHTML='<header><h2>'+m.t+'</h2><button class="btn" data-me>Me</button><button class="btn" data-z aria-label="Zoom">+</button><button class="btn f" data-close>Close</button></header><div class="pan"><div class="w">'+mapFig(id,true)+'</div><div style="padding:4px 14px 30px;position:sticky;left:0;width:100vw">'+legend(id)+"</div></div>";
 var w=$(".w",e),pan=$(".pan",e);
 function zoom(nz){var cx=(pan.scrollLeft+pan.clientWidth/2)/z,cy=(pan.scrollTop+pan.clientHeight/2)/z;z=nz;w.style.width=z*100+"%";pan.scrollLeft=cx*z-pan.clientWidth/2;pan.scrollTop=cy*z-pan.clientHeight/2;$("[data-z]",e).textContent=z>2?"−":"+"}
 $("[data-z]",e).onclick=function(){zoom(z===1?1.8:z<2?3:1)};
 $("[data-me]",e).onclick=function(){var b=this;if(!navigator.geolocation){b.textContent="No GPS";return}b.textContent="…";if(geo!=null)navigator.geolocation.clearWatch(geo);
  geo=navigator.geolocation.watchPosition(function(g){var n=m.g,s=256*Math.pow(2,n[0]),x=((g.coords.longitude+180)/360*s-n[1])*n[3]+507.5,y=((1-Math.asinh(Math.tan(g.coords.latitude*Math.PI/180))/Math.PI)/2*s-n[2])*n[3]+541.5,inb=x>0&&x<1015&&y>0&&y<1083;
   b.textContent=inb?"Me ✓":"Off map";$("#me",e).innerHTML=inb?'<circle cx="'+x+'" cy="'+y+'" r="34" fill="#1a73e8" opacity=".25"/><circle cx="'+x+'" cy="'+y+'" r="13" fill="#1a73e8" stroke="#fff" stroke-width="5"/>':""},function(er){b.textContent=er.code===1?"Not allowed":"No signal"},{enableHighAccuracy:true,maximumAge:15000,timeout:30000})};
 push(e)}
function kml(t,name){var f=new File([t||D.kml],name||"china-trip-pins.kml",{type:"application/vnd.google-earth.kml+xml"});
 function save(){var a=document.createElement("a"),u=URL.createObjectURL(f);a.href=u;a.download=f.name;a.style.display="none";document.body.appendChild(a);a.click();setTimeout(function(){a.remove();URL.revokeObjectURL(u)},60000);
  toast("Saved to Downloads as "+f.name+". Open it from the notification or the Downloads folder and choose Organic Maps.","OK",function(){var o=document.querySelector(".toast");if(o)o.remove()})}
 if(navigator.canShare&&navigator.canShare({files:[f]}))navigator.share({files:[f]}).catch(function(er){if(!er||er.name!=="AbortError")save()});else save()}
function toast(t,l,fn){var o=$(".toast");if(o)o.remove();var d=document.createElement("div");d.className="toast";d.setAttribute("role","status");d.innerHTML="<span></span>";$("span",d).textContent=t;if(l){var b=document.createElement("button");b.textContent=l;b.onclick=fn;d.appendChild(b)}document.body.appendChild(d);if(!l)setTimeout(function(){d.remove()},3500)}
document.addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;var s=b.dataset;
 if("close"in s)history.back();else if(s.show)showPlace(s.show);else if(s.say)showSay(s.say);else if(s.map)showMap(s.map);
 else if(s.tab){tab=s.tab;back=null;if(tab==="days"){var n=nowDay();if(n>=0&&n<D.days.length)day=n}render()}
 else if(s.day){day=+s.day;render()}else if(s.go){tab=s.go;day=0;render()}else if(s.seg){seg=s.seg;render()}
 else if("sub"in s){back=s.sub||null;render()}else if("kml"in s)kml();else if(s.dkml){var k=D.dkml[s.dkml];kml(k.kml,k.f)}
 else if("upd"in s){if(!navigator.onLine)toast("No connection. You have the saved version.");else check(true)}
 else if("lock"in s)delKey().then(function(){location.reload()})});
/* ---------- updates ---------- */
function check(loud){fetch("version.json",{cache:"no-store"}).then(function(r){return r.json()}).then(function(v){
  if(v.v===D.v){if(loud)toast("You have the latest version.");return}
  return caches.open("trip").then(function(c){return Promise.all(v.files.map(function(f){return fetch(f,{cache:"no-store"}).then(function(r){if(!r.ok)throw 0;return [f,r]})})).then(function(L){return Promise.all(L.map(function(x){return c.put(x[0],x[1])}))})}).then(function(){toast("A newer version is ready.","Update",function(){location.reload()})})}).catch(function(){if(loud)toast("Couldn’t check right now. You have the saved version.")})}
function start(){if(!D)return;var n=nowDay();day=n<0||n>=D.days.length?0:n;render();setInterval(function(){if(tab==="today"&&!$(".show,.viewer"))render(true)},60000);setTimeout(check,1500)}
document.addEventListener("visibilitychange",function(){if(!document.hidden&&D&&tab==="today"&&!$(".show,.viewer"))render(true)});
if("serviceWorker"in navigator)navigator.serviceWorker.register("sw.js");
getKey().then(function(k){if(!k)return gate();return load().then(function(b){return open_(b,k)}).then(function(x){unpack(x);start()}).catch(function(e){gate(e&&e.name==="OperationError"?"The passphrase has changed. Enter the new one.":"The saved copy is missing. Connect to the internet and enter the passphrase again.")})});
})();
