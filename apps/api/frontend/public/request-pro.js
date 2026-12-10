(function(){
  'use strict';
  function value(sel){var el=document.querySelector(sel);return el?el.value:'';}
  document.addEventListener('click',function(ev){
    var btn=ev.target&&ev.target.closest&&ev.target.closest('#oauthFetchToken');
    if(!btn)return;
    ev.preventDefault();ev.stopPropagation();
    var tokenUrl=value('[data-auth="tokenUrl"]'), clientId=value('[data-auth="clientId"]'),
        clientSecret=value('[data-auth="clientSecret"]'), scope=value('[data-auth="scope"]'),
        grantType=value('[data-auth="grantType"]')||'client_credentials',
        refreshToken=value('[data-auth="refreshToken"]'), code=value('[data-auth="code"]'),
        redirectUri=value('[data-auth="redirectUri"]'), codeVerifier=(window.__AEW&&window.__AEW.T&&window.__AEW.T().req.auth.codeVerifier)||'';
    var st=document.querySelector('#oauthStatus');
    if(!tokenUrl){if(st)st.textContent='Token URL is required.';return;}
    btn.disabled=true;if(st)st.textContent='Fetching…';
    fetch('/api/oauth/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tokenUrl:tokenUrl,grantType:grantType,clientId:clientId,clientSecret:clientSecret,scope:scope,refreshToken:refreshToken,code:code,redirectUri:redirectUri,codeVerifier:codeVerifier})})
      .then(async function(r){var d=await r.json().catch(function(){return{}});if(!r.ok)throw new Error(d.error||('HTTP '+r.status));return d;})
      .then(function(d){var data=d&&d.token||{},token=data.access_token||data.id_token;if(!token)throw new Error('No access_token returned.');var input=document.querySelector('[data-auth="token"]');if(input){input.value=token;input.dispatchEvent(new Event('input',{bubbles:true}));}var t=window.__AEW&&window.__AEW.T&&window.__AEW.T();if(t&&t.req&&t.req.auth){t.req.auth.token=token;if(data.refresh_token)t.req.auth.refreshToken=data.refresh_token;if(data.expires_in)t.req.auth.expiresAt=Date.now()+Number(data.expires_in)*1000;t.dirty=true;}if(st)st.textContent='Token acquired'+(data.expires_in?' · expires in '+data.expires_in+'s':'')+'.';})
      .catch(function(e){if(st)st.textContent=e.message||'Token request failed.';})
      .finally(function(){btn.disabled=false;});
  },true);
})();
