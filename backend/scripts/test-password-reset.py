"""Integration checks on a disposable local database with AUTH_MAIL_MODE=mailpit.
Creates test users; never run against production or real email accounts.
"""
import json
import os
import re
import time
import urllib.error
import urllib.request
import uuid

BASE = os.environ.get("TASKFLOW_API", "http://127.0.0.1:8080/api/v1")
MAIL = "http://127.0.0.1:8025/api/v1"
OLD = "Old-Password-123!"
NEW = "New-Password-456!"

def call(path, status, body=None, token=None, cookie=None, csrf=True):
    headers = {"Content-Type": "application/json"}
    if csrf:
        headers["X-TaskFlow-CSRF"] = "1"
    if token:
        headers["Authorization"] = "Bearer " + token
    if cookie:
        headers["Cookie"] = cookie
    req = urllib.request.Request(BASE + path, headers=headers,
        data=None if body is None else json.dumps(body).encode(),
        method="POST" if body is not None else "GET")
    try:
        response = urllib.request.urlopen(req, timeout=30)
    except urllib.error.HTTPError as e:
        response = e
    with response:
        raw = response.read()
        assert response.status in ((status,) if isinstance(status, int) else status), (path, response.status, status, raw[:250])
        return json.loads(raw) if raw else None, response.headers

def read_code(email, subject):
    for _ in range(40):
        with urllib.request.urlopen(MAIL + "/messages", timeout=5) as response:
            messages = json.load(response).get("messages", [])
        for item in messages:
            if subject not in item.get("Subject", ""):
                continue
            if not any(a.get("Address", "").lower() == email for a in item.get("To", [])):
                continue
            with urllib.request.urlopen(MAIL + "/message/" + item["ID"], timeout=5) as response:
                msg = json.load(response)
            match = re.search(r"\b([0-9]{6})\b", msg.get("Text", ""))
            if match:
                return match.group(1)
        time.sleep(.25)
    raise AssertionError("Expected test email did not arrive")

def fresh():
    email = "password-reset-" + uuid.uuid4().hex + "@example.com"
    call("/auth/registration-code", 204, {"email": email})
    registration = read_code(email, "xác thực đăng ký")
    call("/auth/register", 201, {"email": email, "fullName": "Reset QA",
        "password": OLD, "code": registration})
    return email, registration

def verify(email, code, status):
    return call("/auth/verify-password-reset-code", status, {"email": email, "code": code})

def reset(email, grant, status, password=NEW):
    return call("/auth/reset-password", status, {"email": email, "resetToken": grant, "newPassword": password})

email, registration = fresh()
login, headers = call("/auth/login", 200, {"email": email, "password": OLD})
token = login["accessToken"]
cookie = headers["Set-Cookie"].split(";")[0]
call("/users/me", 200, token=token)
call("/auth/password-reset-code", 403, {"email": email}, csrf=False)
call("/auth/password-reset-code", 204, {"email": email})
call("/auth/password-reset-code", 429, {"email": email})
code = read_code(email, "đặt lại mật khẩu")
wrong = "000000" if code != "000000" else "111111"
# If two independent random six-digit codes happen to be equal, use a known wrong code.
verify(email, registration if registration != code else wrong, 400)
reset(email, "A"*43, 400)  # cannot bypass OTP step
call("/auth/reset-password", (400, 401), {"email": email, "code": code, "newPassword": NEW})
grant = verify(email, code, 200)[0]["resetToken"]
assert re.fullmatch(r"[A-Za-z0-9_-]{43}", grant)
verify(email, code, 400)  # OTP cannot issue another grant
call("/auth/login", 200, {"email": email, "password": OLD})  # verification alone changes nothing
reset("other-"+email, grant, 400)
reset(email, grant, 400, "short")
reset(email, grant, 400, OLD)
reset(email, grant, 204)
reset(email, grant, 400)
call("/auth/password-reset-code", 429, {"email": email})  # consumption keeps cooldown
call("/users/me", 401, token=token)
call("/auth/refresh", 401, {}, cookie=cookie)
call("/auth/login", 401, {"email": email, "password": OLD})
call("/auth/login", 200, {"email": email, "password": NEW})

email2, _ = fresh()
call("/auth/password-reset-code", 204, {"email": email2})
code2 = read_code(email2, "đặt lại mật khẩu")
for _ in range(5):
    verify(email2, "000000" if code2 != "000000" else "111111", 400)
verify(email2, code2, 400)
call("/auth/login", 200, {"email": email2, "password": OLD})
unknown = "unknown-" + uuid.uuid4().hex + "@example.com"
call("/auth/password-reset-code", 204, {"email": unknown})
call("/auth/password-reset-code", 429, {"email": unknown})
verify(unknown, "123456", 400)
print("PASS: OTP verification, grant required, account binding, one-time OTP/grant, reset, validation, attempt limits and session revocation")
