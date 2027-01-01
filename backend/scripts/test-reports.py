"""DEV ONLY. Creates test accounts, workspace and project; local Mailpit required."""
import runpy
from pathlib import Path
from datetime import datetime, timedelta, timezone
helpers=runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request,account=helpers["request"],helpers["account"]

def run():
    owner,oid,_=account("Reports owner")
    member,mid,mail=account("Reports member")
    outsider,xid,_=account("Reports outsider")
    ws=request("/workspaces",201,"POST",{"name":"Analytics QA"},owner)
    wp=f"/workspaces/{ws['id']}"
    invite=request(wp+"/invitations",201,"POST",{"email":mail},owner)
    request(f"/invitations/{invite['id']}/accept",200,"POST",token=member)
    visible=request(wp+"/projects",201,"POST",{"name":"Visible"},owner)
    hidden=request(wp+"/projects",201,"POST",{"name":"Hidden"},owner)
    pp=f"/projects/{visible['id']}"
    hp=f"/projects/{hidden['id']}"
    request(pp+"/members",201,"POST",{"userId":mid},owner)
    today=datetime.now(timezone(timedelta(hours=7))).date()
    due=(today-timedelta(days=1)).isoformat()
    t=request(pp+"/tasks",201,"POST",{"title":"Overdue task","status":"TODO","priority":"HIGH","assigneeId":mid,"dueDate":due},owner)
    a=request(pp+"/tasks",201,"POST",{"title":"Completed task","status":"IN_PROGRESS","priority":"URGENT","assigneeId":mid,"dueDate":today.isoformat()},owner)
    ap=f"/tasks/{a['id']}"
    request(ap+"/status",200,"PATCH",{"status":"DONE","version":a["version"]},member)
    sub=request(ap+"/subtasks",201,"POST",{"title":"Review"},owner)
    request(ap+f"/subtasks/{sub['id']}",200,"PUT",{"title":"Review","done":True,"version":sub["version"]},owner)
    request(pp+"/tasks",201,"POST",{"title":"Unassigned","status":"BACKLOG"},owner)
    unknown=request(pp+"/tasks",201,"POST",{"title":"No due date","status":"TODO"},owner)
    request(f"/tasks/{unknown['id']}/status",200,"PATCH",{"status":"DONE","version":unknown["version"]},owner)
    deleted=request(pp+"/tasks",201,"POST",{"title":"Deleted task","status":"TODO","assigneeId":mid},owner)
    request(f"/tasks/{deleted['id']}?version={deleted['version']}",204,"DELETE",token=owner)
    request(hp+"/tasks",201,"POST",{"title":"Private task","status":"TODO","assigneeId":oid},owner)

    report=wp+"/reports"
    request(report,401)
    request(report,404,token=outsider)
    m=request(report,token=member)
    assert {p["id"] for p in m["projects"]}=={visible["id"]},m
    assert all(b["projectId"]==visible["id"] for b in m["buckets"]+m["days"])
    b=next(x for x in m["buckets"] if x["memberId"]==mid)
    assert (b["todo"],b["done"],b["overdue"],b["high"],b["urgent"],b["onTime"],b["subtaskTotal"],b["subtaskDone"])==(1,1,1,1,1,1,1,1),b
    u=next(x for x in m["buckets"] if x["memberId"]==0)
    assert u["backlog"]==1 and u["done"]==1 and u["unknownCompletion"]==1,u
    o=request(report,token=owner)
    assert {p["id"] for p in o["projects"]}=={visible["id"],hidden["id"]}
    assert any(x["projectId"]==hidden["id"] for x in o["buckets"])
    day=next(x for x in m["days"] if x["memberId"]==mid and x["date"]==today.isoformat())
    assert day["created"]==2 and day["completed"]==1,day
    print("PASS report aggregate, subtasks, priorities, date attribution, deleted task and visibility")
    yesterday=(today-timedelta(days=1)).isoformat()
    old=request(report+f"?from={yesterday}&to={yesterday}",token=owner)
    assert old["days"]==[] and old["buckets"]==o["buckets"]
    request(report+"?from=2000-01-01&to=2020-01-01",400,token=owner)
    request(report+f"?from={today}&to={yesterday}",400,token=owner)
    request(report+f"?to={today+timedelta(days=1)}",400,token=owner)
    request(pp+"/archive",200,"POST",token=owner)
    archived=request(report,token=member)
    assert not archived["projects"][0]["active"]
    assert all(x["overdue"]==0 for x in archived["buckets"])
    request(pp+"/restore",200,"POST",token=owner)
    request(pp+f"/members/{mid}",204,"DELETE",token=owner)
    revoked=request(report,token=member)
    assert revoked["projects"]==revoked["buckets"]==revoked["members"]==revoked["days"]==[]
    print("PASS date validation, snapshot independence, archived overdue and access revocation")
if __name__=="__main__":run()
