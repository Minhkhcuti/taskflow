"""Development only: creates test accounts/projects and waits for the live scheduler."""
import runpy
from pathlib import Path
from datetime import datetime, timedelta, timezone
from time import monotonic, sleep
from uuid import uuid4

h=runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request,account=h["request"],h["account"]
VN=timezone(timedelta(hours=7))

def run():
    owner,oid,_=account("Recurring owner")
    member,mid,email=account("Recurring member")
    outsider,xid,_=account("Recurring outsider")
    w=request("/workspaces",201,"POST",{"name":"Recurring QA "+uuid4().hex[:8]},owner)
    wp=f"/workspaces/{w['id']}"
    inv=request(wp+"/invitations",201,"POST",{"email":email},owner)
    request(f"/invitations/{inv['id']}/accept",200,"POST",token=member)
    p=request(wp+"/projects",201,"POST",{"name":"Recurring project"},owner)
    pp=f"/projects/{p['id']}"
    request(pp+"/members",201,"POST",{"userId":mid},owner)
    path=pp+"/recurring"
    future=datetime.now(VN)+timedelta(days=1)
    body=dict(title="QA weekly",description="Recurring checklist",priority="HIGH",assigneeId=mid,
              cadence="WEEKLY",intervalCount=1,anchorDate=str(future.date()),runTime="09:00",dueAfterDays=2,enabled=True)
    request(path,401)
    request(path,404,token=outsider)
    request(path,403,"POST",body,member)
    request(path,400,"POST",{**body,"assigneeId":xid},owner)
    request(path,400,"POST",{**body,"intervalCount":0},owner)
    r=request(path,201,"POST",body,owner)
    assert datetime.fromisoformat(r["nextRunAt"]).astimezone(VN).hour==9
    assert not request(path,token=member)["canManage"]
    rid=r["id"]; one=path+f"/{rid}"
    r=request(one,200,"PUT",{**body,"enabled":False,"version":r["version"]},owner)
    assert not r["enabled"] and r["nextRunAt"] is None
    request(one,409,"PUT",{**body,"version":0},owner)
    request(one+"?version=1",204,"DELETE",token=owner)
    assert not request(path,token=owner)["rules"]
    # Choose the minute at least 35 seconds away, so creation completes before the first slot.
    slot=(datetime.now(VN)+timedelta(seconds=95)).replace(second=0,microsecond=0)
    live={**body,"title":"Scheduled run "+uuid4().hex[:8],"cadence":"DAILY","anchorDate":str(slot.date()),"runTime":slot.strftime("%H:%M")}
    r=request(path,201,"POST",live,owner)
    stop=monotonic()+150
    result=None
    while monotonic()<stop:
        page=request(path,token=owner)
        result=next((x for x in page["runs"] if x["title"]==live["title"]),None)
        if result: break
        sleep(3)
    assert result and result["state"]=="SUCCEEDED",result
    task=request(f"/tasks/{result['taskId']}",token=owner)
    assert task["status"]=="TODO" and task["assigneeId"]==mid and task["priority"]=="HIGH"
    assert (datetime.fromisoformat(task["dueDate"])-datetime.fromisoformat(task["startDate"])).days==2
    assert any(x["field"]=="RECURRING" for x in request(f"/tasks/{task['id']}/activity",token=owner)["items"])
    assert any(x["taskId"]==task["id"] and x["kind"]=="TASK_ASSIGNED" for x in request("/notifications",token=member)["items"])
    sleep(20)
    page=request(path,token=owner)
    assert len([x for x in page["runs"] if x["title"]==live["title"]])==1
    r=next(x for x in page["rules"] if x["id"]==r["id"])
    assert datetime.fromisoformat(r["nextRunAt"])>datetime.now(timezone.utc)
    request(path+f"/{r['id']}?version={r['version']}",204,"DELETE",token=owner)
    assert request(f"/tasks/{task['id']}",token=owner)["id"]==task["id"]
    assert any(x["id"]==result["id"] for x in request(path,token=owner)["runs"])
    request(pp+"/archive",200,"POST",token=owner)
    request(path,409,"POST",body,owner)
    print("PASS recurring permissions, timing, assignment, audit, deduplication, pause/delete and archived project")

if __name__=="__main__":run()
