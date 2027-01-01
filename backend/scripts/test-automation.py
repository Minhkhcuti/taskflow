"""Development only: creates test accounts and projects. Uses real asynchronous worker."""
import runpy
from pathlib import Path
from datetime import datetime,timedelta
from zoneinfo import ZoneInfo
from time import monotonic,sleep
h=runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request,account=h["request"],h["account"]

def run():
    owner,oid,_=account("Automation owner")
    member,mid,mail=account("Automation member")
    outsider,xid,_=account("Automation outsider")
    w=request("/workspaces",201,"POST",{"name":"Automation QA"},owner)
    wp=f"/workspaces/{w['id']}"
    inv=request(wp+"/invitations",201,"POST",{"email":mail},owner)
    request(f"/invitations/{inv['id']}/accept",200,"POST",token=member)
    p=request(wp+"/projects",201,"POST",{"name":"Automation project"},owner)
    pp=f"/projects/{p['id']}"
    request(pp+"/members",201,"POST",{"userId":mid},owner)
    path=pp+"/automation"
    def rule(name,trigger,action,**kw):
        return dict(name=name,trigger=trigger,action=action,enabled=True,**kw)
    def create_rule(body,expected=201,token=owner):
        return request(path,expected,"POST",body,token)
    def task(title,**kw):
        return request(pp+"/tasks",201,"POST",dict(title=title,status="TODO",**kw),owner)
    def state(t,st):
        tpath=f"/tasks/{t['id']}"
        old=request(tpath,token=owner)
        return request(tpath+"/status",200,"PATCH",{"status":st,"version":old["version"]},owner)
    def wait(name,tid,expected="SUCCEEDED"):
        start=monotonic()
        while monotonic()-start<65:
            rows=request(path,token=owner)["runs"]
            for row in rows:
                if row["ruleName"]==name and row["taskId"]==tid and row["state"]!="PENDING":
                    assert row["state"]==expected,row
                    return row
            sleep(.5)
        raise AssertionError((name,tid,expected))
    spec=rule("Auto assign","TASK_CREATED","ASSIGN",targetUserId=mid)
    request(path,404,token=outsider)
    create_rule(spec,403,member)
    create_rule({**spec,"targetUserId":xid},400)
    r=create_rule(spec)
    t=task("Assigned automatically")
    wait("Auto assign",t["id"])
    assert request(f"/tasks/{t['id']}",token=owner)["assigneeId"]==mid
    assert not request(path,token=member)["canManage"]
    request(path+f"/{r['id']}",200,"PUT",{**spec,"enabled":False,"version":r["version"]},owner)
    request(path+f"/{r['id']}",409,"PUT",{**spec,"version":r["version"]},owner)
    disabled=task("No auto assignment")
    assert request(f"/tasks/{disabled['id']}",token=owner)["assigneeId"] is None
    request(path+f"/{r['id']}?version=1",204,"DELETE",token=owner)
    assert any(x["ruleName"]=="Auto assign" for x in request(path,token=owner)["runs"])
    print("PASS authorization, assign, version, disable, history retention")
    create_rule(rule("Review alert","STATUS_CHANGED","NOTIFY",conditionStatus="IN_REVIEW",targetUserId=mid))
    review=task("Review target",assigneeId=mid)
    state(review,"IN_REVIEW")
    wait("Review alert",review["id"])
    inbox=request("/notifications",token=member)["items"]
    assert any(x["taskId"]==review["id"] and x["kind"]=="AUTOMATION" for x in inbox)
    create_rule(rule("Deadline priority","OVERDUE","SET_PRIORITY",targetPriority="URGENT"))
    today=datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).date()
    late=task("Late",dueDate=str(today-timedelta(days=1)))
    wait("Deadline priority",late["id"])
    assert request(f"/tasks/{late['id']}",token=owner)["priority"]=="URGENT"
    create_rule(rule("Due reminder","DUE_SOON","NOTIFY",targetUserId=mid))
    due=task("Due tomorrow",dueDate=str(today+timedelta(days=1)))
    wait("Due reminder",due["id"])
    assert len([r for r in request(path,token=owner)["runs"] if r["ruleName"]=="Due reminder" and r["taskId"]==due["id"]])==1
    print("PASS status notification, overdue priority, due soon deduplication (Vietnam time)")
    create_rule(rule("Dependency ready","DEPENDENCY_READY","NOTIFY",targetUserId=mid))
    create_rule(rule("Milestone completed","MILESTONE_COMPLETED","NOTIFY",targetUserId=mid))
    a,b=task("Predecessor"),task("Successor")
    request(f"/tasks/{b['id']}/dependencies/{a['id']}",204,"PUT",token=owner)
    m=request(pp+"/milestones",201,"POST",{"title":"Release","dueDate":str(today+timedelta(days=5))},owner)
    request(f"/tasks/{a['id']}/milestone",204,"PUT",{"expectedId":None,"milestoneId":m["id"]},owner)
    state(a,"DONE")
    wait("Dependency ready",b["id"])
    wait("Milestone completed",a["id"])
    activity=request(f"/tasks/{b['id']}/activity",token=owner)["items"]
    assert any(e["field"]=="AUTOMATION" for e in activity)
    request(pp+"/archive",200,"POST",token=owner)
    create_rule(spec,409)
    assert not request(path,token=owner)["canManage"]
    print("PASS dependency ready, milestone completion, audit, archived project")
if __name__=="__main__":run()
