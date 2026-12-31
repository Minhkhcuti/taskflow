"""Notification + collaboration integration tests. DEV database only, creates test accounts."""
import runpy
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlencode
import time
from datetime import datetime, timezone, timedelta

helpers = runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request, account = helpers["request"], helpers["account"]

def watch(token, since=None):
    query = urlencode({"data": since["dataRevision"], "inbox": since["inboxRevision"]}) if since else ""
    return request("/collaboration/watch" + ("?" + query if query else ""), token=token)

def inbox(token, suffix=""):
    return request("/notifications" + suffix, token=token)

def run():
    owner, oid, oe = account("Notification QA owner")
    member, mid, me = account("Notification QA member")
    outsider, xid, xe = account("Notification QA outsider")
    request("/notifications", 401)
    request("/collaboration/watch", 401)
    assert inbox(outsider)["unreadCount"] == 0
    outside_before = watch(outsider)
    w = request("/workspaces", 201, "POST", {"name": "Notification QA"}, owner)
    wp = f"/workspaces/{w['id']}"
    invitation = request(wp+"/invitations",201,"POST",{"email":me},owner)
    assert inbox(member)["items"][0]["kind"] == "WORKSPACE_INVITED"
    request(f"/invitations/{invitation['id']}/accept",200,"POST",token=member)
    assert inbox(owner)["items"][0]["kind"] == "INVITATION_ACCEPTED"
    p = request(wp+"/projects",201,"POST",{"name":"Shared project"},owner)
    pp = f"/projects/{p['id']}"
    request(pp+"/members",201,"POST",{"userId":mid},owner)
    assert inbox(member)["items"][0]["kind"] == "PROJECT_MEMBER_ADDED"
    request("/notifications/read-all",204,"PUT",token=member)
    assert inbox(member,"?unread=true")["items"] == []
    before = watch(member)
    with ThreadPoolExecutor(1) as pool:
        waiting = pool.submit(watch,member,before)
        time.sleep(.3)
        task = request(pp+"/tasks",201,"POST",{"title":"Realtime task","assigneeId":mid},owner)
        changed = waiting.result(timeout=10)
    assert before["dataRevision"] != changed["dataRevision"]
    assert before["inboxRevision"] != changed["inboxRevision"]
    assert watch(outsider) == outside_before
    n = inbox(member,"?unread=true")
    assert n["unreadCount"] == 1 and n["items"][0]["kind"] == "TASK_ASSIGNED"
    nid = n["items"][0]["id"]
    request(f"/notifications/{nid}/read",404,"PUT",token=outsider)
    request(f"/notifications/{nid}/read",204,"PUT",token=member)
    request(f"/notifications/{nid}/read",204,"PUT",token=member)
    assert inbox(member)["unreadCount"] == 0
    assert watch(member)["inboxRevision"] != changed["inboxRevision"]
    page = inbox(member,"?size=1")
    assert page["nextBeforeId"] and inbox(member,"?size=1&beforeId="+str(page["nextBeforeId"]))["items"][0]["id"] < page["items"][0]["id"]
    print("PASS invitations, assignment, live long-poll, user isolation, read/unread and pagination")

    tp = f"/tasks/{task['id']}"
    request(tp+"/assignee",200,"PUT",{"version":task["version"],"assigneeId":mid},owner)
    assert inbox(member)["unreadCount"] == 0
    task = request(tp,token=owner)
    task = request(tp+"/status",200,"PATCH",{"status":"IN_PROGRESS","version":task["version"]},member)
    assert inbox(owner)["items"][0]["kind"] == "TASK_STATUS_CHANGED"
    request(tp+"/comments",201,"POST",{"content":"Realtime comment test"},owner)
    assert inbox(member)["items"][0]["kind"] == "TASK_COMMENTED"
    board = request(pp+"/board",token=owner)
    task = request(tp,token=owner)
    request(pp+"/board/move",200,"POST",{"taskId":task["id"],"version":task["version"],"boardRevision":board["revision"],"targetStatus":"DONE","targetIndex":0},owner)
    assert inbox(member)["items"][0]["kind"] == "TASK_STATUS_CHANGED"
    # Optional check for the scheduled reminder job in a fast local test environment.
    # Run with --taskflow.notifications.reminder-interval-ms=1500.
    if __import__("os").environ.get("TEST_FAST_REMINDERS") == "1":
        tomorrow=(datetime.now(timezone.utc).date()+timedelta(days=1)).isoformat()
        reminder=request(pp+"/tasks",201,"POST",{"title":"Due tomorrow","assigneeId":mid,"dueDate":tomorrow},owner)
        until=time.monotonic()+12
        while time.monotonic()<until:
            found=[n for n in inbox(member)["items"] if n["taskId"]==reminder["id"] and n["kind"]=="TASK_DUE_SOON"]
            if found: break
            time.sleep(.5)
        assert len(found)==1
        time.sleep(3)
        assert len([n for n in inbox(member)["items"] if n["taskId"]==reminder["id"] and n["kind"]=="TASK_DUE_SOON"])==1
        print("PASS scheduled deadline reminder and idempotency")
    # Ordinary members cannot assign, even though notifications are enabled.
    task=request(tp,token=member)
    request(tp+"/assignee",403,"PUT",{"version":task["version"],"assigneeId":mid},member)
    before = watch(member)
    request(pp+f"/members/{mid}",204,"DELETE",token=owner)
    after = watch(member)
    assert before["dataRevision"] != after["dataRevision"]
    assert all(item["projectId"] != p["id"] for item in inbox(member)["items"])
    request(tp,404,token=member)
    print("PASS status, board move, comments, no duplicate assignment and permission revocation")

if __name__ == "__main__":
    run()
