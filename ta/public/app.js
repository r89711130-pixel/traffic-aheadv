var $=function(s){return document.querySelector(s)};
var TILE="",map=L.map("map",{zoomControl:false}).setView([17.385,78.4867],11);
L.control.zoom({position:"topright"}).addTo(map);
var base,flow,routeLayer=L.layerGroup().addTo(map),incLayer=L.layerGroup().addTo(map),me,stepMk;
var pts={from:null,to:null},routes=[],sel=0,trafficOn=true,last=null,dirOpen=false;
var PLACES=[["Hitech City",17.4435,78.3772],["Secunderabad Stn",17.4337,78.5013],["Charminar",17.3616,78.4747],["Airport RGIA",17.2403,78.4294],["Warangal",17.9689,79.5941],["Karimnagar",18.4386,79.1288],["Nizamabad",18.6725,78.0941]];
if("serviceWorker"in navigator)navigator.serviceWorker.register("/sw.js").catch(function(){});

function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function say(t,ms){var m=$("#msg");m.textContent=t;m.style.display="block";clearTimeout(say.h);if(ms!==0)say.h=setTimeout(function(){m.style.display="none"},ms||4000)}
function api(p,qs){return"/api/tt?p="+encodeURIComponent(p)+(qs||"")}
function getJSON(u){return fetch(u).then(function(r){
  if(r.status===440){if(window.showLogin)showLogin();throw new Error("Please sign in again.")}
  if(r.status===500)throw new Error("Server key missing. Add TOMTOM_KEY in Netlify and redeploy.");
  if(r.status===401||r.status===403)throw new Error("TomTom rejected the key. Check its allowed APIs.");
  if(r.status===404)throw new Error("Server functions not found. Deploy with Netlify CLI or Git, not drag and drop.");
  if(r.status===429)throw new Error("Rate limit reached. Try again in a minute.");
  if(!r.ok)throw new Error("Request failed ("+r.status+")");return r.json()})}
function layers(){
  if(!TILE)return say("Map key missing. Add TOMTOM_TILE_KEY in Netlify and redeploy.",8000);
  if(base)map.removeLayer(base);if(flow)map.removeLayer(flow);
  base=L.tileLayer("https://api.tomtom.com/map/1/tile/basic/main/{z}/{x}/{y}.png?key="+TILE+"&tileSize=256",{maxZoom:18,attribution:"© TomTom"}).addTo(map);
  flow=L.tileLayer("https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key="+TILE+"&tileSize=256",{maxZoom:18,opacity:.85});
  if(trafficOn)flow.addTo(map);
}
function boot(){fetch("/api/cfg").then(function(r){if(r.status===440)throw 440;return r.json()}).then(function(c){TILE=c.tileKey;try{localStorage.setItem("ta_tk",TILE)}catch(e){}layers()}).catch(function(e){var k=null;try{k=localStorage.getItem("ta_tk")}catch(x){}if(k){TILE=k;layers();say("Offline mode: saved route, GPS, voice and camera alerts still work.",5000)}else if(e!==440)say("Server functions not found. Deploy with Netlify CLI or Git.",8000)});chkResume();loadCams()}

var sugs={},tm;
function suggest(e){var q=e.target.value.trim();if(q.length<3)return;clearTimeout(tm);
  tm=setTimeout(function(){getJSON(api("search/2/search/"+encodeURIComponent(q)+".json","&countrySet=IN&lat=17.385&lon=78.4867&limit=6&typeahead=true&language=en-GB")).then(function(d){
    var o="";sugs={};(d.results||[]).forEach(function(r){var n=((r.poi&&r.poi.name)?r.poi.name+", ":"")+(r.address.freeformAddress||"");sugs[n]={lat:r.position.lat,lng:r.position.lon,name:n};o+='<option value="'+esc(n)+'">'});$("#dl").innerHTML=o}).catch(function(){})},300)}
["from","to"].forEach(function(id){$("#"+id).addEventListener("input",function(e){pts[id]=null;suggest(e);if(sugs[e.target.value])pts[id]=sugs[e.target.value]})});

function locate(){return new Promise(function(res,rej){if(!navigator.geolocation)return rej(new Error("Location not available. Type a starting point."));navigator.geolocation.getCurrentPosition(function(p){res({lat:p.coords.latitude,lng:p.coords.longitude,name:"My location"})},function(){rej(new Error("Location blocked. Allow it or type a starting point."))},{timeout:9000,enableHighAccuracy:true})})}
function resolve(id){var v=$("#"+id).value.trim();
  if(pts[id])return Promise.resolve(pts[id]);
  var m=v.match(/^(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)$/);if(m)return Promise.resolve({lat:+m[1],lng:+m[2],name:v});
  if(!v&&id==="from")return locate();
  if(!v)return Promise.reject(new Error("Enter a destination."));
  return getJSON(api("search/2/search/"+encodeURIComponent(v)+".json","&countrySet=IN&lat=17.385&lon=78.4867&limit=1&language=en-GB")).then(function(d){var r=(d.results||[])[0];if(!r)throw new Error("Couldn't find \""+v+"\" in India.");return{lat:r.position.lat,lng:r.position.lon,name:r.address.freeformAddress||v}})}
function hm(s){var m=Math.round(s/60);return m<60?m+" min":Math.floor(m/60)+" h "+(m%60)+" min"}
function ist(ms){return new Date(ms).toLocaleTimeString("en-IN",{hour:"numeric",minute:"2-digit",timeZone:"Asia/Kolkata"})}
function dist(m){return m>=1000?(m/1000).toFixed(1)+" km":Math.max(10,Math.round(m/10)*10)+" m"}

/* top panel: collapses after a search */
function collapse(on){$("#form").style.display=on?"none":"block";$("#sum").style.display=on?"block":"none"}
$("#sum").onclick=function(){collapse(false)};

function go(silent){
  if(!silent)say("Checking live traffic…",0);
  Promise.all([resolve("from"),resolve("to")]).then(function(p){last=p;
    return getJSON(api("routing/1/calculateRoute/"+p[0].lat+","+p[0].lng+":"+p[1].lat+","+p[1].lng+"/json","&traffic=true&maxAlternatives=2&routeType=fastest&travelMode=car&computeTravelTimeFor=all&departAt=now&instructionsType=text&language=en-GB"))}).then(function(d){
    routes=(d.routes||[]).map(function(r){return{s:r.summary,inst:(r.guidance&&r.guidance.instructions)||[],pts:[].concat.apply([],r.legs.map(function(l){return l.points.map(function(q){return[q.latitude,q.longitude]})}))}}).sort(function(a,b){return a.s.travelTimeInSeconds-b.s.travelTimeInSeconds});
    if(!routes.length)throw new Error("No drivable route found.");
    sel=silent?Math.min(sel,routes.length-1):0;
    $("#msg").style.display="none";
    if(!silent){saveLast();collapse(true);$("#sumt").textContent=last[0].name.split(",")[0]+" → "+last[1].name.split(",")[0];}
    draw(!silent);if(!silent)prefetchCams(routes[sel].pts);if(nav.on&&silent)nav.rer=false}).catch(function(e){nav.rer=false;if(!navigator.onLine){if(!silent)say("You are offline. Tap Resume last route to use your saved route.",6000);return}say(e.message,6000)})}
function draw(fit){
  routeLayer.clearLayers();var b=routes[0].s.travelTimeInSeconds,r=routes[sel];
  routes.forEach(function(x,i){if(i!==sel)L.polyline(x.pts,{color:"#7b8794",weight:6,opacity:.85}).addTo(routeLayer).on("click",function(){sel=i;draw()})});
  L.polyline(r.pts,{color:"#fff",weight:11}).addTo(routeLayer);L.polyline(r.pts,{color:"#0b7a4b",weight:7}).addTo(routeLayer);
  L.circleMarker([last[1].lat,last[1].lng],{radius:7,color:"#fff",weight:3,fillColor:"#c0392b",fillOpacity:1}).addTo(routeLayer);
  $("#sums").textContent=hm(r.s.travelTimeInSeconds)+" · "+(r.s.lengthInMeters/1000).toFixed(1)+" km · traffic "+(r.s.trafficDelayInSeconds>=60?"+"+Math.round(r.s.trafficDelayInSeconds/60)+" min":"clear")+" · tap to edit";
  if(fit)map.fitBounds(L.polyline(r.pts).getBounds(),{paddingTopLeft:[20,110],paddingBottomRight:[20,260]});
  if(nav.on){$("#neta").textContent="Arrive "+ist(Date.now()+r.s.travelTimeInSeconds*1000);$("#nrem").textContent=hm(r.s.travelTimeInSeconds)+" · "+(r.s.lengthInMeters/1000).toFixed(1)+" km";return}
  var h=routes.map(function(x,i){var s=x.s,dl=Math.round(s.trafficDelayInSeconds/60),diff=Math.round((s.travelTimeInSeconds-b)/60);
    return'<button class="r'+(i===sel?" on":"")+'" data-i="'+i+'"><div style="flex:1"><b>'+hm(s.travelTimeInSeconds)+'</b> <span class="sub">arrive '+ist(Date.now()+s.travelTimeInSeconds*1000)+'</span><div class="sub">'+(s.lengthInMeters/1000).toFixed(1)+' km · usually '+hm(s.noTrafficTravelTimeInSeconds)+'</div></div><div style="text-align:right">'+(i===0?'<div class="tag">BEST NOW</div>':'<div class="sub">+'+diff+' min</div>')+'<div class="'+(dl>=10?"bad":dl>=4?"":"okc")+'" style="font-weight:700">'+(dl>0?"+"+dl+" min traffic":"Clear")+'</div></div></button>'}).join("");
  $("#res").innerHTML=h+'<button class="go g" id="start">▶ Start navigation with voice</button>'+steps(r)+'<div class="sub" style="margin-top:8px">Live traffic, updated '+ist(Date.now())+'. Refreshes every 2 minutes.</div>';
  $("#res").style.display="block"}

var ARW={TURN_LEFT:"↰",TURN_RIGHT:"↱",SHARP_LEFT:"↰",SHARP_RIGHT:"↱",BEAR_LEFT:"↖",BEAR_RIGHT:"↗",KEEP_LEFT:"↖",KEEP_RIGHT:"↗",STRAIGHT:"↑",MAKE_UTURN:"↩",ARRIVE:"⚑",ARRIVE_LEFT:"⚑",ARRIVE_RIGHT:"⚑",DEPART:"●",ROUNDABOUT_LEFT:"⟳",ROUNDABOUT_RIGHT:"⟳",ROUNDABOUT_CROSS:"⟳",ROUNDABOUT_BACK:"⟳"};
function steps(r){var I=r.inst;if(!I.length)return"";
  var rows=I.map(function(x,i){var nx=I[i+1]?I[i+1].routeOffsetInMeters:r.s.lengthInMeters,d=nx-x.routeOffsetInMeters;
    return'<button class="r" style="border-width:1px;margin-top:6px;padding:9px 10px" data-s="'+i+'"><span style="font-size:22px;width:28px;text-align:center">'+(ARW[x.maneuver]||"↑")+'</span><span style="flex:1">'+esc(x.message||x.maneuver)+(i<I.length-1&&d>0?'<span class="sub"> · '+dist(d)+'</span>':'')+'</span></button>'}).join("");
  return'<details style="margin-top:10px"'+(dirOpen?" open":"")+'><summary style="font-weight:700;cursor:pointer;padding:6px 0">Directions · '+I.length+' steps</summary>'+rows+'</details>'}
$("#res").addEventListener("toggle",function(e){if(e.target.tagName==="DETAILS")dirOpen=e.target.open},true);
$("#res").addEventListener("click",function(e){
  if(e.target.closest("#start"))return startNav();
  var b=e.target.closest("[data-i]");if(b){sel=+b.dataset.i;return draw()}
  var q=e.target.closest("[data-s]");if(!q)return;var x=routes[sel].inst[+q.dataset.s];if(!x||!x.point)return;
  if(stepMk)map.removeLayer(stepMk);stepMk=L.circleMarker([x.point.latitude,x.point.longitude],{radius:9,color:"#fff",weight:3,fillColor:"#12233a",fillOpacity:1}).addTo(map);map.setView([x.point.latitude,x.point.longitude],16)});

/* voice navigation */
var nav={on:false,idx:0,said:-1,muted:false,w:null,rer:false,off:0,tRer:0};
function speak(t){if(nav.muted||!window.speechSynthesis)return;try{speechSynthesis.cancel();var u=new SpeechSynthesisUtterance(t);u.lang="en-IN";var v=speechSynthesis.getVoices().filter(function(x){return x.lang==="en-IN"})[0];if(v)u.voice=v;speechSynthesis.speak(u)}catch(e){}}
function sp(m){return dist(m).replace(" km"," kilometres").replace(" m"," metres")}
function hav(a,b){var R=6371000,t=Math.PI/180,dl=(b[0]-a[0])*t,dn=(b[1]-a[1])*t,x=Math.sin(dl/2)*Math.sin(dl/2)+Math.cos(a[0]*t)*Math.cos(b[0]*t)*Math.sin(dn/2)*Math.sin(dn/2);return 2*R*Math.asin(Math.sqrt(x))}
function startNav(){
  var r=routes[sel];if(!r||!r.inst.length)return say("No turn-by-turn steps for this route.");
  if(!navigator.geolocation)return say("Location is not available on this device.");
  camSaid={};prevLL=null;nav.on=true;nav.idx=r.inst.length>1?1:0;nav.said=-1;nav.off=0;nav.rer=false;
  $("#res").style.display="none";$("#panel").style.display="none";$("#nav").style.display="block";$("#nbar").style.display="flex";
  speak("Starting navigation. "+(r.inst[0].message||""));showStep();draw();
  nav.w=navigator.geolocation.watchPosition(onPos,function(){say("Can't get your location. Check permissions.",5000)},{enableHighAccuracy:true,maximumAge:1000,timeout:15000})}
function stopNav(){nav.on=false;if(nav.w!=null)navigator.geolocation.clearWatch(nav.w);nav.w=null;try{speechSynthesis.cancel()}catch(e){}
  $("#nav").style.display="none";$("#nbar").style.display="none";$("#panel").style.display="block";$("#res").style.display="block";draw()}
function showStep(d){var x=routes[sel].inst[nav.idx];if(!x)return;$("#na").textContent=ARW[x.maneuver]||"↑";$("#nm").textContent=x.message||"";$("#nd").textContent=d==null?"":dist(d)}
function onPos(p){
  var ll=[p.coords.latitude,p.coords.longitude],r=routes[sel],I=r.inst;
  if(me)me.setLatLng(ll);else me=L.circleMarker(ll,{radius:9,color:"#fff",weight:3,fillColor:"#1a73e8",fillOpacity:1}).addTo(map);
  map.setView(ll,Math.max(map.getZoom(),16),{animate:true});
  camAlert(ll,p.coords.heading,r);var x=I[nav.idx];if(!x||!x.point)return;
  var d=hav(ll,[x.point.latitude,x.point.longitude]),last_=nav.idx>=I.length-1;
  showStep(d);
  if(last_&&d<40){speak("You have arrived at your destination.");return stopNav()}
  if(d<35&&!last_){nav.idx++;nav.said=-1;return showStep()}
  if(d<=300&&nav.said!==nav.idx){nav.said=nav.idx;speak("In "+sp(d)+", "+(x.message||""))}
  var best=1e9;for(var i=0;i<r.pts.length;i+=3){var k=hav(ll,r.pts[i]);if(k<best)best=k}
  nav.off=best>120?nav.off+1:0;
  if(nav.off>=3&&!nav.rer&&Date.now()-nav.tRer>20000){nav.rer=true;nav.tRer=Date.now();nav.off=0;speak("Rerouting.");
    pts.from={lat:ll[0],lng:ll[1],name:"My location"};sel=0;
    Promise.all([resolve("from"),resolve("to")]).then(function(q){last=q;return getJSON(api("routing/1/calculateRoute/"+q[0].lat+","+q[0].lng+":"+q[1].lat+","+q[1].lng+"/json","&traffic=true&maxAlternatives=0&routeType=fastest&travelMode=car&computeTravelTimeFor=all&departAt=now&instructionsType=text&language=en-GB"))}).then(function(d){
      var n=d.routes[0];routes=[{s:n.summary,inst:(n.guidance&&n.guidance.instructions)||[],pts:[].concat.apply([],n.legs.map(function(l){return l.points.map(function(q){return[q.latitude,q.longitude]})}))}];
      nav.idx=routes[0].inst.length>1?1:0;nav.said=-1;nav.rer=false;showStep();draw()}).catch(function(){nav.rer=false})}}
$("#mute").onclick=function(){nav.muted=!nav.muted;this.textContent=nav.muted?"🔇 Voice off":"🔊 Voice on";if(nav.muted)try{speechSynthesis.cancel()}catch(e){}};
$("#stop").onclick=stopNav;

/* speed cameras: data ships with the site, so alerts work offline */
var CT=["Speed camera","Red light camera","Enforcement camera"],CAMS=[],camLayer=L.layerGroup(),camOn=false,camSaid={},prevLL=null;
var camKey={};
function addCams(a){a.forEach(function(c){var k=c[0].toFixed(4)+c[1].toFixed(4);if(!camKey[k]){camKey[k]=1;CAMS.push(c)}})}
function loadCams(){fetch("/cameras.json").then(function(r){return r.ok?r.json():[]}).then(function(a){if(Array.isArray(a))addCams(a);try{addCams(JSON.parse(localStorage.getItem("ta_cams")||"[]"))}catch(e){}showCams()}).catch(function(){})}
/* camera API: fetch cameras for an area, keep them for offline use */
function camsFor(bb){if(!navigator.onLine)return Promise.resolve();return getJSON("/api/cams?bbox="+bb.join(",")).then(function(a){if(!Array.isArray(a))return;var n=CAMS.length;addCams(a);if(CAMS.length>n){try{localStorage.setItem("ta_cams",JSON.stringify(CAMS.slice(-6000)))}catch(e){}}}).catch(function(){})}
function prefetchCams(p){var s=[],l=null;p.forEach(function(q){if(!l||hav(l,q)>12000){s.push(q);l=q}});
  Promise.all(s.slice(0,8).map(function(q){return camsFor([q[1]-.1,q[0]-.07,q[1]+.1,q[0]+.07].map(function(v){return Math.round(v*1e4)/1e4}))})).then(showCams)}
function reportCam(){if(!prevLL)return say("Waiting for GPS.",3000);if(!navigator.onLine)return say("You are offline. Report when you have signal.",4000);
  fetch("/api/cams",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({lat:prevLL[0],lon:prevLL[1],type:0})}).then(function(r){say(r.ok?"Camera reported. Thank you.":"Could not report (sign in or try later).",3500)}).catch(function(){say("Could not report.",3000)})}
$("#rep").onclick=reportCam;
function bearing(a,b){var t=Math.PI/180,y=Math.sin((b[1]-a[1])*t)*Math.cos(b[0]*t),x=Math.cos(a[0]*t)*Math.sin(b[0]*t)-Math.sin(a[0]*t)*Math.cos(b[0]*t)*Math.cos((b[1]-a[1])*t);return(Math.atan2(y,x)/t+360)%360}
function showCams(){camLayer.clearLayers();if(!camOn||map.getZoom()<12)return;var b=map.getBounds().pad(.1),n=0;
  for(var i=0;i<CAMS.length&&n<300;i++){var c=CAMS[i];if(b.contains([c[0],c[1]])){n++;L.marker([c[0],c[1]],{icon:L.divIcon({className:"",html:'<div style="background:#c0392b;color:#fff;border:2px solid #fff;border-radius:50%;width:22px;height:22px;text-align:center;font-size:12px;line-height:18px">📷</div>',iconSize:[22,22]})}).addTo(camLayer).bindPopup(CT[c[3]|0]+(c[4]==="user"?" (reported by drivers)":"")+(c[2]?"<br>Limit "+c[2]+" km/h":""))}}}
$("#cam").onclick=function(){camOn=!camOn;this.classList.toggle("on",camOn);if(camOn){camLayer.addTo(map);if(!CAMS.length)say("No camera data loaded.",3000);else if(map.getZoom()<12)say("Zoom in to see cameras.",3000)}else map.removeLayer(camLayer);showCams()};
map.on("moveend",showCams);
function camAlert(ll,hd,r){
  if(!CAMS.length)return;
  if(hd==null||isNaN(hd))hd=prevLL?bearing(prevLL,ll):null;
  prevLL=ll;
  for(var i=0;i<CAMS.length;i++){var c=CAMS[i];
    if(camSaid[i]||Math.abs(c[0]-ll[0])>.006||Math.abs(c[1]-ll[1])>.006)continue;
    var d=hav(ll,[c[0],c[1]]);if(d>450)continue;
    if(hd!=null&&Math.abs(((bearing(ll,[c[0],c[1]])-hd)+540)%360-180)>50)continue;
    var on=false;for(var k=0;k<r.pts.length;k+=2){if(hav([c[0],c[1]],r.pts[k])<45){on=true;break}}
    if(!on)continue;
    camSaid[i]=1;speak(CT[c[3]|0]+" ahead in "+sp(d)+(c[2]?", limit "+c[2]:""));say((c[3]===1?"🚦 ":"📷 ")+CT[c[3]|0]+" ahead"+(c[2]?" · limit "+c[2]+" km/h":""),5000);break}}

/* saved route: keeps working with no signal */
function saveLast(){try{localStorage.setItem("ta_last_"+(window.TA_UID||""),JSON.stringify({l:last,r:routes[sel]}));$("#resume").style.display="inline-block"}catch(e){}}
function chkResume(){try{if(localStorage.getItem("ta_last_"+(window.TA_UID||"")))$("#resume").style.display="inline-block"}catch(e){}}
$("#resume").onclick=function(){try{var d=JSON.parse(localStorage.getItem("ta_last_"+(window.TA_UID||"")));last=d.l;routes=[d.r];sel=0;pts.to=last[1];$("#sumt").textContent=last[0].name.split(",")[0]+" → "+last[1].name.split(",")[0];collapse(true);draw(true);say("Saved route loaded. Navigation and voice work without internet.",5000)}catch(e){say("No saved route yet.",3000)}};

/* incidents */
var CAT={1:"Accident",2:"Fog",3:"Dangerous conditions",4:"Rain",5:"Ice",6:"Traffic jam",7:"Lane closed",8:"Road closed",9:"Roadworks",10:"Wind",11:"Flooding",14:"Broken-down vehicle"};
function incidents(){if(map.getZoom()<10)return say("Zoom in a little to load incidents.");
  var b=map.getBounds();say("Loading incidents…",0);
  var f=encodeURIComponent("{incidents{geometry{type,coordinates},properties{iconCategory,magnitudeOfDelay,events{description},from,to,delay}}}");
  getJSON(api("traffic/services/5/incidentDetails","&bbox="+b.getWest()+","+b.getSouth()+","+b.getEast()+","+b.getNorth()+"&fields="+f+"&language=en-GB&timeValidityFilter=present")).then(function(d){
    incLayer.clearLayers();var n=0;
    (d.incidents||[]).forEach(function(i){var g=i.geometry,c=g.type==="Point"?g.coordinates:g.coordinates[0],p=i.properties;if(!c)return;n++;
      var col=p.magnitudeOfDelay>=3?"#c0392b":p.magnitudeOfDelay===2?"#d99a1f":"#5d6b7c";
      L.circleMarker([c[1],c[0]],{radius:8,color:"#fff",weight:2,fillColor:col,fillOpacity:1}).addTo(incLayer).bindPopup("<b>"+esc(CAT[p.iconCategory]||"Incident")+"</b><br>"+esc((p.events&&p.events[0]&&p.events[0].description)||"")+"<br>"+esc((p.from||"")+(p.to?" to "+p.to:""))+(p.delay?"<br>Delay about "+Math.round(p.delay/60)+" min":""))});
    say(n?n+" incidents in view":"No incidents reported in view",3000)}).catch(function(e){say(e.message,6000)})}

$("#go").onclick=function(){go(false)};
$("#swap").onclick=function(){var a=$("#from").value,b=$("#to").value;$("#from").value=b;$("#to").value=a;var t=pts.from;pts.from=pts.to;pts.to=t};
$("#tf").onclick=function(){trafficOn=!trafficOn;this.classList.toggle("on",trafficOn);this.textContent=trafficOn?"Traffic on":"Traffic off";if(flow){trafficOn?flow.addTo(map):map.removeLayer(flow)}};
$("#inc").onclick=incidents;
$("#chips").innerHTML=PLACES.map(function(p,i){return'<button class="chip" data-p="'+i+'">'+esc(p[0])+'</button>'}).join("");
$("#chips").addEventListener("click",function(e){var b=e.target.closest("[data-p]");if(!b)return;var p=PLACES[b.dataset.p];$("#to").value=p[0];pts.to={lat:p[1],lng:p[2],name:p[0]};go(false)});
setInterval(function(){if(last&&!document.hidden&&!nav.rer&&!nav.on)go(true)},120000);

