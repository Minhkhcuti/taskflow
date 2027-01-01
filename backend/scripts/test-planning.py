"""DEVELOPMENT ONLY: creates test accounts, workspace and projects."""
import runpy
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
helpers=runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request,account=helpers["request"],helpers["account"]

def run():
    owner,oid,_=account("Planning owner")
    member,mid,mail=account("Planning member")
    outsider,xid,_=account("Planning outsider")
    w=request("/workspaces",201,"POST",{"name":"Planning QA"},owner)
    wp=f"/workspaces/{w['id']}"
    inv=request(wp+"/invitations",201,"POST",{"email":mail},owner)
    request(f"/invitations/{inv['id']}/accept",200,"POST",token=member)
    p=request(wp+"/projects",201,"POST",{"name":"Planning project"},owner)
    pp=f"/projects/{p['id']}"
    request(pp+"/members",201,"POST",{"userId":mid},owner)
    other=request(wp+"/projects",201,"POST",{"name":"Private project"},owner)
    def create(title,assignee=mid,project=pp):
        return request(project+"/tasks",201,"POST",{"title":title,"status":"TODO","assigneeId":assignee},owner)
    a,b,c,d=[create(x) for x in ["Prerequisite","Dependent","Third","Fourth"]]
    foreign=create("Private task",oid,f"/projects/{other['id']}")
    ta,tb,tc,td=[f"/tasks/{x['id']}" for x in [a,b,c,d]]
    def link(task,pre,expected=204,token=member,method="PUT"):
        return request(task+f"/dependencies/{pre['id']}",expected,method,token=token)
    def status(t,st,expected=200,token=member):
        row=request(t,token=token)
        return request(t+"/status",expected,"PATCH",{"status":st,"version":row["version"]},token)
    request(pp+"/planning",404,token=outsider)
    request(f"/projects/{other['id']}/planning",404,token=member)
    link(tb,b,400)
    link(tb,foreign,404)
    link(tb,a)
    link(tb,a)
    link(tb,a,method="DELETE")
    assert len(request(pp+"/planning",token=member)["dependencies"])==0
    link(tb,a)
    link(tc,b)
    link(ta,c,409)
    link(ta,b,409)
    link(tb,d,404,outsider)
    # A current editor of the prerequisite cannot mutate links owned by a different task.
    own=create("Owner task",oid)
    link(f"/tasks/{own['id']}",a,403)
    assert len(request(pp+"/planning",token=member)["dependencies"])==2
    status(tb,"IN_PROGRESS",409)
    status(tb,"DONE",409)
    old=request(tb,token=member)
    request(tb,409,"PUT",{"title":old["title"],"description":None,"priority":old["priority"],"status":"DONE","startDate":None,"dueDate":None,"version":old["version"]},member)
    board=request(pp+"/board",token=member)
    request(pp+"/board/move",409,"POST",{"taskId":b["id"],"version":old["version"],"boardRevision":board["revision"],"targetStatus":"IN_PROGRESS","targetIndex":0},member)
    status(ta,"DONE")
    status(tb,"IN_PROGRESS")
    status(tb,"DONE")
    status(tc,"IN_PROGRESS")
    status(ta,"TODO")
    status(tb,"TODO")
    status(tb,"IN_PROGRESS",409)
    # Concurrent inverse links cannot produce a cycle.
    x,y=create("Race X"),create("Race Y")
    def attempt(args):
        task,pre=args
        try: link(task,pre);return 204
        except AssertionError as e:return e.args[0][2]
    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(attempt,[(f"/tasks/{x['id']}",y),(f"/tasks/{y['id']}",x)]))==[204,409]
    print("PASS dependency permissions, cycle detection, concurrency, direct/board status guard")
    due=(date.today()+timedelta(days=7)).isoformat()
    new={"title":"Launch","description":"Release","dueDate":due}
    request(pp+"/milestones",403,"POST",new,member)
    m=request(pp+"/milestones",201,"POST",new,owner)
    mp=pp+f"/milestones/{m['id']}"
    request(mp,200,"PUT",{**new,"title":"Launch v2","version":m["version"]},owner)
    request(mp,409,"PUT",{**new,"version":m["version"]},owner)
    request(tb+"/milestone",204,"PUT",{"expectedId":None,"milestoneId":m["id"]},member)
    request(tb+"/milestone",409,"PUT",{"expectedId":None,"milestoneId":m["id"]},member)
    request(tc+"/milestone",204,"PUT",{"expectedId":None,"milestoneId":m["id"]},member)
    other_m=request(f"/projects/{other['id']}/milestones",201,"POST",new,owner)
    request(td+"/milestone",404,"PUT",{"expectedId":None,"milestoneId":other_m["id"]},member)
    plan=request(pp+"/planning",token=member)
    assert len(plan["milestones"])==1 and not plan["canManage"]
    assert sum(t["milestoneId"]==m["id"] for t in plan["tasks"])==2
    assert any(e["field"]=="DEPENDENCY" for e in request(tb+"/activity",token=member)["items"])
    assert any(e["field"]=="MILESTONE" for e in request(pp+"/activity",token=owner)["items"])
    # Deleting prerequisite removes edges; deleting milestone only unlinks tasks.
    old=request(ta,token=owner)
    request(ta+f"?version={old['version']}",204,"DELETE",token=owner)
    assert not any(e["predecessorId"]==a["id"] for e in request(pp+"/planning",token=member)["dependencies"])
    status(tb,"IN_PROGRESS")
    request(mp+"?version=1",204,"DELETE",token=owner)
    assert all(t["milestoneId"] is None for t in request(pp+"/planning",token=member)["tasks"])
    request(pp+"/archive",200,"POST",token=owner)
    link(tb,d,409,owner)
    request(pp+"/milestones",409,"POST",new,owner)
    assert not request(pp+"/planning",token=owner)["canManage"]
    print("PASS milestones CRUD/version, isolation, assignment, audit, deletion cleanup, archived read-only")

if __name__=="__main__":run()
