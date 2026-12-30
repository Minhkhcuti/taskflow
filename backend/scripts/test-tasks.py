"""Task API smoke tests; DEV database only. Creates test accounts and tasks."""
import runpy
from pathlib import Path
from urllib.parse import urlencode

helpers = runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request, account, race = (helpers[name] for name in ("request", "account", "race"))

def run():
    owner, oid, oe = account("Task QA owner")
    admin, aid, ae = account("Task QA admin")
    member, mid, me = account("Task QA member")
    other, bid, be = account("Task QA other member")
    outsider, xid, xe = account("Task QA outsider")
    w = "/workspaces/" + str(request("/workspaces", 201, "POST", {"name": "Task QA"}, owner)["id"])
    for email, token in [(ae, admin), (me, member), (be, other)]:
        invite = request(w + "/invitations", 201, "POST", {"email": email}, owner)
        request(f"/invitations/{invite['id']}/accept", 200, "POST", token=token)
    request(w + f"/members/{aid}/role", 200, "PUT", {"role": "ADMIN"}, owner)
    p = "/projects/" + str(request(w + "/projects", 201, "POST", {"name": "Task project"}, owner)["id"])
    p2 = "/projects/" + str(request(w + "/projects", 201, "POST", {"name": "Hidden project"}, owner)["id"])
    for uid in (mid, bid):
        request(p + "/members", 201, "POST", {"userId": uid}, owner)
    root = p + "/tasks"

    def make(title, actor=owner, expected=201, **kwargs):
        return request(root, expected, "POST", {"title": title, **kwargs}, actor)
    def path(task):
        return "/tasks/" + str(task["id"])
    def get(task, actor=owner, expected=200):
        return request(path(task), expected, token=actor)
    def update(task, actor=owner, expected=200, **kwargs):
        fields = {key: task[key] for key in ("version", "title", "description", "status", "priority", "startDate", "dueDate")}
        return request(path(task), expected, "PUT", {**fields, **kwargs}, actor)
    def status(task, target, actor=owner, expected=200):
        return request(path(task) + "/status", expected, "PATCH", {"version": task["version"], "status": target}, actor)
    def assign(task, uid, actor=owner, expected=200):
        return request(path(task) + "/assignee", expected, "PUT", {"version": task["version"], "assigneeId": uid}, actor)
    def listing(actor=owner, expected=200, **filters):
        return request(root + "?" + urlencode(filters), expected, token=actor)

    request(root, 401)
    request(root, 404, token=outsider)
    request(p2 + "/tasks", 404, token=member)
    make(" ", expected=400)
    make("x" * 201, expected=400)
    make("bad", expected=400, priority="CRITICAL")
    make("bad", expected=400, status="MISSING")
    make("bad", expected=400, startDate="2026-12-30", dueDate="2026-12-29")
    make("bad", expected=400, creatorId=mid)
    make("bad", expected=400, position=99)
    make("bad", member, 403, assigneeId=mid)
    make("bad", expected=404, assigneeId=aid)
    make("bad", expected=404, assigneeId=xid)
    t = make("Frontend task", member, description="Search UNIQUE%_TEXT")
    b = make("Another task", priority="HIGH", assigneeId=bid)
    c = make("Urgent work", admin, priority="URGENT", startDate="2026-12-30", dueDate="2027-01-01")
    assert t["status"] == "BACKLOG" and t["priority"] == "MEDIUM" and t["version"] == 0
    assert t["creatorId"] == mid and t["assigneeId"] is None
    assert [t["position"], b["position"], c["position"]] == [0, 1, 2]
    assert get(t, member)["canEdit"] and not get(t, member)["canAssign"]
    assert not get(b, member)["canEdit"] and get(b, other)["canEdit"]
    assert not get(c, member)["canEdit"] and get(c, admin)["canEdit"]
    get(t, outsider, 404)
    assert listing(member)["totalElements"] == 3
    print("PASS create, defaults, validation, protected fields and task-level authorization")

    update(t, member, 400, assigneeId=mid)
    update(t, member, 400, projectId=999)
    update(t, member, 400, creatorId=oid)
    update(t, member, 400, version=None)
    update(b, member, 403, title="Unauthorized")
    update(c, member, 403, title="Unauthorized")
    assign(t, mid, member, 403)
    request(path(t) + "?version=0", 403, "DELETE", token=member)
    t2 = update(t, member, title="Edited frontend", priority="LOW", startDate="2026-12-30")
    assert t2["version"] == 1 and t2["creatorId"] == mid
    update(t, member, 409, title="Stale")
    # Mutations to the same version: exactly one wins.
    race(lambda: status(t2, "TODO", member), 409)
    t2 = get(t)
    assert t2["status"] == "TODO" and t2["version"] == 2
    b = get(b); c = get(c)
    assert [b["position"], c["position"]] == [0, 1]
    # Reassignment removes creator's edit permission; new assignee may edit.
    t2 = assign(t2, bid)
    assert not get(t2, member)["canEdit"] and get(t2, other)["canEdit"]
    update(t2, member, 403, title="Forbidden")
    t2 = status(t2, "DONE", other)
    assert request(p + "/progress", token=member)["completedTasks"] == 1
    request(path(t2) + "/assignee", 400, "PUT", {"version": t2["version"]}, owner)
    t2 = assign(t2, None, admin)
    assert get(t2, member)["canEdit"] and t2["assigneeId"] is None
    print("PASS update rules, assignment, status transition, optimistic conflict and compact ordering")

    assert listing(q="unique%_TEXT")["totalElements"] == 1
    assert listing(q="%")["totalElements"] == 1
    assert listing(status="DONE")["items"][0]["id"] == t2["id"]
    assert listing(priority="HIGH")["items"][0]["id"] == b["id"]
    assert listing(assigneeId=bid)["totalElements"] == 1
    assert listing(unassigned="true")["totalElements"] == 2
    assert [r["priority"] for r in listing(sortBy="priority", direction="desc")["items"]] == ["URGENT", "HIGH", "LOW"]
    assert listing(sortBy="dueDate", direction="desc")["items"][0]["id"] == c["id"]
    page = listing(page=0, size=2)
    assert page["totalPages"] == 2 and page["totalElements"] == 3 and len(page["items"]) == 2
    assert len(listing(page=1, size=2)["items"]) == 1
    assert listing(page=10, size=2)["items"] == []
    for filters in [{"size":101},{"page":-1},{"sortBy":"id"},{"direction":"bad"},{"unassigned":"true","assigneeId":bid}]:
        listing(expected=400, **filters)
    request(p + "/archive", 200, "POST", token=admin)
    assert not get(t2)["canEdit"]
    make("Archived", expected=409)
    status(t2, "TODO", expected=409)
    request(p + "/restore", 200, "POST", token=owner)
    request(w + "/archive", 200, "POST", token=owner)
    assign(t2, mid, expected=409)
    request(w + "/restore", 200, "POST", token=owner)
    request(path(t2) + "?version=" + str(t2["version"]-1), 409, "DELETE", token=owner)
    request(path(t2) + "?version=" + str(t2["version"]), 204, "DELETE", token=owner)
    get(t2, expected=404)
    assert listing()["totalElements"] == 2
    assert request(p + "/progress", token=member)["completedTasks"] == 0
    print("PASS search, filter, sort, page, lifecycle, soft delete and project progress")
    current_b = get(b)
    request(p + f"/members/{bid}", 204, "DELETE", token=owner)
    after = get(b)
    assert after["assigneeId"] is None and after["version"] == current_b["version"] + 1
    status(current_b, "DONE", expected=409)
    get(b, other, 404)
    assert request(w, token=other)["myRole"] == "MEMBER"
    print("PASS project member removal invalidates stale task version and preserves workspace membership")
    print("Test data retained in DEV database; task IDs:", t["id"], b["id"], c["id"])

if __name__ == "__main__":
    run()
