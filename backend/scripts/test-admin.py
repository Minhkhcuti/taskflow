"""Run only against the local development DB. The smoke test creates a new disposable user."""
from mailpit_helper import request_code
import getpass, json, os, urllib.request, urllib.error, uuid, csv, io, zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

BASE = os.environ.get("TASKFLOW_API", "http://127.0.0.1:8080/api/v1")
admin_email = os.environ.get("TASKFLOW_ADMIN_TEST_EMAIL") or input("Existing System Admin email: ")
admin_password = os.environ.get("TASKFLOW_ADMIN_TEST_PASSWORD") or getpass.getpass("System Admin password: ")

def request(path, status=200, data=None, token=None, cookie=None, post=False):
    h = {"X-TaskFlow-CSRF": "1"}
    if token: h["Authorization"] = "Bearer " + token
    if cookie: h["Cookie"] = cookie
    if data is not None: h["Content-Type"] = "application/json"
    r = urllib.request.Request(BASE + path, headers=h,
        data=json.dumps(data).encode() if data is not None else None,
        method="POST" if post or data is not None else "GET")
    try: response = urllib.request.urlopen(r, timeout=20)
    except urllib.error.HTTPError as e: response = e
    with response:
        payload = response.read()
        assert response.status == status, (path, response.status, status, payload[:250])
        return (json.loads(payload) if payload else {}, response.headers.get("Set-Cookie", "").split(";")[0])

def login(email, password):
    body, cookie = request("/auth/login", data={"email":email,"password":password})
    return body["accessToken"], cookie

admin, _ = login(admin_email, admin_password)
me = request("/users/me", token=admin)[0]
assert me["systemRole"] == "ADMIN"
email = "admin-qa-" + uuid.uuid4().hex + "@example.com"
password = "Testing!" + uuid.uuid4().hex
request("/auth/register", 201, {"email":email,"password":password,"fullName":"Admin QA user","code":request_code(email,BASE)})
user, cookie = login(email, password)
uid = request("/users/me", token=user)[0]["id"]
assert request("/users/me", token=user)[0]["systemRole"] == "USER"
request("/admin/users",401)
for route in ("overview","users","workspaces","projects","audit","health"):
    request("/admin/"+route,403,token=user)
    request("/admin/"+route,token=admin)
request("/admin/analytics",401)
request("/admin/analytics",403,token=user)
request("/admin/analytics?days=31",400,token=admin)
today = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).date()
for days in (7,30,90):
    points = request("/admin/analytics?days="+str(days),token=admin)[0]
    assert len(points)==days
    assert [p["date"] for p in points]==[(today-timedelta(days=days-1-i)).isoformat() for i in range(days)]
    assert all(set(p)=={"date","users","workspaces","projects","tasks"} and all(p[k]>=0 for k in ("users","workspaces","projects","tasks")) for p in points)
    assert points[-1]["users"]>=1
print("PASS: admin analytics 7/30/90 days, Vietnam date buckets, permission and validation")
found = request("/admin/users?q="+email, token=admin)[0]
assert found["totalElements"] == 1
assert found["items"][0]["email"] == email
assert "password_hash" not in found["items"][0] and "passwordHash" not in found["items"][0]
def export_raw(path, token=None, expected=200):
    headers={"X-TaskFlow-CSRF":"1"}
    if token: headers["Authorization"]="Bearer "+token
    req=urllib.request.Request(BASE+path,headers=headers)
    try: response=urllib.request.urlopen(req,timeout=30)
    except urllib.error.HTTPError as e: response=e
    with response:
        body=response.read()
        assert response.status==expected,(path,response.status,expected)
        if expected==200:
            assert "no-store" in response.headers["Cache-Control"]
            assert "attachment" in response.headers["Content-Disposition"]
        return body

for kind in ("overview","analytics","users","workspaces","projects","audit","health"):
    prefix="/admin/exports/"+kind
    export_raw(prefix,expected=401)
    export_raw(prefix,token=user,expected=403)
    data=export_raw(prefix+"?format=xlsx",admin)
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        assert z.testzip() is None
        xml=ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
        ns={"x":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        assert not xml.findall(".//x:f",ns)
        assert xml.findall(".//x:row",ns)
    text=export_raw(prefix+"?format=csv",admin)
    assert text.startswith(b"\xef\xbb\xbf")
export_raw("/admin/exports/users?format=pdf",admin,400)
export_raw("/admin/exports/users?filter=INVALID",admin,400)
export_raw("/admin/exports/analytics?days=31",admin,400)
rows=list(csv.reader(io.StringIO(export_raw("/admin/exports/users?format=csv&q="+email+"&filter=USER",admin).decode("utf-8-sig"))))
assert len(rows)==2 and rows[1][2]==email and len(rows[0])==8
assert "password" not in ",".join(rows[0]).lower()
print("PASS admin CSV/XLSX formats, all seven sections, role checks and filtered export")
path = "/admin/users/"+str(uid)+"/actions"
def change(action,status=204):
    request(path,status,data={"action":action,"reason":"Automated admin smoke test"},token=admin)
request(path,403,data={"action":"LOCK","reason":"Unauthorized"},token=user)
request("/admin/users/"+str(me["id"])+"/actions",400,data={"action":"LOCK","reason":"Self-lock"},token=admin)
request(path,400,data={"action":"LOCK","reason":""},token=admin)
request("/admin/users?size=101",400,token=admin)
change("LOCK")
request("/users/me",401,token=user)
request("/auth/login",401,data={"email":email,"password":password})
request("/auth/refresh",401,cookie=cookie,post=True)
change("UNLOCK")
user,cookie=login(email,password)
change("PROMOTE")
request("/users/me",401,token=user)
user,cookie=login(email,password)
request("/admin/overview",token=user)
change("DEMOTE")
request("/admin/overview",401,token=user)
user,cookie=login(email,password)
request("/admin/overview",403,token=user)
change("REVOKE")
request("/users/me",401,token=user)
request("/auth/refresh",401,cookie=cookie,post=True)
audit=request("/admin/audit?q="+email,token=admin)[0]
assert audit["totalElements"]==5,audit
print("PASS: anonymous, USER access denial, self-lock, pagination, lock/unlock, role changes, session revocation and audit")
