"""Run on isolated local database with AUTH_MAIL_MODE=mailpit."""
from mailpit_helper import read_code
import json, urllib.request, urllib.error, uuid, os
BASE=os.environ.get("TASKFLOW_API","http://127.0.0.1:8080/api/v1")
def call(path,status,body=None):
    data=None if body is None else json.dumps(body).encode()
    req=urllib.request.Request(BASE+path,data=data,headers={"Content-Type":"application/json","X-TaskFlow-CSRF":"1"})
    try: r=urllib.request.urlopen(req,timeout=25)
    except urllib.error.HTTPError as e: r=e
    with r:
        raw=r.read()
        assert r.status==status,(path,r.status,status,raw[:250])
        return json.loads(raw) if raw else None
email="verification-"+uuid.uuid4().hex+"@example.com"
body={"email":email,"fullName":"Verification QA","password":"Testing!"+uuid.uuid4().hex}
call("/auth/register",400,body)
call("/auth/registration-code",204,{"email":email})
call("/auth/registration-code",429,{"email":email})
code=read_code(email)
wrong="000000" if code!="000000" else "111111"
call("/auth/register",400,{**body,"code":wrong})
call("/auth/login",401,{"email":email,"password":body["password"]})
call("/auth/register",201,{**body,"code":code})
call("/auth/register",400,{**body,"code":code})
call("/auth/login",200,{"email":email,"password":body["password"]})
email2="verification-"+uuid.uuid4().hex+"@example.com"
call("/auth/registration-code",204,{"email":email2})
code2=read_code(email2)
for i in range(5):
    call("/auth/register",400,{**body,"email":email2,"code":"000000" if code2!="000000" else "111111"})
call("/auth/register",400,{**body,"email":email2,"code":code2})
print("PASS: OTP required, cooldown, wrong code, successful registration, replay blocked, attempt limit")
