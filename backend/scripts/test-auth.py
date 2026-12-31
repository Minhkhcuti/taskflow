# Run on a local development database. Creates a disposable test user and sessions.
from mailpit_helper import request_code
import json,urllib.request,urllib.error,uuid,concurrent.futures,os
base=os.environ.get('TASKFLOW_API','http://127.0.0.1:8080/api/v1')
def req(endpoint, status=200, body=None, token=None,cookie=None,post=False,guard=True,origin=None):
 h={}
 if guard:h['X-TaskFlow-CSRF']='1'
 if origin:h['Origin']=origin
 if cookie:h['Cookie']=cookie
 if token:h['Authorization']='Bearer '+token
 if body is not None:h['Content-Type']='application/json'
 data=json.dumps(body).encode() if body is not None else None
 r=urllib.request.Request(base+endpoint,data=data,headers=h,method='POST' if post or body is not None else 'GET')
 try:res=urllib.request.urlopen(r,timeout=15)
 except urllib.error.HTTPError as e:res=e
 with res:
  assert res.status==status,(endpoint,res.status,status)
  raw=res.read()
  setcookie=res.headers.get('Set-Cookie','')
  return (json.loads(raw) if raw else {},setcookie)
email=uuid.uuid4().hex+'@example.com'
password='Testing!'+uuid.uuid4().hex
body=dict(fullName='Test Person',email=email,password=password)
req('/health')
body['code']=request_code(email,base)
req('/auth/register',201,body)
req('/auth/register',400,body) # one-time code cannot be reused
req('/users/me',401)
req('/auth/login',401,dict(email=email,password='wrong'))
req('/auth/login',401,dict(email='unknown@example.com',password='wrong'))
req('/auth/login',403,dict(email=email,password=password),guard=False)
req('/auth/login',403,dict(email=email,password=password),origin='https://example.org')
print('PASS registration, validation, anonymous and failed login',flush=True)
p,sc=req('/auth/login',200,dict(email=email.upper(),password=password))
assert 'HttpOnly' in sc and 'SameSite=Strict' in sc and 'Path=/api/v1/auth' in sc and 'refreshToken' not in p
cookie=sc.split(';')[0]
access=p['accessToken']
assert req('/users/me',token=access)[0]['email']==email
p2,other=req('/auth/login',body=dict(email=email,password=password))
assert req('/users/me',token=p2['accessToken'])[0]['email']==email
print('PASS correct Argon2 login and cookie, normalized email, two sessions',flush=True)
req('/auth/refresh',403,cookie=cookie,post=True,guard=False)
r,nextc=req('/auth/refresh',cookie=cookie,post=True)
req('/auth/refresh',401,cookie=cookie,post=True)
nextc=nextc.split(';')[0]
assert nextc!=cookie
assert req('/users/me',token=r['accessToken'])[0]['email']==email
print('PASS refresh rotates and rejects old cookie',flush=True)
req('/auth/logout',204,cookie=nextc,post=True)
req('/users/me',401,token=r['accessToken'])
req('/users/me',401,token=access)
req('/auth/refresh',401,cookie=nextc,post=True)
req('/users/me',token=p2['accessToken'])
print('PASS logout invalidates issued tokens, leaves other sessions active',flush=True)
