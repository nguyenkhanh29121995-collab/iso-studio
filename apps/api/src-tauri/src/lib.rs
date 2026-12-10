use keyring::Entry;
use rand::{distributions::Alphanumeric, Rng};
use serde::{Deserialize, Serialize};
use std::{fs::OpenOptions, io::Write as FileWrite, net::{TcpListener, TcpStream}, path::{Path, PathBuf}, sync::Mutex, thread, time::Duration};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_shell::{process::{CommandChild, CommandEvent}, ShellExt};
use url::Url;

const KEYCHAIN_SERVICE: &str = "com.apiengineering.workspace";
const KEYCHAIN_ACCOUNT: &str = "postgres:default";
const LEGACY_KEYCHAIN_SERVICE: &str = "com.apiengineering.workspace.postgres";
const LEGACY_KEYCHAIN_ACCOUNT: &str = "default";

struct EngineProcess(Mutex<Option<CommandChild>>);
struct RuntimeState { port: u16, token: String, data_dir: PathBuf }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StorageConfig {
    engine: String,
    host: String,
    port: u16,
    database: String,
    username: String,
    ssl_mode: String,
    ca_certificate: String,
}
impl Default for StorageConfig {
    fn default() -> Self { Self { engine:"sqlite".into(), host:"localhost".into(), port:5432, database:"apiclient".into(), username:"postgres".into(), ssl_mode:"prefer".into(), ca_certificate:String::new() } }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct StorageConfigView { engine:String, host:String, port:u16, database:String, username:String, ssl_mode:String, ca_certificate:String, has_password:bool }

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DesktopInfo { native: bool, runtime: &'static str, version: &'static str, engine_port: u16 }

#[tauri::command]
fn choose_folder() -> Option<String> { rfd::FileDialog::new().pick_folder().map(|p| p.to_string_lossy().into_owned()) }
#[tauri::command]
fn desktop_info(state: tauri::State<'_, RuntimeState>) -> DesktopInfo { DesktopInfo { native:true, runtime:"tauri", version:env!("CARGO_PKG_VERSION"), engine_port:state.port } }
#[tauri::command]
fn show_notification(app: tauri::AppHandle, title: String, body: String) -> Result<(), String> { app.notification().builder().title(title).body(body).show().map_err(|e| e.to_string()) }
#[tauri::command]
fn reveal_path(path: String) -> Result<(), String> {
    let target=PathBuf::from(path); if !target.exists(){return Err("The requested path does not exist.".into())}
    #[cfg(target_os="windows")] std::process::Command::new("explorer").args(["/select,",&target.to_string_lossy()]).spawn().map_err(|e|e.to_string())?;
    #[cfg(target_os="macos")] std::process::Command::new("open").args(["-R",&target.to_string_lossy()]).spawn().map_err(|e|e.to_string())?;
    #[cfg(target_os="linux")] std::process::Command::new("xdg-open").arg(target.parent().unwrap_or(&target)).spawn().map_err(|e|e.to_string())?;
    Ok(())
}

fn ensure_data_layout(data_dir:&Path)->Result<(),String>{
    std::fs::create_dir_all(data_dir).map_err(|e|e.to_string())?;
    for name in ["backups","logs","config","cache","recovery","diagnostics"]{
        std::fs::create_dir_all(data_dir.join(name)).map_err(|e|e.to_string())?;
    }
    std::fs::create_dir_all(data_dir.join("recovery").join("sessions")).map_err(|e|e.to_string())?;
    Ok(())
}
fn config_path(data_dir:&Path)->PathBuf{data_dir.join("config").join("storage.json")}
fn load_storage(data_dir:&Path)->StorageConfig{
    let preferred=config_path(data_dir);
    let legacy=data_dir.join("storage.json");
    std::fs::read_to_string(&preferred).ok().or_else(||std::fs::read_to_string(&legacy).ok())
        .and_then(|s|serde_json::from_str(&s).ok()).unwrap_or_default()
}
fn save_storage_file(data_dir:&Path,cfg:&StorageConfig)->Result<(),String>{
    let text=serde_json::to_string_pretty(cfg).map_err(|e|e.to_string())?;
    std::fs::write(config_path(data_dir),text).map_err(|e|e.to_string())
}
fn keychain()->Result<Entry,String>{Entry::new(KEYCHAIN_SERVICE,KEYCHAIN_ACCOUNT).map_err(|e|e.to_string())}
fn get_password()->Result<String,String>{
    match keychain()?.get_password(){
        Ok(value) if !value.is_empty()=>Ok(value),
        _=>{
            let legacy=Entry::new(LEGACY_KEYCHAIN_SERVICE,LEGACY_KEYCHAIN_ACCOUNT).map_err(|e|e.to_string())?;
            legacy.get_password().map_err(|e|e.to_string())
        }
    }
}
fn set_password(value:&str)->Result<(),String>{keychain()?.set_password(value).map_err(|e|e.to_string())}
fn has_password()->bool{get_password().map(|p|!p.is_empty()).unwrap_or(false)}
fn postgres_dsn(cfg:&StorageConfig,password:&str)->Result<String,String>{
    let mut url=Url::parse("postgresql://localhost/").map_err(|e|e.to_string())?;
    url.set_host(Some(&cfg.host)).map_err(|_|"Invalid PostgreSQL host".to_string())?;
    url.set_port(Some(cfg.port)).map_err(|_|"Invalid PostgreSQL port".to_string())?;
    url.set_username(&cfg.username).map_err(|_|"Invalid PostgreSQL username".to_string())?;
    url.set_password(Some(password)).map_err(|_|"Invalid PostgreSQL password".to_string())?;
    url.set_path(&format!("/{}",cfg.database));
    url.query_pairs_mut().append_pair("sslmode",&cfg.ssl_mode);
    if !cfg.ca_certificate.trim().is_empty(){url.query_pairs_mut().append_pair("sslrootcert",cfg.ca_certificate.trim());}
    Ok(url.to_string())
}

#[tauri::command]
fn storage_get(state:tauri::State<'_,RuntimeState>)->StorageConfigView{
    let c=load_storage(&state.data_dir); StorageConfigView{engine:c.engine,host:c.host,port:c.port,database:c.database,username:c.username,ssl_mode:c.ssl_mode,ca_certificate:c.ca_certificate,has_password:has_password()}
}
#[tauri::command]
fn storage_save(state:tauri::State<'_,RuntimeState>, config:StorageConfig, password:Option<String>)->Result<StorageConfigView,String>{
    if config.engine!="sqlite"&&config.engine!="postgres"{return Err("Storage engine must be sqlite or postgres.".into())}
    if config.engine=="postgres"&&(config.host.trim().is_empty()||config.database.trim().is_empty()||config.username.trim().is_empty()){return Err("Host, database and username are required for PostgreSQL.".into())}
    save_storage_file(&state.data_dir,&config)?;
    if let Some(p)=password{if !p.is_empty(){set_password(&p)?;}}
    Ok(StorageConfigView{engine:config.engine,host:config.host,port:config.port,database:config.database,username:config.username,ssl_mode:config.ssl_mode,ca_certificate:config.ca_certificate,has_password:has_password()})
}

fn free_port()->Result<u16,String>{let s=TcpListener::bind(("127.0.0.1",0)).map_err(|e|e.to_string())?;Ok(s.local_addr().map_err(|e|e.to_string())?.port())}
fn wait_for_engine(port:u16,token:&str)->Result<(),String>{use std::io::{Read,Write};for _ in 0..250{if let Ok(mut s)=TcpStream::connect(("127.0.0.1",port)){let req=format!("GET /api/ping HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Desktop-Token: {}\r\nConnection: close\r\n\r\n",token);if s.write_all(req.as_bytes()).is_ok(){let mut r=String::new();let _=s.read_to_string(&mut r);if r.starts_with("HTTP/1.0 200")||r.starts_with("HTTP/1.1 200"){return Ok(())}}}thread::sleep(Duration::from_millis(100));}Err("The local engine did not become ready.".into())}
fn write_log(path:&Path,message:&str,truncate:bool){let rotate=!truncate&&path.metadata().map(|m|m.len()>=2_000_000).unwrap_or(false);let mut o=OpenOptions::new();o.create(true).write(true);if truncate||rotate{o.truncate(true)}else{o.append(true)};if let Ok(mut f)=o.open(path){let _=writeln!(f,"{}",message)}}
fn startup_log(data_dir:&Path,message:&str,truncate:bool){write_log(&data_dir.join("logs").join("startup.log"),message,truncate)}

fn sidecar_command(app:&tauri::AppHandle,state:&RuntimeState,cfg:&StorageConfig,extra:Vec<String>)->Result<tauri_plugin_shell::process::Command,String>{
    let mut args=vec![state.port.to_string(),"--desktop".into(),"--desktop-token".into(),state.token.clone(),"--data-dir".into(),state.data_dir.to_string_lossy().into_owned()];
    let mut cmd=app.shell().sidecar("api-workspace-engine").map_err(|e|e.to_string())?;
    let force_sqlite=extra.iter().any(|value|value=="--sqlite");
    // Normal desktop startup is PostgreSQL-first with SQLite fallback, matching
    // `py app.py`.  If a stored PostgreSQL secret is available, pass the saved
    // connection as the probe candidate.  Otherwise the Python sidecar probes
    // its historical local PostgreSQL default and falls back automatically.
    if !force_sqlite {
        if let Ok(pw)=get_password(){
            if let Ok(dsn)=postgres_dsn(cfg,&pw){cmd=cmd.env("DATABASE_URL",dsn);}
        }
    }
    args.extend(extra); Ok(cmd.args(args))
}
fn stop_engine(state:&tauri::State<'_,EngineProcess>){if let Ok(mut slot)=state.0.lock(){if let Some(child)=slot.take(){let _=child.kill();}}}
fn start_engine_with_args(app:&tauri::AppHandle,process:&tauri::State<'_,EngineProcess>,state:&RuntimeState,cfg:&StorageConfig,window:&tauri::WebviewWindow,extra:Vec<String>)->Result<(),String>{
    stop_engine(process); thread::sleep(Duration::from_millis(180));
    let command=sidecar_command(app,state,cfg,extra)?;
    let (mut events,child)=command.spawn().map_err(|e|e.to_string())?; if let Ok(mut slot)=process.0.lock(){*slot=Some(child)}
    let log=state.data_dir.join("logs").join("engine.log");write_log(&log,"Python sidecar output",true);tauri::async_runtime::spawn(async move{while let Some(ev)=events.recv().await{let line=match ev{CommandEvent::Stdout(b)=>format!("OUT {}",String::from_utf8_lossy(&b)),CommandEvent::Stderr(b)=>format!("ERR {}",String::from_utf8_lossy(&b)),CommandEvent::Error(e)=>format!("EVENT ERROR {}",e),CommandEvent::Terminated(p)=>format!("TERMINATED {:?}",p),_=>continue};write_log(&log,line.trim_end(),false)}});
    let port=state.port;let token=state.token.clone();let data_dir=state.data_dir.clone();let win=window.clone();let is_pg=cfg.engine=="postgres";
    thread::spawn(move||match wait_for_engine(port,&token){Ok(())=>{let destination=format!("/?desktop=tauri&desktopToken={}&enginePort={}",token,port);let script=format!("window.location.replace({});",serde_json::to_string(&destination).unwrap());let _=win.eval(&script);},Err(e)=>{startup_log(&data_dir,&format!("STARTUP ERROR: {}",e),false);let detail=if is_pg{"PostgreSQL could not be reached. Choose Retry PostgreSQL, Work Offline with SQLite, or Cancel startup."}else{"The local SQLite engine could not start."};let script=format!("document.body.classList.add('failed');document.getElementById('startup-status').textContent='Startup failed';document.getElementById('startup-detail').textContent={};document.getElementById('startup-actions').hidden=false;document.getElementById('retry-postgres').hidden={};document.getElementById('work-offline').hidden={};",serde_json::to_string(detail).unwrap(),if is_pg{"false"}else{"true"},if is_pg{"false"}else{"true"});let _=win.eval(&script);}});
    Ok(())
}
fn start_engine(app:&tauri::AppHandle,process:&tauri::State<'_,EngineProcess>,state:&RuntimeState,cfg:&StorageConfig,window:&tauri::WebviewWindow)->Result<(),String>{
    start_engine_with_args(app,process,state,cfg,window,vec![])
}

#[tauri::command]
fn storage_restart(app:tauri::AppHandle,window:tauri::WebviewWindow,process:tauri::State<'_,EngineProcess>,state:tauri::State<'_,RuntimeState>)->Result<(),String>{let cfg=load_storage(&state.data_dir);start_engine(&app,&process,&state,&cfg,&window)}
#[tauri::command]
fn retry_postgres_startup(app:tauri::AppHandle,window:tauri::WebviewWindow,process:tauri::State<'_,EngineProcess>,state:tauri::State<'_,RuntimeState>)->Result<(),String>{let mut cfg=load_storage(&state.data_dir);cfg.engine="postgres".into();start_engine(&app,&process,&state,&cfg,&window)}
#[tauri::command]
fn work_offline_sqlite(app:tauri::AppHandle,window:tauri::WebviewWindow,process:tauri::State<'_,EngineProcess>,state:tauri::State<'_,RuntimeState>)->Result<(),String>{let mut cfg=load_storage(&state.data_dir);cfg.engine="sqlite".into();start_engine_with_args(&app,&process,&state,&cfg,&window,vec!["--sqlite".into()])}
#[tauri::command]
fn cancel_startup(app:tauri::AppHandle){app.exit(0)}

#[tauri::command]
async fn storage_test_connection(app:tauri::AppHandle,state:tauri::State<'_,RuntimeState>)->Result<String,String>{
    let mut cfg=load_storage(&state.data_dir);cfg.engine="postgres".into();let pw=get_password().map_err(|_|"No PostgreSQL password is stored in Keychain.".to_string())?;let dsn=postgres_dsn(&cfg,&pw)?;
    let out=app.shell().sidecar("api-workspace-engine").map_err(|e|e.to_string())?.args(vec!["0".to_string(),"--storage-probe".to_string(),"--data-dir".to_string(),state.data_dir.to_string_lossy().into_owned()]).env("DATABASE_URL",dsn).env("API_WORKSPACE_REQUIRE_POSTGRES","1").output().await.map_err(|e|e.to_string())?;
    if out.status.success(){Ok("PostgreSQL connection successful.".into())}else{Err(String::from_utf8_lossy(&out.stderr).trim().to_string())}
}
#[tauri::command]
async fn storage_migrate(app:tauri::AppHandle,state:tauri::State<'_,RuntimeState>,direction:String)->Result<String,String>{
    if direction!="sqlite-to-postgres"&&direction!="postgres-to-sqlite"{return Err("Unsupported migration direction.".into())}
    let cfg=load_storage(&state.data_dir);let pw=get_password().map_err(|_|"No PostgreSQL password is stored in Keychain.".to_string())?;let dsn=postgres_dsn(&cfg,&pw)?;
    let mut args=vec!["0".to_string(),"--storage-migrate".into(),direction.clone(),"--data-dir".into(),state.data_dir.to_string_lossy().into_owned()];if direction=="postgres-to-sqlite"{args.push("--sqlite".into())}
    let out=app.shell().sidecar("api-workspace-engine").map_err(|e|e.to_string())?.args(args).env("DATABASE_URL",dsn).env("API_WORKSPACE_REQUIRE_POSTGRES",if direction=="sqlite-to-postgres"{"1"}else{"0"}).output().await.map_err(|e|e.to_string())?;
    if out.status.success(){Ok(format!("Migration {} completed.",direction))}else{Err(String::from_utf8_lossy(&out.stderr).trim().to_string())}
}


async fn run_recovery_sidecar(app:&tauri::AppHandle,state:&RuntimeState,flag:&str)->Result<String,String>{
    let out=app.shell().sidecar("api-workspace-engine").map_err(|e|e.to_string())?
        .args(vec!["0".to_string(),flag.to_string(),"--sqlite".to_string(),"--data-dir".to_string(),state.data_dir.to_string_lossy().into_owned()])
        .output().await.map_err(|e|e.to_string())?;
    if out.status.success(){Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())}
    else{Err(String::from_utf8_lossy(&out.stderr).trim().to_string())}
}
#[tauri::command]
async fn recovery_restore_latest(app:tauri::AppHandle,state:tauri::State<'_,RuntimeState>)->Result<String,String>{run_recovery_sidecar(&app,&state,"--restore-latest-backup").await}
#[tauri::command]
async fn recovery_export_diagnostics(app:tauri::AppHandle,state:tauri::State<'_,RuntimeState>)->Result<String,String>{run_recovery_sidecar(&app,&state,"--diagnostics-now").await}
#[tauri::command]
fn open_logs(state:tauri::State<'_,RuntimeState>)->Result<(),String>{
    let target=state.data_dir.join("logs");
    #[cfg(target_os="macos")] std::process::Command::new("open").arg(&target).spawn().map_err(|e|e.to_string())?;
    #[cfg(target_os="windows")] std::process::Command::new("explorer").arg(&target).spawn().map_err(|e|e.to_string())?;
    #[cfg(target_os="linux")] std::process::Command::new("xdg-open").arg(&target).spawn().map_err(|e|e.to_string())?;
    Ok(())
}

pub fn run(){
    let builder=tauri::Builder::default().plugin(tauri_plugin_single_instance::init(|app,_,_|{if let Some(w)=app.get_webview_window("main"){let _=w.show();let _=w.unminimize();let _=w.set_focus();}})).plugin(tauri_plugin_deep_link::init()).plugin(tauri_plugin_log::Builder::new().build()).plugin(tauri_plugin_notification::init()).plugin(tauri_plugin_shell::init()).plugin(tauri_plugin_window_state::Builder::default().build())
    .invoke_handler(tauri::generate_handler![choose_folder,desktop_info,show_notification,reveal_path,storage_get,storage_save,storage_restart,storage_test_connection,storage_migrate,retry_postgres_startup,work_offline_sqlite,cancel_startup,recovery_restore_latest,recovery_export_diagnostics,open_logs])
    .setup(|app|{let data_dir=app.path().app_data_dir().map_err(|e|e.to_string())?;ensure_data_layout(&data_dir)?;startup_log(&data_dir,"Starting API Engineering Workspace desktop runtime.",true);let port=free_port()?;let token:String=rand::thread_rng().sample_iter(&Alphanumeric).take(64).map(char::from).collect();app.manage(EngineProcess(Mutex::new(None)));app.manage(RuntimeState{port,token,data_dir:data_dir.clone()});let window=WebviewWindowBuilder::new(app,"main",WebviewUrl::App("desktop-loading.html".into())).title("API Engineering Workspace").inner_size(1440.0,920.0).min_inner_size(960.0,640.0).build().map_err(|e|e.to_string())?;let cfg=load_storage(&data_dir);let ah=app.handle().clone();let p=app.state::<EngineProcess>();let r=app.state::<RuntimeState>();start_engine(&ah,&p,&r,&cfg,&window)?;Ok(())});
    builder.build(tauri::generate_context!()).expect("failed to build desktop app").run(|app,event|{if matches!(event,tauri::RunEvent::Exit|tauri::RunEvent::ExitRequested{..}){if let Some(s)=app.try_state::<EngineProcess>(){if let Ok(mut c)=s.0.lock(){if let Some(c)=c.take(){let _=c.kill();}}}}});
}
