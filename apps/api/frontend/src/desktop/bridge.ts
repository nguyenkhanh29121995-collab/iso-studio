export type DesktopRuntime='tauri'|'pywebview'|'browser';

declare global {
  interface Window {
    __TAURI__?:{core?:{invoke:<T=unknown>(command:string,args?:Record<string,unknown>)=>Promise<T>}};
    pywebview?:{api?:Record<string,(...args:any[])=>Promise<any>>};
    __API_WORKSPACE_DESKTOP__?:{runtime:DesktopRuntime};
  }
}

const TOKEN_KEY='api-workspace.desktop-token';
const ENGINE_PORT_KEY='api-workspace.engine-port';

export function installDesktopRuntime(){
  const params=new URLSearchParams(window.location.search);
  const incoming=params.get('desktopToken');
  const incomingPort=params.get('enginePort');
  if(incoming)sessionStorage.setItem(TOKEN_KEY,incoming);
  if(incomingPort)sessionStorage.setItem(ENGINE_PORT_KEY,incomingPort);
  const runtime:DesktopRuntime=window.__TAURI__?.core?'tauri':window.pywebview?.api?'pywebview':'browser';
  window.__API_WORKSPACE_DESKTOP__={runtime};
  const token=sessionStorage.getItem(TOKEN_KEY)||'';
  const enginePort=sessionStorage.getItem(ENGINE_PORT_KEY)||'';
  if(!token||(window.fetch as any).__desktopWrapped)return runtime;
  const engineOrigin=runtime==='tauri'&&enginePort?`http://127.0.0.1:${enginePort}`:'';
  const original=window.fetch.bind(window);
  const wrapped:typeof window.fetch=(input,init={})=>{
    const raw=typeof input==='string'?input:input instanceof URL?input.toString():input.url;
    const parsed=new URL(raw,window.location.href);
    const path=parsed.pathname;
    if(!path.startsWith('/api/')&&!path.startsWith('/mock/'))return original(input,init);
    const headers=new Headers(input instanceof Request?input.headers:init.headers);
    headers.set('X-Desktop-Token',token);
    const target=engineOrigin?engineOrigin+path+parsed.search:raw;
    if(input instanceof Request)return original(new Request(target,input),{...init,headers});
    return original(target,{...init,headers});
  };
  (wrapped as any).__desktopWrapped=true;
  window.fetch=wrapped;
  return runtime;
}

async function invoke<T>(command:string,args?:Record<string,unknown>):Promise<T>{
  const tauri=window.__TAURI__?.core?.invoke;
  if(!tauri)throw new Error('This native action is available in the Tauri desktop app.');
  return tauri<T>(command,args);
}

export const desktopBridge={
  runtime:()=>window.__API_WORKSPACE_DESKTOP__?.runtime||'browser',
  async chooseFolder(){
    if(window.__TAURI__?.core)return invoke<string|null>('choose_folder');
    const api=window.pywebview?.api?.choose_project;
    if(api)return api();
    // V79: the web version browses the server machine's folders (public/folder-picker.js)
    const picker=(window as unknown as {AEWFolderPicker?:{open:()=>Promise<string|null>}}).AEWFolderPicker;
    return picker?picker.open():null;
  },
  async revealPath(path:string){return invoke<void>('reveal_path',{path})},
  async notify(title:string,body:string){return invoke<void>('show_notification',{title,body})},
  async appInfo(){
    if(window.__TAURI__?.core)return invoke<Record<string,unknown>>('desktop_info');
    const api=window.pywebview?.api?.app_info;
    return api?api():{native:false,runtime:'browser'};
  },
  async storageGet(){
    if(window.__TAURI__?.core)return invoke<Record<string,unknown>>('storage_get');
    const response=await fetch('/api/storage/config');const data=await response.json();
    if(!response.ok||data.ok===false)throw new Error(data.error||'Could not load storage settings.');
    return data.config as Record<string,unknown>;
  },
  async storageSave(config:Record<string,unknown>,password?:string){
    if(window.__TAURI__?.core)return invoke<Record<string,unknown>>('storage_save',{config,password:password||null});
    const response=await fetch('/api/storage/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({config,password:password||null})});
    const data=await response.json();if(!response.ok||data.ok===false)throw new Error(data.error||'Could not save storage settings.');
    return data.config as Record<string,unknown>;
  },
  async storageRestart(){
    if(window.__TAURI__?.core)return invoke<void>('storage_restart');
    throw new Error('Storage settings were saved. Restart py app.py to switch the active database engine.');
  },
  async storageTestConnection(){
    if(window.__TAURI__?.core)return invoke<string>('storage_test_connection');
    const response=await fetch('/api/storage/test',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    const data=await response.json();if(!response.ok||data.ok===false)throw new Error(data.error||'PostgreSQL connection failed.');
    return String(data.message||'PostgreSQL connection successful.');
  },
  async storageMigrate(direction:'sqlite-to-postgres'|'postgres-to-sqlite'){
    if(window.__TAURI__?.core)return invoke<string>('storage_migrate',{direction});
    const response=await fetch('/api/storage/migrate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({direction})});
    const data=await response.json();if(!response.ok||data.ok===false)throw new Error(data.error||'Storage migration failed.');
    return String(data.message||`Migration ${direction} completed.`);
  },
};

