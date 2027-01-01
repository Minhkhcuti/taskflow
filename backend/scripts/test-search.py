"""DEV only: creates accounts, workspaces and tasks; requires local Mailpit."""
import runpy
from pathlib import Path
from urllib.parse import urlencode
from uuid import uuid4

helpers = runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request, account = helpers["request"], helpers["account"]
upload = runpy.run_path(str(Path(__file__).with_name("test-files.py")))["upload"]

def search(token, q, expected=200, **filters):
    return request("/search?" + urlencode({"q": q, **filters}), expected, token=token)

def run():
    owner, oid, _ = account("Search owner")
    member, mid, email = account("Search member")
    outsider, _, _ = account("Search outsider")
    suffix = uuid4().hex[:8]
    term = "Đồ án " + suffix
    w = request("/workspaces", 201, "POST", {"name": term}, owner)
    wp = f"/workspaces/{w['id']}"
    inv = request(wp + "/invitations", 201, "POST", {"email": email}, owner)
    request(f"/invitations/{inv['id']}/accept", 200, "POST", token=member)
    p = request(wp + "/projects", 201, "POST", {"name": term + " Visible"}, owner)
    hidden = request(wp + "/projects", 201, "POST", {"name": term + " Private"}, owner)
    pp = f"/projects/{p['id']}"
    request(pp + "/members", 201, "POST", {"userId": mid}, owner)
    t = request(pp + "/tasks", 201, "POST", {"title": term, "description": "Bàn giao mô hình " + suffix,
                  "status": "TODO", "priority": "HIGH", "assigneeId": mid}, owner)
    secret = request(f"/projects/{hidden['id']}/tasks", 201, "POST", {"title": term + " secret"}, owner)
    tp = f"/tasks/{t['id']}"
    c = request(tp + "/comments", 201, "POST", {"content": "Nhận xét " + suffix}, member)
    f = upload(tp + "/attachments", owner, f"bao-cao-{suffix}.txt", b"sample")
    search(None, term, 401)
    for params in [{"type":"BOGUS"}, {"page":51}, {"size":31}, {"workspaceId":0}, {"mine":"true"}, {"type":"TASK","status":"BOGUS"}]:
        search(owner, term, 400, **params)
    search(owner, "x", 400)
    query = "do an " + suffix
    owner_hits = search(owner, query)["items"]
    assert any(h["type"] == "TASK" and h["id"] == secret["id"] for h in owner_hits)
    visible = search(member, query)["items"]
    assert any(h["type"] == "WORKSPACE" for h in visible)
    assert any(h["type"] == "TASK" and h["id"] == t["id"] for h in visible)
    assert not any(h["projectId"] == hidden["id"] for h in visible)
    assert search(outsider, query)["items"] == []
    assert search(outsider, query, workspaceId=w["id"])["items"] == []
    assert search(member, query, workspaceId=9223372036854775807)["items"] == []
    assert search(member, "ban giao " + suffix, type="TASK")["items"][0]["id"] == t["id"]
    assert search(member, "nha\u0323\u0302n xet " + suffix, type="COMMENT")["items"][0]["id"] == c["id"]
    assert search(member, "bao-cao-" + suffix, type="FILE")["items"][0]["id"] == f["id"]
    assert search(member, "' OR 1=1 --", type="TASK")["items"] == []
    assert search(member, "%%", type="TASK")["items"] == []
    assert search(member, query, type="TASK", mine="true", status="TODO", priority="HIGH")["items"][0]["id"] == t["id"]
    assert search(owner, query, type="TASK", mine="true")["items"] == []
    assert search(member, query, type="TASK", status="DONE")["items"] == []
    a = search(owner, query, size=1)
    b = search(owner, query, page=1, size=1)
    assert a["hasMore"] and (a["items"][0]["type"], a["items"][0]["id"]) != (b["items"][0]["type"], b["items"][0]["id"])
    print("PASS authentication, Unicode, role isolation, scopes, types, filters, literal search, pagination")
    request(tp + f"/comments/{c['id']}", 204, "DELETE", token=member)
    request(tp + f"/attachments/{f['id']}", 204, "DELETE", token=owner)
    assert search(member, "nhan xet " + suffix, type="COMMENT")["items"] == []
    assert search(member, "bao-cao-" + suffix, type="FILE")["items"] == []
    request(pp + f"/members/{mid}", 204, "DELETE", token=owner)
    assert search(member, query, type="TASK")["items"] == []
    assert search(member, query, type="PROJECT")["items"] == []
    request(wp + f"/members/{mid}/role", 200, "PUT", {"role":"ADMIN"}, owner)
    assert any(h["id"] == secret["id"] for h in search(member, query, type="TASK")["items"])
    print("PASS deleted content, membership revocation and workspace administrator access")

if __name__ == "__main__":
    run()
