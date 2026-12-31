"""API smoke test. Use only a development database; creates test accounts/workspaces."""
from mailpit_helper import request_code
import concurrent.futures
import runpy
import uuid
from pathlib import Path
from datetime import datetime, timedelta

request = runpy.run_path(str(Path(__file__).with_name("test-workspace.py")))["request"]
BASE = request.__globals__["BASE"]

def account(name):
    email = uuid.uuid4().hex + "@example.com"
    password = "Testing!" + uuid.uuid4().hex
    request("/auth/register", 201, "POST", {"fullName": name, "email": email, "password": password, "code": request_code(email, BASE)})
    token = request("/auth/login", 200, "POST", {"email": email, "password": password})["accessToken"]
    return token, request("/users/me", token=token)["id"], email

def race(call, expected):
    def attempt(_):
        try:
            call()
            return 200
        except AssertionError as exc:
            details = exc.args[0]
            assert isinstance(details, tuple) and details[2] == expected, exc
            return expected
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(attempt, range(2))) == [200, expected]

def run():
    owner, oid, oe = account("Membership owner")
    admin, aid, ae = account("Membership admin")
    member, mid, me = account("Membership member")
    outsider, xid, xe = account("Membership outsider")
    root = "/workspaces"
    w = request(root, 201, "POST", {"name": "Membership QA"}, owner)
    path = root + "/" + str(w["id"])
    inv = path + "/invitations"
    inbox = "/invitations"

    def invite(email, token=owner, expected=201):
        return request(inv, expected, "POST", {"email": email}, token)

    def decide(iid, action, token, expected=200):
        return request(f"{inbox}/{iid}/{action}", expected, "POST", token=token)

    def role(uid, value, token=owner, expected=200):
        return request(f"{path}/members/{uid}/role", expected, "PUT", {"role": value}, token)

    def remove(uid, token=owner, expected=204):
        return request(f"{path}/members/{uid}", expected, "DELETE", token=token)

    request(inbox, 401)
    request(inv, 404, token=outsider)
    invite("not-an-email", expected=400)
    invite(oe, expected=409)
    invite(uuid.uuid4().hex + "@example.com", expected=404)
    i = invite("  " + ae.upper() + "  ")
    iid = i["id"]
    assert i["status"] == "PENDING" and i["recipientId"] == aid
    assert datetime.fromisoformat(i["expiresAt"]) - datetime.fromisoformat(i["createdAt"]) == timedelta(days=7)
    assert request(inbox, token=outsider) == []
    assert request(inbox, token=admin)[0]["id"] == iid
    invite(ae, expected=409)
    decide(iid, "accept", owner, 404)
    decide(iid, "decline", outsider, 404)
    race(lambda: decide(iid, "accept", admin), 409)
    assert request(path, token=admin)["myRole"] == "MEMBER"
    invite(ae, expected=409)
    decide(iid, "decline", admin, 409)
    request(inv, 403, token=admin)
    invite(me, token=admin, expected=403)
    print("PASS invitation validation, isolation, seven-day expiry contract and concurrent acceptance")

    assert role(aid, "ADMIN")["role"] == "ADMIN"
    role(aid, "OWNER", expected=400)
    role(oid, "MEMBER", expected=403)
    role(aid, "MEMBER", token=admin, expected=403)
    race(lambda: invite(me, token=admin), 409)
    j = next(i for i in request(inv, token=admin) if i["recipientId"] == mid)
    assert decide(j["id"], "decline", member)["status"] == "DECLINED"
    decide(j["id"], "accept", member, 409)
    i2 = invite(me, token=admin)
    cancel = f"{inv}/{i2['id']}/cancel"
    other = request(root, 201, "POST", {"name": "Other workspace"}, outsider)
    request(f"{root}/{other['id']}/invitations/{i2['id']}/cancel", 404, "POST", token=outsider)
    assert request(cancel, 200, "POST", token=admin)["status"] == "CANCELED"
    decide(i2["id"], "accept", member, 409)
    i3 = invite(me)
    assert decide(i3["id"], "accept", member)["status"] == "ACCEPTED"
    invite(xe, token=member, expected=403)
    remove(aid, token=member, expected=403)
    remove(oid, token=admin, expected=403)
    remove(aid, token=admin, expected=403)
    request(path + "/leave", 403, "POST", token=owner)
    print("PASS role permissions, duplicate invite race, cancellation, decline and workspace isolation")

    remove(mid, token=admin)
    request(path, 404, token=member)
    i4 = invite(me)
    decide(i4["id"], "accept", member)
    assert request(path, token=member)["myRole"] == "MEMBER"
    request(path + "/leave", 204, "POST", token=member)
    request(path, 404, token=member)
    role(aid, "MEMBER")
    request(inv, 403, token=admin)
    invite(xe, admin, 403)
    role(aid, "ADMIN")
    pending = invite(xe, admin)
    request(path + "/archive", 200, "POST", token=owner)
    assert next(i for i in request(inbox, token=outsider) if i["id"] == pending["id"])["status"] == "CANCELED"
    decide(pending["id"], "accept", outsider, 409)
    role(aid, "MEMBER", expected=409)
    remove(aid, expected=409)
    request(path + "/leave", 409, "POST", token=admin)
    invite(me, expected=409)
    request(path + "/restore", 200, "POST", token=owner)
    decide(pending["id"], "accept", outsider, 409)
    remove(aid)
    request(path, 404, token=admin)
    print("PASS remove, leave, rejoin, archive restrictions, restore and immediate permission changes")
    print("Test data retained in development database; workspace ID:", w["id"])

if __name__ == "__main__":
    run()
