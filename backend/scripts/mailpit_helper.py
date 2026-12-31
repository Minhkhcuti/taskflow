"""Read verification codes only from the local Mailpit test inbox. Never use on production."""
import json, re, time, urllib.request

def read_code(email):
    for _ in range(30):
        with urllib.request.urlopen("http://127.0.0.1:8025/api/v1/messages", timeout=5) as r:
            messages=json.load(r).get("messages", [])
        for item in messages:
            if any(a.get("Address", "").lower()==email.lower() for a in item.get("To", [])):
                with urllib.request.urlopen("http://127.0.0.1:8025/api/v1/message/"+item["ID"], timeout=5) as r:
                    msg=json.load(r)
                match=re.search(r"\b([0-9]{6})\b", msg.get("Text",""))
                if match: return match.group(1)
        time.sleep(.3)
    raise RuntimeError("No verification code in local Mailpit inbox")

def request_code(email, base):
    req=urllib.request.Request(base+"/auth/registration-code",
        data=json.dumps({"email":email}).encode(),headers={"Content-Type":"application/json","X-TaskFlow-CSRF":"1"})
    with urllib.request.urlopen(req,timeout=20) as response:
        assert response.status==204
    return read_code(email)
