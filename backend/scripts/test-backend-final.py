"""Final backend API smoke checks. DEV database only; creates test data."""
from mailpit_helper import request_code
import concurrent.futures
import json
import runpy
import uuid
import urllib.request
import urllib.error
from pathlib import Path

helpers = runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request, account, race = (helpers[name] for name in ("request", "account", "race"))
BASE = request.__globals__["BASE"]

def run():
    owner, oid, oe = account("Final QA owner")
    member, mid, me = account("Final QA member")
    admin, aid, ae = account("Final QA admin")
    outsider, xid, xe = account("Final QA outsider")
    w = "/workspaces/" + str(request("/workspaces", 201, "POST", {"name":"Final QA"}, owner)["id"])
    wid = int(w.split("/")[-1])
    for email, token in [(me, member), (ae, admin)]:
        i = request(w+"/invitations",201,"POST",{"email":email},owner)
        request(f"/invitations/{i['id']}/accept",200,"POST",token=token)
    request(w+f"/members/{aid}/role",200,"PUT",{"role":"ADMIN"},owner)
    p="/projects/"+str(request(w+"/projects",201,"POST",{"name":"Board QA"},owner)["id"])
    p2="/projects/"+str(request(w+"/projects",201,"POST",{"name":"Hidden QA"},owner)["id"])
    request(p+"/members",201,"POST",{"userId":mid},owner)
    def make(title, token=owner, project=p, **kwargs):
        return request(project+"/tasks",201,"POST",{"title":title,**kwargs},token)
    a=make("A",member)
    b=make("B",status="TODO",assigneeId=mid,dueDate="2000-01-01")
    c=make("C",status="TODO")
    d=make("D",status="DONE")
    hidden=make("Hidden",project=p2)
    board=p+"/board"
    def get(token=owner):return request(board,token=token)
    def col(snapshot,status):return next(c["tasks"] for c in snapshot["columns"] if c["status"]==status)
    def move(snapshot,task,status,index,actor=owner,expected=200):
        return request(board+"/move",expected,"POST",{
            "taskId":task["id"],"version":task["version"],"boardRevision":snapshot["revision"],
            "targetStatus":status,"targetIndex":index},actor)
    request(board,401)
    request(board,404,token=outsider)
    request(p2+"/board",404,token=member)
    snap=get(member)
    assert len(snap["columns"])==5 and not snap["readOnly"]
    move(snap,c,"TODO",0,member,403)
    move(snap,a,"TODO",99,member,400)
    move(snap,hidden,"TODO",0,owner,404)
    first=move(snap,a,"TODO",1,member)
    assert [r["id"] for r in col(first,"TODO")]==[b["id"],a["id"],c["id"]]
    assert [r["position"] for r in col(first,"TODO")]==[0,1,2]
    assert col(first,"BACKLOG")==[]
    assert get()==first or get()["revision"]==first["revision"]
    a=col(first,"TODO")[1]; b=col(first,"TODO")[0]; c=col(first,"TODO")[2]
    # Move A again, then use unchanged B's stale whole-board revision.
    second=move(first,a,"TODO",2,member)
    assert [r["id"] for r in col(second,"TODO")]==[b["id"],c["id"],a["id"]]
    move(first,b,"IN_PROGRESS",0,member,409)
    b=col(second,"TODO")[0]
    race(lambda: move(second,b,"IN_PROGRESS",0,member),409)
    snap=get()
    assert len(col(snap,"IN_PROGRESS"))==1 and col(snap,"IN_PROGRESS")[0]["id"]==b["id"]
    assert [r["position"] for r in col(snap,"TODO")]==[0,1]
    request(p+"/archive",200,"POST",token=owner)
    archived=get(member)
    assert archived["readOnly"] and not any(t["canEdit"] for colm in archived["columns"] for t in colm["tasks"])
    move(archived,col(archived,"IN_PROGRESS")[0],"DONE",0,member,409)
    request(p+"/restore",200,"POST",token=owner)
    print("PASS Kanban columns, move/reorder, board revision, race, authorization and archive")

    task="/tasks/"+str(c["id"])
    comments=task+"/comments"
    def add(content,actor=member,expected=201,**extra):
        return request(comments,expected,"POST",{"content":content,**extra},actor)
    request(comments,404,token=outsider)
    add(" ",expected=400)
    add("x"*5001,expected=400)
    add("forged",expected=400,authorId=oid)
    reply=add("Member can comment on a task they cannot edit")
    path=comments+"/"+str(reply["id"])
    assert reply["authorId"]==mid and reply["authorName"]=="Final QA member"
    assert request(comments,token=admin)[0]["canEdit"] is False
    request(path,403,"PUT",{"content":"admin cannot edit"},admin)
    assert request(path,200,"PUT",{"content":"edited"},member)["content"]=="edited"
    request("/tasks/"+str(a["id"])+"/comments/"+str(reply["id"]),404,"DELETE",token=owner)
    request(path,204,"DELETE",token=admin)
    assert request(comments,token=member)==[]
    reply2=add("Preserve historical comment")
    request(p+"/archive",200,"POST",token=owner)
    assert request(comments,token=member)[0]["canEdit"] is False
    add("blocked",expected=409)
    request(p+"/restore",200,"POST",token=owner)
    current=request(task,token=owner)
    request(task+"?version="+str(current["version"]),204,"DELETE",token=owner)
    request(comments,404,token=member)
    request(comments+"/"+str(reply2["id"]),404,"DELETE",token=owner)
    print("PASS comments author-only edit, admin moderation, lifecycle and deleted-task isolation")

    def dash(token=owner):
        return request("/dashboard?workspaceId="+str(wid),token=token)
    ds=dash(member)
    assert ds["projects"]==1 and ds["totalTasks"]==3 and ds["completedTasks"]==1
    assert ds["myOpenTasks"]==1 and ds["overdueTasks"]==1
    assert ds["progressPercent"]==33.33 and sum(ds["tasksByStatus"].values())==3
    assert dash(owner)["projects"]==2 and dash(owner)["totalTasks"]==4
    assert dash(admin)["projects"]==2
    request("/dashboard?workspaceId="+str(wid),404,token=outsider)
    assert request("/dashboard",token=outsider)["totalTasks"]==0
    request(p+"/archive",200,"POST",token=owner)
    assert dash(member)["myOpenTasks"]==0 and dash(member)["overdueTasks"]==0
    print("PASS dashboard counts, scoped access, progress and active overdue filters")

    # Profile and password: independent user with known password, two refresh sessions.
    email=uuid.uuid4().hex+"@example.com"
    old="Testing!"+uuid.uuid4().hex
    new="Updated!"+uuid.uuid4().hex
    request("/auth/register",201,"POST",{"fullName":"Password QA","email":email,"password":old,"code":request_code(email,BASE)})
    def login(password, expected=200):
        req=urllib.request.Request(BASE+"/auth/login",
            data=json.dumps({"email":email,"password":password}).encode(),
            headers={"Content-Type":"application/json","X-TaskFlow-CSRF":"1"},method="POST")
        try: res=urllib.request.urlopen(req,timeout=20)
        except urllib.error.HTTPError as err: res=err
        with res:
            assert res.status==expected,(res.status,expected)
            return (json.loads(res.read()),res.headers.get("Set-Cookie","").split(";")[0])
    def refresh(cookie, expected):
        req=urllib.request.Request(BASE+"/auth/refresh",
            headers={"Cookie":cookie,"X-TaskFlow-CSRF":"1"},method="POST")
        try: res=urllib.request.urlopen(req,timeout=20)
        except urllib.error.HTTPError as err: res=err
        with res: assert res.status==expected,(res.status,expected)
    auth1, cookie1=login(old); auth2,cookie2=login(old)
    token=auth1["accessToken"]; token2=auth2["accessToken"]
    profile=request("/users/me",token=token)
    assert profile["email"]==email and "passwordHash" not in profile
    request("/users/me",400,"PUT",{"fullName":"New","email":"other@example.com"},token)
    assert request("/users/me",200,"PUT",{"fullName":"Updated Name"},token)["fullName"]=="Updated Name"
    request("/users/me/password",400,"PUT",{"currentPassword":"incorrect","newPassword":new},token)
    request("/users/me/password",400,"PUT",{"currentPassword":old,"newPassword":old},token)
    request("/users/me/password",400,"PUT",{"currentPassword":old,"newPassword":"short"},token)
    request("/users/me/password",204,"PUT",{"currentPassword":old,"newPassword":new},token)
    request("/users/me",401,token=token)
    request("/users/me",401,token=token2)
    refresh(cookie1,401); refresh(cookie2,401)
    login(old,401)
    new_auth,_=login(new)
    assert request("/users/me",token=new_auth["accessToken"])["fullName"]=="Updated Name"
    request("/users/me",token=owner)
    print("PASS profile validation, password verification, revocation of all sessions and new login")
    print("All final-module smoke tests passed. Test data retained in DEV DB.")

if __name__=="__main__":
    run()
