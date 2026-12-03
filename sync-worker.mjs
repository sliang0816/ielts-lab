const github='https://api.github.com/repos/sliang0816/ielts-lab-study';
const contents=github+'/contents/data/state.json';
const enc=new TextEncoder();
const sessionAge=7*86400;
const maxBody=8000000;
const base64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const nonce=()=>base64url(crypto.getRandomValues(new Uint8Array(32)));
const decode64=value=>Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const cookie='__Host-ielts_oauth';

function headers(env){
 return {'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
  'Access-Control-Allow-Origin':new URL(env.APP_URL).origin,'Vary':'Origin',
  'Access-Control-Allow-Headers':'Authorization, Content-Type',
  'Access-Control-Allow-Methods':'GET, PUT, OPTIONS'};
}
function json(env,status,body){
 return Response.json(body,{status,headers:headers(env)});
}
function redirect(env,url,flow){
 return new Response(null,{status:303,headers:{...headers(env),Location:url,
  'Set-Cookie':cookie+'='+flow+'; Path=/; Max-Age='+(flow?600:0)+'; Secure; HttpOnly; SameSite=Lax'}});
}
function back(env,key,value){
 const target=new URL(env.APP_URL);
 target.hash=new URLSearchParams({[key]:value}).toString();
 return redirect(env,target.href,'');
}
async function sessionKey(env){
 const secret=enc.encode(env.SESSION_SECRET);
 if(secret.length<32)throw Error('Missing session secret');
 return crypto.subtle.importKey('raw',secret,
  {name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
async function signSession(env){
 const exp=String(Math.floor(Date.now()/1000)+sessionAge);
 const message=exp+'.'+nonce();
 const signature=await crypto.subtle.sign('HMAC',await sessionKey(env),enc.encode(message));
 return message+'.'+base64url(signature);
}
async function validSession(env,authorization){
 const match=/^Bearer (\d{10})\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/.exec(authorization||'');
 if(!match||Number(match[1])<=Math.floor(Date.now()/1000))return false;
 return crypto.subtle.verify('HMAC',await sessionKey(env),decode64(match[3]),enc.encode(match[1]+'.'+match[2]));
}
function githubHeaders(token){
 return {Authorization:'Bearer '+token.trim(),Accept:'application/vnd.github+json','User-Agent':'IELTS-Lab'};
}
async function login(url,env){
 const state=nonce(),verifier=nonce();
 const authorize=new URL('https://github.com/login/oauth/authorize');
 authorize.search=new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,redirect_uri:url.origin+'/callback',
  state,code_challenge:base64url(await crypto.subtle.digest('SHA-256',enc.encode(verifier))),
  code_challenge_method:'S256',allow_signup:'false'}).toString();
 return redirect(env,authorize.href,state+'.'+verifier);
}
async function callback(request,url,env){
 const flow=(request.headers.get('Cookie')||'').split(/;\s*/).find(part=>part.startsWith(cookie+'='));
 const [state,verifier]=flow?.slice(cookie.length+1).split('.')||[];
 const code=url.searchParams.get('code');
 if(!code||!state||!verifier||url.searchParams.get('state')!==state)return back(env,'study_login_error','invalid');
 const tokenResponse=await fetch('https://github.com/login/oauth/access_token',{
  method:'POST',headers:{Accept:'application/json'},
  body:new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET,
   code,redirect_uri:url.origin+'/callback',code_verifier:verifier}),
 });
 const token=tokenResponse.ok?(await tokenResponse.json()).access_token:null;
 if(!token)return back(env,'study_login_error','invalid');
 const profile=await fetch('https://api.github.com/user',{headers:githubHeaders(token)});
 if(!profile.ok||String((await profile.json()).id)!==env.OWNER_GITHUB_ID)return back(env,'study_login_error','account');
 return back(env,'study_session',await signSession(env));
}
async function study(request,env){
 if(!await validSession(env,request.headers.get('Authorization')))return json(env,401,{error:'Sign in again'});
 const auth=githubHeaders(env.STUDY_REPO_TOKEN);
 if(request.method==='GET'){
  const file=await fetch(contents+'?ref=main',{headers:{...auth,Accept:'application/vnd.github.object+json'}});
  if(!file.ok)return json(env,502,{error:'Study repository could not be read',githubStatus:file.status});
  const info=await file.json();
  let content=info.content;
  if(info.encoding==='none'){
   const blob=await fetch(github+'/git/blobs/'+encodeURIComponent(info.sha),{headers:auth});
   if(!blob.ok)return json(env,502,{error:'Study repository could not be read',githubStatus:blob.status});
   content=(await blob.json()).content;
  }
  return json(env,200,{content,sha:info.sha});
 }
 const raw=await request.text();
 if(raw.length>maxBody)return json(env,413,{error:'Study data too large'});
 let body,state;
 try{
  body=JSON.parse(raw);
  state=JSON.parse(new TextDecoder().decode(decode64(body.content)));
 }catch{return json(env,400,{error:'Invalid study data'})}
 if(!/^[0-9a-f]{40}$/.test(body.sha)||state?.version!==1||
  !['drafts','words','history'].every(key=>state[key]&&typeof state[key]==='object'&&!Array.isArray(state[key]))){
  return json(env,400,{error:'Invalid study data'});
 }
 const result=await fetch(contents,{method:'PUT',headers:{...auth,'Content-Type':'application/json'},
  body:JSON.stringify({branch:'main',sha:body.sha,content:body.content,message:'Sync IELTS study records'})});
 if(result.status===409||result.status===422)return json(env,409,{error:'Study records changed'});
 return result.ok?json(env,200,{ok:true}):json(env,502,{error:'Study repository could not be updated'});
}
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  try{
   if(request.method==='GET'&&url.pathname==='/login')return await login(url,env);
   if(request.method==='GET'&&url.pathname==='/callback')return await callback(request,url,env);
   if(url.pathname!=='/study')return json(env,404,{error:'Not found'});
   if(request.headers.get('Origin')!==new URL(env.APP_URL).origin)return json(env,403,{error:'Origin not allowed'});
   if(request.method==='OPTIONS')return new Response(null,{status:204,headers:headers(env)});
   if(['GET','PUT'].includes(request.method))return await study(request,env);
   return json(env,405,{error:'Method not allowed'});
  }catch{
   return url.pathname==='/callback'?back(env,'study_login_error','invalid'):json(env,500,{error:'Study service unavailable'});
  }
 }
};
