/* Sign up / sign in screen. Passwords are never stored on the device. */
(function(){
var d=document,mode="login",el=d.createElement("div");
var st=d.createElement("style");st.textContent="#auth{position:fixed;inset:0;z-index:3000;background:var(--bg);display:none;align-items:center;justify-content:center;padding:20px}#auth form{width:100%;max-width:380px}#auth h1{margin:0 0 4px;font-size:26px}#auth input{border-bottom:1px solid var(--line);margin-top:10px}#auth .err{color:var(--bad);min-height:20px;margin-top:8px}#auth .lk{margin-top:14px;color:var(--ok);font-weight:700;display:block}";d.head.appendChild(st);
el.id="auth";el.innerHTML='<form id="af" novalidate><h1>Traffic Ahead</h1><div class="sub" id="at"></div><input id="an" placeholder="Your name" autocomplete="name" maxlength="60"><input id="ae" type="email" placeholder="Email" autocomplete="email" required><input id="ap" type="password" placeholder="Password" required maxlength="128"><div class="sub" id="ah"></div><div class="err" id="ar" role="alert"></div><button class="go g" id="ab" type="submit"></button><button type="button" class="lk" id="am"></button><div class="sub" style="text-align:center;margin-top:14px">or</div><div id="gb" style="margin-top:10px;display:flex;justify-content:center"></div></form>';
d.body.appendChild(el);
function $a(s){return el.querySelector(s)}
function view(){var s=mode==="signup";$a("#an").style.display=s?"block":"none";$a("#at").textContent=s?"Create your account":"Sign in to continue";$a("#ab").textContent=s?"Create account":"Sign in";$a("#am").textContent=s?"I already have an account":"New here? Create an account";$a("#ah").textContent=s?"Use at least 10 characters.":"";$a("#ap").autocomplete=s?"new-password":"current-password";$a("#ar").textContent=""}
$a("#am").onclick=function(){mode=mode==="login"?"signup":"login";view()};
function enter(u,online){window.TA_UID=u.email;el.style.display="none";
  try{localStorage.setItem("ta_u",JSON.stringify({email:u.email,name:u.name,t:online?Date.now():(JSON.parse(localStorage.getItem("ta_u")||"{}").t||Date.now())}))}catch(e){}
  if(!enter.done){enter.done=1;boot();if(!$("#out")){var b=d.createElement("button");b.className="chip";b.id="out";b.textContent="Sign out ("+(u.name||u.email).split(" ")[0]+")";b.onclick=out;$("#resume").parentNode.appendChild(b)}}}
function out(){var done=function(){try{["ta_u","ta_tk","ta_cams"].concat(Object.keys(localStorage).filter(function(k){return k.indexOf("ta_last")===0})).forEach(function(k){localStorage.removeItem(k)})}catch(e){}if(window.caches)caches.delete("ta-tiles-1");location.reload()};
  fetch("/api/auth/logout",{method:"POST",headers:{"content-type":"application/json"},body:"{}"}).then(done,done)}
window.showLogin=function(){enter.done=0;el.style.display="flex";view()};
$a("#af").onsubmit=function(e){e.preventDefault();var b=$a("#ab"),em=$a("#ae").value,pw=$a("#ap").value;
  if(!em||!pw){$a("#ar").textContent="Enter your email and password.";return}
  b.disabled=true;$a("#ar").textContent="";
  fetch("/api/auth/"+mode,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email:em,password:pw,name:$a("#an").value})})
   .then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})})
   .then(function(x){b.disabled=false;if(!x.ok){$a("#ar").textContent=x.j.error||"Something went wrong.";return}$a("#ap").value="";enter(x.j,true)})
   .catch(function(){b.disabled=false;$a("#ar").textContent="No internet. Sign in once online; after that the app opens offline."})};
/* Google sign-in (Google Identity Services); the server verifies Google's signed token */
fetch("/api/auth/config").then(function(r){return r.json()}).then(function(c){if(!c.google)return;var s=d.createElement("script");s.src="https://accounts.google.com/gsi/client";s.async=true;
  s.onload=function(){google.accounts.id.initialize({client_id:c.google,callback:function(g){
    fetch("/api/auth/google",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({credential:g.credential})})
     .then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})})
     .then(function(x){if(!x.ok){$a("#ar").textContent=x.j.error||"Google sign-in failed.";return}enter(x.j,true)})
     .catch(function(){$a("#ar").textContent="No internet. Try again when online."})}});
    google.accounts.id.renderButton($a("#gb"),{theme:"outline",size:"large",width:320,text:"continue_with"})};
  d.head.appendChild(s)}).catch(function(){});
/* start: check the session; if there is no signal, allow a recent sign-in to open the app offline (14 days) */
function offlineOk(){try{var u=JSON.parse(localStorage.getItem("ta_u"));return u&&Date.now()-u.t<14*864e5?u:null}catch(e){return null}}
fetch("/api/auth/me",{cache:"no-store"}).then(function(r){if(r.status===401){try{localStorage.removeItem("ta_u")}catch(e){}return showLogin()}if(!r.ok)throw 0;return r.json().then(function(u){enter(u,true)})})
 .catch(function(){var u=offlineOk();if(u)enter(u,false);else showLogin()});
})();
