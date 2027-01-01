"""DEV only: exercise trash permissions, recovery and permanent purge. Requires local Mailpit."""
import runpy
from pathlib import Path

helpers = runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request, account = helpers["request"], helpers["account"]
files = runpy.run_path(str(Path(__file__).with_name("test-files.py")))
upload, raw = files["upload"], files["raw"]

def run():
    owner, oid, _ = account("Trash owner")
    member, mid, email = account("Trash member")
    outsider, _, _ = account("Trash outsider")
    w = request("/workspaces", 201, "POST", {"name": "Trash QA"}, owner)
    wp = f"/workspaces/{w['id']}"
    invite = request(wp+"/invitations", 201, "POST", {"email": email}, owner)
    request(f"/invitations/{invite['id']}/accept", 200, "POST", token=member)
    p = request(wp+"/projects", 201, "POST", {"name": "Recovery"}, owner)
    pp = f"/projects/{p['id']}"
    request(pp+"/members", 201, "POST", {"userId":mid}, owner)
    trash = pp+"/trash"
    request(trash, 401)
    request(trash, 403, token=member)
    request(trash, 404, token=outsider)
    t = request(pp+"/tasks", 201, "POST", {"title":"Khôi phục tài liệu", "status":"TODO", "assigneeId":mid}, owner)
    tp = f"/tasks/{t['id']}"
    fp = tp+"/attachments"
    file = upload(fp, owner)
    download = fp+f"/{file['id']}/download"
    request(tp+"/comments", 201, "POST", {"content":"Keep this comment"}, owner)
    request(tp+"?version="+str(request(tp,token=owner)["version"]),204,"DELETE",token=owner)
    request(tp,404,token=owner)
    raw(download,404,owner)
    listing = request(trash+"?q=khoi%20phuc",token=owner)
    assert listing["total"] == 1 and listing["fileBytes"] > 0
    item = listing["items"][0]
    assert item["attachmentCount"] == 1 and item["commentCount"] == 1 and item["canRestore"]
    assert item["deletedBy"] == "Trash owner"
    target = trash+f"/{t['id']}"
    restore = target+"/restore?version="+str(item["version"])
    request(restore,403,"POST",token=member)
    request(target+"/restore?version="+str(item["version"]+1),409,"POST",token=owner)
    request(pp+"/archive",200,"POST",token=owner)
    assert not request(trash,token=owner)["canManage"]
    request(restore,409,"POST",token=owner)
    request(pp+"/restore",200,"POST",token=owner)
    request(restore,204,"POST",token=owner)
    assert request(tp,token=owner)["title"] == t["title"]
    assert raw(download,200,member)[0] == b"TaskFlow test file"
    assert request(trash,token=owner)["total"] == 0
    request(tp+"?version="+str(request(tp,token=owner)["version"]),204,"DELETE",token=owner)
    item = request(trash,token=owner)["items"][0]
    purge = target+"?version="+str(item["version"])
    request(purge,400,"DELETE",token=owner)
    request(purge+"&confirm=true",403,"DELETE",token=member)
    request(purge+"&confirm=true",204,"DELETE",token=owner)
    request(target+"/restore?version="+str(item["version"]),404,"POST",token=owner)
    assert request(trash,token=owner)["fileBytes"] == 0
    fields = {e["field"] for e in request(pp+"/activity",token=owner)["items"] if e["taskId"]==t["id"]}
    assert {"TASK_RESTORED","TASK_PURGED"} <= fields
    print("PASS trash, scope, version, archive, restored bytes, permanent purge and audit")

if __name__ == "__main__":
    run()
