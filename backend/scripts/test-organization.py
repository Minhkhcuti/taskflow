"""DEV only: creates accounts/projects/tasks. Run against a disposable DB with local Mailpit."""
import runpy
from pathlib import Path
from uuid import uuid4
from urllib.parse import urlencode

helpers=runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request, account=helpers["request"],helpers["account"]

def run():
    owner,oid,_=account("Labels owner")
    member,mid,email=account("Labels member")
    outsider,xid,_=account("Labels outsider")
    suffix=uuid4().hex[:8]
    workspace=request("/workspaces",201,"POST",{"name":"Labels QA "+suffix},owner)
    wp=f"/workspaces/{workspace['id']}"
    invite=request(wp+"/invitations",201,"POST",{"email":email},owner)
    request(f"/invitations/{invite['id']}/accept",200,"POST",token=member)
    project=request(wp+"/projects",201,"POST",{"name":"Labels QA"},owner)
    private=request(wp+"/projects",201,"POST",{"name":"Private QA"},owner)
    pp=f"/projects/{project['id']}"
    other=f"/projects/{private['id']}"
    request(pp+"/members",201,"POST",{"userId":mid},owner)
    t=request(pp+"/tasks",201,"POST",{"title":"Visible task","assigneeId":mid},owner)
    t2=request(pp+"/tasks",201,"POST",{"title":"Other task","assigneeId":oid},owner)
    tp=f"/tasks/{t['id']}"
    tp2=f"/tasks/{t2['id']}"
    labels=pp+"/labels"
    body={"name":"Đồ án "+suffix,"color":"VIOLET"}
    request(pp+"/organization",401)
    request(pp+"/organization",404,token=outsider)
    request(other+"/organization",404,token=member)
    request(labels,403,"POST",body,member)
    request(labels,400,"POST",{"name":"Invalid","color":"#000"},owner)
    lab=request(labels,201,"POST",body,owner)
    request(labels,409,"POST",{"name":"do an "+suffix,"color":"GREEN"},owner)
    lp=labels+f"/{lab['id']}"
    foreign=request(other+"/labels",201,"POST",{"name":"Foreign","color":"BLUE"},owner)
    request(tp+f"/labels/{foreign['id']}",404,"PUT",token=owner)
    request(tp2+f"/labels/{lab['id']}",403,"PUT",token=member)
    before=request("/collaboration/watch",token=member)["dataRevision"]
    link=tp+f"/labels/{lab['id']}"
    request(link,204,"PUT",token=member)
    request(link,204,"PUT",token=member)
    assert request("/collaboration/watch",token=member)["dataRevision"]!=before
    state=request(tp+"/organization",token=member)
    assert state["canEdit"] and state["labelIds"]==[lab["id"]]
    assert not request(tp2+"/organization",token=member)["canEdit"]
    assert not request(pp+"/organization",token=member)["canManage"]
    request(tp+"/organization",404,token=outsider)
    filtered=request(pp+f"/tasks?labelId={lab['id']}",token=member)
    assert filtered["totalElements"]==1 and filtered["items"][0]["id"]==t["id"]
    assert request(pp+f"/tasks?labelId={foreign['id']}",token=owner)["totalElements"]==0
    changed=request(lp,200,"PUT",{"name":"Kiểm thử "+suffix,"color":"GREEN","version":lab["version"]},owner)
    request(lp,409,"PUT",{"name":"Stale","color":"BLUE","version":lab["version"]},owner)
    assert changed["version"]==1
    assert request("/search?"+urlencode({"q":"kiem thu "+suffix,"type":"TASK"}),token=member)["items"][0]["id"]==t["id"]
    print("PASS project labels, duplicate and color validation, cross-project isolation, list filter, search and collaboration")

    sp=tp+"/subtasks"
    request(tp2+"/subtasks",403,"POST",{"title":"Not allowed"},member)
    sub=request(sp,201,"POST",{"title":"Kiểm tra API "+suffix},member)
    one=sp+f"/{sub['id']}"
    request(tp2+f"/subtasks/{sub['id']}",404,"PUT",{"title":"Wrong","done":True,"version":0},owner)
    sub=request(one,200,"PUT",{"title":sub["title"],"done":True,"version":0},member)
    request(one,409,"PUT",{"title":"Stale","done":False,"version":0},member)
    summary=request(pp+"/organization",token=member)["tasks"][str(t["id"])]
    assert summary=={"labelIds":[lab["id"]],"total":1,"completed":1}
    assert request(tp,token=owner)["status"]==t["status"]
    assert request("/search?"+urlencode({"q":"kiem tra api "+suffix,"type":"TASK"}),token=member)["items"][0]["id"]==t["id"]
    assert any(e["field"]=="SUBTASK_DONE" and e["actorId"]==mid for e in request(tp+"/activity",token=member)["items"])
    request(one+"?version=0",409,"DELETE",token=member)
    request(one+"?version=1",204,"DELETE",token=member)
    request(link,204,"DELETE",token=member)
    request(link,204,"PUT",token=member)
    request(lp+"?version=1",204,"DELETE",token=owner)
    assert request(tp+"/organization",token=member)["labelIds"]==[]
    assert str(t["id"]) not in request(pp+"/organization",token=owner)["tasks"]

    request(pp+"/archive",200,"POST",token=owner)
    assert not request(tp+"/organization",token=member)["canEdit"]
    request(sp,409,"POST",{"title":"Archived"},owner)
    request(labels,409,"POST",body,owner)
    print("PASS checklist progress, stale updates, audit history, cascade cleanup and archived project read-only")

if __name__=="__main__":
    run()
