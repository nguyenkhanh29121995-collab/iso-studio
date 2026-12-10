(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  const tokenKey = 'api-workspace.desktop-token';
  const portKey = 'api-workspace.engine-port';
  if (params.get('desktopToken')) sessionStorage.setItem(tokenKey, params.get('desktopToken'));
  if (params.get('enginePort')) sessionStorage.setItem(portKey, params.get('enginePort'));
  const token = sessionStorage.getItem(tokenKey) || '';
  const port = sessionStorage.getItem(portKey) || '';
  if (!token || !port) return;
  const origin = `http://127.0.0.1:${port}`;
  const route = raw => {
    try {
      const u = new URL(String(raw), location.href);
      return (u.pathname.startsWith('/api/') || u.pathname.startsWith('/mock/'))
        ? origin + u.pathname + u.search + u.hash : raw;
    } catch (_) { return raw; }
  };

  if (!window.fetch.__engineProxy) {
    const nativeFetch = window.fetch.bind(window);
    const proxiedFetch = (input, init={}) => {
      const raw = input instanceof Request ? input.url : input;
      const target = route(raw);
      if (target === raw) return nativeFetch(input, init);
      const headers = new Headers(input instanceof Request ? input.headers : init.headers);
      headers.set('X-Desktop-Token', token);
      if (input instanceof Request) return nativeFetch(new Request(target, input), {...init, headers});
      return nativeFetch(target, {...init, headers});
    };
    proxiedFetch.__engineProxy = true;
    window.fetch = proxiedFetch;
  }

  const nativeOpen = XMLHttpRequest.prototype.open;
  const nativeSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function(method, url, ...rest) {
    const target = route(url);
    this.__apiEngineRequest = target !== url;
    return nativeOpen.call(this, method, target, ...rest);
  };
  XMLHttpRequest.prototype.send = function(body) {
    if (this.__apiEngineRequest) {
      try { this.setRequestHeader('X-Desktop-Token', token); } catch (_) {}
    }
    return nativeSend.call(this, body);
  };
})();
