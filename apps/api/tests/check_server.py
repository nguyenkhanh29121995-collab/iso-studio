import tempfile, pathlib, shutil, subprocess, urllib.request, urllib.error, http.cookiejar, json, time, socket, re
root=pathlib.Path(__file__).resolve().parents[1]
checks=[]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='workspace-repair-') as tmp:
 p=pathlib.Path(tmp)
 shutil.copytree(root/'app',p/'app',ignore=shutil.ignore_patterns('__pycache__'))
 shutil.copytree(root/'plugins',p/'plugins')
 for file in ['app.py','postman-clone.html']:shutil.copy2(root/file,p/file)
 shutil.copytree(root/'frontend-dist',p/'frontend-dist')
 subprocess.run(['python','app.py','--sqlite','--create-user','smoke:temporary123'],cwd=p,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,check=True,timeout=30)
 with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
 proc=subprocess.Popen(['python','-u','app.py',str(port),'--sqlite'],cwd=p,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
 base='http://127.0.0.1:'+str(port)
 def req(path,data=None,raw=False):
  r=opener.open(urllib.request.Request(base+path,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'}),timeout=15)
  result=r.read().decode();return result if raw else json.loads(result)
 try:
  for _ in range(80):
   try:req('/',raw=True);break
   except (OSError,urllib.error.URLError):time.sleep(.1)
  assert req('/api/login',{'username':'smoke','password':'temporary123'})['ok']
  assert req('/api/me')['user']['username']=='smoke'
  assert req('/api/account/current')['user']['username']=='smoke'
  index=req('/',raw=True)
  assert '<div id="root"></div>' in index and '/assets/index-' in index
  assert req('/index.html',raw=True)==index and req('/ui/',raw=True)==index
  classic=req('/classic',raw=True)
  assert 'id="themeBtn"' in classic and 'id="aiPane"' in classic
  asset=re.search(r'src="([^"]+index-[^"]+\.js)"',index).group(1)
  response=opener.open(base+asset,timeout=15)
  assert response.status==200 and 'javascript' in response.headers.get_content_type()
  # Root-level runtime companions are referenced directly by index.html. They
  # must survive a hard refresh just like Vite's /assets/* bundle.
  for static_js in ['/desktop-api-proxy.js','/commercial-1.0.js','/docs-ai-enhancement.js','/request-pro.js','/request-pro-next.js','/ui-fixes.js','/workspace-settings-enhancement.js']:
   response=opener.open(base+static_js,timeout=15)
   body=response.read().decode('utf-8')
   assert response.status==200 and 'javascript' in response.headers.get_content_type(),static_js
   assert len(body)>100,static_js
  assert '__AEW_REQUEST_NEXT_LOADED__' in opener.open(base+'/request-pro-next.js',timeout=15).read().decode('utf-8')
  checks.append('React UI, hard-refresh runtime assets, account aliases, built assets and /classic remain available')
  request={'name':'Local ping','method':'GET','url':base+'/api/ping','headers':[],'params':[],'body':{'mode':'none','raw':''},'auth':{'type':'none'}}
  workspace={'collections':[{'id':'qa-col','name':'QA collection','items':[{'id':'qa-req','name':'Local ping','req':request}]}],'envs':{'Sandbox':[{'on':True,'k':'baseUrl','v':base,'d':''}]},'env':'Sandbox','ui':{'theme':'catppuccin'},'seq':int(time.time()*1000)}
  assert req('/api/workspace',workspace)['ok']
  loaded=req('/api/workspace')['data'];assert loaded['env']=='Sandbox' and loaded['ui']['theme']=='catppuccin'
  checks.append('Theme and environment persist through workspace API')
  for url in ['/api/variables?collection=qa-col','/api/metrics','/api/versions?collection=qa-col','/api/mocks','/api/monitors','/api/ai/providers','/api/ai/settings','/api/knowledge/notes']:
   assert req(url)['ok'],url
  checks.append('Workspace and AI endpoints remain available')
  caps=req('/api/engineering/capabilities')['capabilities'];assert caps['debugTimeline'] and caps['oauthPkce'] and caps['contractDiff'] and caps['desktopNative'] and caps['networkSecurity']
  pkce=req('/api/oauth/pkce',{'authorizationUrl':'https://identity.test/authorize','clientId':'client','redirectUri':'http://localhost/callback','scope':'openid'})
  assert 'code_challenge=' in pkce['authorizationUrl'] and len(pkce['verifier'])>40
  assert req('/api/cookies',{'domain':'127.0.0.1','path':'/','name':'qa','value':'works'})['ok']
  assert any(c['name']=='qa' for c in req('/api/cookies')['cookies'])
  assert req('/api/secrets',{'name':'token','value':'super-secret'})['ok']
  secret=req('/api/secrets')['secrets'][0];assert req('/api/secrets',{'reveal':secret['id']})['value']=='super-secret'
  diff=req('/api/contracts/diff',{'before':{'type':'object','properties':{'id':{'type':'string'}}},'after':{'type':'object','properties':{}}})
  assert not diff['compatible'] and any(x['breaking'] for x in diff['changes'])
  valid=req('/api/contracts/validate',{'schema':{'type':'object','required':['id'],'properties':{'id':{'type':'string'}}},'payload':{'id':'ok'}});assert valid['valid']
  invalid=req('/api/contracts/validate',{'schema':{'type':'object','required':['id']},'payload':{}});assert not invalid['valid'] and invalid['errors'][0]['keyword']=='required'
  network=req('/api/engineering/network/diagnose',{'url':base+'/api/ping'});assert network['target']['scheme']=='http' and network['remoteAddress']
  generated=req('/api/testing/assertions',{'assertions':[{'kind':'status','expected':200,'label':'healthy'}]})['code'];assert 'pm.response.to.have.status(200)' in generated
  safe=req('/api/ai/redact',{'payload':{'Authorization':'Bearer abc','nested':{'password':'pw'}}})['redacted'];assert 'abc' not in safe['Authorization'] and safe['nested']['password']=='***REDACTED***'
  checks.append('Engineering Center APIs, PKCE, encrypted vault, cookies, contracts and AI redaction')
  project=req('/api/engineering/projects',{'rootPath':str(p),'name':'Smoke source','collectionName':'Smoke APIs','watch':True})['project']
  scanned=req('/api/engineering/projects/scan',{'projectId':project['id'],'force':True});assert scanned['projectId']==project['id']
  assert req('/api/engineering/git',{'projectId':project['id'],'action':'init'})['repository']['initialized']
  exported=req('/api/engineering/git',{'projectId':project['id'],'action':'export'})['export'];assert pathlib.Path(exported['path']).exists()
  member_id=req('/api/collaboration/members',{'username':'runner-smoke','role':'runner'})['id']
  grant=req('/api/engineering/rbac/grants',{'memberId':member_id,'resourceType':'collection','resourceId':'qa-col','role':'runner'});assert 'run' in grant['permissions']
  assert req('/api/engineering/rbac')['grants'][0]['resource_id']=='qa-col'
  queue_id=req('/api/engineering/message-queues',{'name':'Local Kafka','type':'kafka','config':{'servers':'localhost:9092','password':'must-not-persist'}})['id']
  queues=req('/api/engineering/message-queues');assert queues['profiles'][0]['id']==queue_id and 'password' not in queues['profiles'][0]['config']
  health=req('/api/engineering/health');assert 'summary' in health and isinstance(health['issues'],list)
  profile=req('/api/engineering/profiler/analyze',{'samples':[10,20,30,40,100]});assert profile['p95']>=40 and profile['count']==5
  trace_id=req('/api/engineering/traces',{'kind':'workflow','name':'Smoke trace','status':'completed','durationMs':12,'spans':[{'nodeId':'n1','kind':'request','name':'Ping','durationMs':12}]})['traceId']
  assert any(t['id']==trace_id for t in req('/api/engineering/traces')['traces'])
  assert req('/api/engineering/debug/snapshot',{'workflowId':'wf','runId':'debug-run','nodeId':'n1','status':'paused'})['ok']
  assert req('/api/engineering/debug/snapshots?runId=debug-run')['snapshots'][0]['node_id']=='n1'
  assert req('/api/engineering/backups',{})['backup']['encryptedSecretsOnly']
  assert req('/api/engineering/migrations')['currentVersion']==5
  assert isinstance(req('/api/engineering/debug/recoverable')['runs'],list)
  error_id=req('/api/engineering/errors',{'type':'http','title':'Connection timeout 12345','sample':{'url':'http://local'}})['id']
  assert any(item['id']==error_id for item in req('/api/engineering/errors')['errors'])
  assert req('/api/engineering/errors',{'resolve':error_id,'resolution':'Increase upstream timeout'})['ok']
  plugins=req('/api/engineering/plugins');assert plugins['plugins'][0]['valid'] and plugins['executionPolicy']=='declarative-only'
  assert req('/api/engineering/environment/resolve',{'active':'UAT','environments':{'Base':{'variables':[{'k':'baseUrl','v':'http://base'}]},'UAT':{'parent':'Base','variables':[{'k':'apiToken','v':'secret'}]}}})['variables']['apiToken']=='***'
  openapi=req('/api/contracts/openapi-diff',{'before':{'openapi':'3.1.0','paths':{'/users':{'get':{'responses':{'200':{}}}}}},'after':{'openapi':'3.1.0','paths':{'/users':{'post':{'responses':{'201':{}}}}}}})
  assert not openapi['compatible'] and openapi['summary']['breaking']>=1
  checks.append('Project watch, Git sync, RBAC, message queue profiles, health, traces, debugger and platform services')
  docs=req('/api/docs/qa-col');assert 'Local ping' in docs.get('content','')
  assert req('/api/docs/spec/qa-col')['ok']
  proposal={'collectionDescription':'A local smoke-test API collection.','operations':{'qa-req':{'summary':'Check local API availability.','description':'Calls the local ping endpoint and returns its current availability.','params':{},'headers':{},'bodyFields':{},'responseFields':{}}}}
  preview=req('/api/docs/ai/qa-col',{'preview':True,'provider':'ollama','model':'llama3.2','proposal':proposal});assert preview['generated']>=3 and preview['changes']
  applied=req('/api/docs/ai/qa-col',{'apply':True,'provider':'ollama','model':'llama3.2','proposal':proposal});assert applied['generated']>=3 and applied['activityId']
  activity=req('/api/ai/activity')['activity'];assert activity[0]['undoable'] and activity[0]['action']=='docs.generate'
  assert req('/api/ai/activity/undo',{'id':applied['activityId']})['ok']
  assert req('/api/ai/activity')['activity'][0]['undone']
  checks.append('Collection docs, reviewed AI generation and undo')
  graph={'nodes':[{'id':'n1','type':'request','requestId':'qa-req','enabled':True,'x':400,'y':60}],'edges':[{'from':'start','to':'n1','branch':None}],'startPos':{'x':60,'y':60}}
  fid=req('/api/flows',{'name':'QA flow','requestIds':['qa-req'],'graph':graph,'settings':{}})['id']
  flow=req('/api/flows/'+fid)['data'];assert flow['graph']['edges']==graph['edges']
  assert req('/api/flows/'+fid+'/rename',{'name':'QA renamed'})['ok']
  checks.append('Workflow create, load, graph and rename')
  run=req('/api/flows/run',{'id':fid});assert run['total']==1
  result={}
  for _ in range(60):
   result=req('/api/run/'+run['runId'])
   if result.get('status')=='done':break
   time.sleep(.1)
  assert result.get('status')=='done',result
  assert result.get('done')==1,result
  assert result['items'][0].get('timeline'),result['items'][0]
  snapshots=req('/api/engineering/debug/snapshots?runId='+run['runId'])['snapshots'];assert len(snapshots)>=2
  replay=req('/api/flows/debug/replay',{'runId':run['runId'],'nodeId':snapshots[0]['node_id']});assert replay['total']==1
  replay_result={}
  for _ in range(60):
   replay_result=req('/api/run/'+replay['runId'])
   if replay_result.get('status')=='done':break
   time.sleep(.1)
  assert replay_result.get('status')=='done' and replay_result.get('done')==1,replay_result
  checks.append('Workflow executes, captures debugger snapshots and replays a real node')
  print(json.dumps({'passed':len(checks),'checks':checks},indent=2))
 finally:
  proc.terminate();proc.wait(timeout=10)
