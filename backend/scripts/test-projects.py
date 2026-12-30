"""Project API smoke checks. DEV database only; creates accounts and projects."""
import runpy
from pathlib import Path

helpers = runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request, account, race = (helpers[name] for name in ("request", "account", "race"))

def run():
    owner, oid, oe = account("Project QA owner")
    admin, aid, ae = account("Project QA admin")
    member, mid, me = account("Project QA member")
    outsider, xid, xe = account("Project QA outsider")
    workspace = request("/workspaces", 201, "POST", {"name": "Project QA"}, owner)
    w = "/workspaces/" + str(workspace["id"])
    root = w + "/projects"

    def join(email, token):
        i = request(w + "/invitations", 201, "POST", {"email": email}, owner)
        request("/invitations/" + str(i["id"]) + "/accept", 200, "POST", token=token)

    join(ae, admin)
    join(me, member)
    request(w + f"/members/{aid}/role", 200, "PUT", {"role": "ADMIN"}, owner)
    request(root, 401)
    request(root, 404, token=outsider)
    request(root, 403, "POST", {"name": "Forbidden"}, member)
    request(root, 400, "POST", {"name": " "}, owner)
    request(root, 400, "POST", {"name": "x" * 101}, owner)
    request(root, 400, "POST", {"name": "Valid", "description": "x" * 2001}, owner)

    p = request(root, 201, "POST", {"name": "  First Project  ", "description": "  Test  "}, owner)
    p2 = request(root, 201, "POST", {"name": "Second Project"}, admin)
    path, path2 = "/projects/" + str(p["id"]), "/projects/" + str(p2["id"])
    assert p["name"] == "First Project" and p["description"] == "Test"
    assert p["projectMember"] and p["createdBy"] == oid and p["myRole"] == "OWNER"
    assert request(path + "/members", token=owner)[0]["userId"] == oid
    assert request(path2 + "/members", token=admin)[0]["userId"] == aid
    assert len(request(root, token=owner)) == len(request(root, token=admin)) == 2
    assert request(path, token=admin)["projectMember"] is False
    assert request(root, token=member) == []
    for actor in (member, outsider):
        for suffix in ("", "/members", "/progress"):
            request(path + suffix, 404, token=actor)
        request(path, 404, "PUT", {"name": "Forbidden"}, actor)
    assert request(path + "/progress", token=admin)["progressPercent"] == 0
    print("PASS project creation, validation, initial membership, progress zero and scoped access")

    def add(uid, actor=admin, expected=201):
        return request(path + "/members", expected, "POST", {"userId": uid}, actor)

    add(xid, expected=404)
    add(oid, expected=409)
    add(0, expected=400)
    race(lambda: add(mid), 409)
    assert request(path, token=member)["projectMember"] is True
    assert [row["id"] for row in request(root, token=member)] == [p["id"]]
    request(path2, 404, token=member)
    rows = request(path + "/members", token=member)
    assert {r["userId"] for r in rows} == {oid, mid}
    assert all("email" not in r and "passwordHash" not in r for r in rows)
    add(aid, member, 403)
    request(path + f"/members/{oid}", 403, "DELETE", token=member)
    request(path, 403, "PUT", {"name": "Denied"}, member)
    request(path + "/archive", 403, "POST", token=member)
    assert request(path, 200, "PUT", {"name": "Updated by admin"}, admin)["name"] == "Updated by admin"
    # Explicitly add/remove administrator without revoking administrative access.
    add(aid)
    request(path + f"/members/{aid}", 204, "DELETE", token=owner)
    assert request(path, token=admin)["projectMember"] is False
    print("PASS membership eligibility, duplicate race, member isolation and admin access without membership")

    request(path + "/archive", 200, "POST", token=admin)
    assert request(path, token=member)["status"] == "ARCHIVED"
    request(path + "/progress", token=member)
    request(path, 409, "PUT", {"name": "Archived"}, owner)
    add(aid, expected=409)
    request(path + f"/members/{mid}", 409, "DELETE", token=owner)
    request(path + "/archive", 409, "POST", token=admin)
    request(w + "/archive", 200, "POST", token=owner)
    assert request(path2, token=admin)["workspaceStatus"] == "ARCHIVED"
    request(path + "/restore", 409, "POST", token=admin)
    request(path2, 409, "PUT", {"name": "Parent archived"}, owner)
    request(root, 409, "POST", {"name": "Parent archived"}, owner)
    request(w + "/restore", 200, "POST", token=owner)
    assert request(path, token=member)["status"] == "ARCHIVED"
    request(path + "/restore", 200, "POST", token=admin)
    request(path + "/restore", 409, "POST", token=admin)
    request(path + f"/members/{mid}", 204, "DELETE", token=admin)
    request(path, 404, token=member)
    assert request(w, token=member)["myRole"] == "MEMBER"
    assert request(root, token=member) == []
    add(mid)
    request(w + f"/members/{mid}", 204, "DELETE", token=owner)
    request(path, 404, token=member)
    assert {r["userId"] for r in request(path + "/members", token=owner)} == {oid}
    print("PASS archive/restore, parent lifecycle, project removal and workspace removal integration")
    print("Test data retained in DEV database; project IDs:", p["id"], p2["id"])

if __name__ == "__main__":
    run()
