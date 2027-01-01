"""DEV test only: creates accounts and projects; requires local Mailpit test inbox."""
import runpy
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode

helpers=runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request,account=helpers["request"],helpers["account"]
files=runpy.run_path(str(Path(__file__).with_name("test-files.py")))
upload=files["upload"]
def feed(path,token,**kwargs):
    return request(path+"/activity"+("?" + urlencode(kwargs) if kwargs else ""),token=token)
def events(path,token,**kwargs):
    return feed(path,token,**kwargs)["items"]

def run():
    owner,oid,oe=account("Activity owner")
    member,mid,me=account("Activity member")
    outsider,xid,xe=account("Activity outsider")
    w=request("/workspaces",201,"POST",{"name":"Activity QA"},owner)
    wp=f"/workspaces/{w['id']}"
    request(wp+"/activity",401)
    request(wp+"/activity",404,token=outsider)
    assert any(e["category"]=="WORKSPACE" and e["action"]=="CREATED" and e["actorId"]==oid for e in events(wp,owner))
    i=request(wp+"/invitations",201,"POST",{"email":me},owner)
    request(f"/invitations/{i['id']}/accept",200,"POST",token=member)
    p=request(wp+"/projects",201,"POST",{"name":"Visible project"},owner)
    hidden=request(wp+"/projects",201,"POST",{"name":"Private project"},owner)
    pp=f"/projects/{p['id']}"
    private=f"/projects/{hidden['id']}"
    request(pp+"/members",201,"POST",{"userId":mid},owner)
    request(private+"/activity",404,token=member)
    request(pp+"/activity",404,token=outsider)
    ws=events(wp,owner)
    assert any(e["category"]=="INVITATION" and e["action"]=="RESOLVED" and e["actorId"]==mid for e in ws)
    memberws=events(wp,member)
    assert memberws and all(e["projectId"]==p["id"] for e in memberws)
    assert not any(e["category"]=="INVITATION" for e in memberws)
    request(wp+"/activity?size=51",400,token=owner)
    request(wp+"/activity?category=INVALID",400,token=owner)
    request(wp+"/activity?from=2027-01-02&to=2027-01-01",400,token=owner)
    print("PASS creation, invitation actors and workspace/project visibility")

    t=request(pp+"/tasks",201,"POST",{"title":"Audit first","status":"TODO","assigneeId":mid},owner)
    tp=f"/tasks/{t['id']}"
    assert events(tp,member)[0]["action"]=="CREATED"
    request(tp+"/activity",404,token=outsider)
    t=request(tp,200,"PUT",{"version":t["version"],"title":"Audit renamed","description":"PRIVATE_DESCRIPTION_BODY_123","status":"IN_PROGRESS","priority":"HIGH","startDate":"2027-01-01","dueDate":"2027-01-08"},owner)
    after=events(tp,member)
    for field in ["TITLE","DESCRIPTION","STATUS","PRIORITY","START_DATE","DUE_DATE"]:
        assert any(e["field"]==field and e["actorId"]==oid for e in after),field
    status=next(e for e in after if e["field"]=="STATUS")
    assert status["oldValue"]=="TODO" and status["newValue"]=="IN_PROGRESS"
    assert "PRIVATE_DESCRIPTION_BODY_123" not in json.dumps(after)
    n=len(after)
    request(tp+"/status",409,"PATCH",{"version":0,"status":"DONE"},member)
    assert len(events(tp,member))==n
    request(tp+"/status",200,"PATCH",{"version":t["version"],"status":"IN_PROGRESS"},member)
    assert len(events(tp,member))==n
    t=request(tp,token=owner)
    t=request(tp+"/assignee",200,"PUT",{"version":t["version"],"assigneeId":None},owner)
    assignee=next(e for e in events(tp,owner) if e["field"]=="ASSIGNEE")
    assert assignee["oldValue"]=="Activity member" and assignee["newValue"] is None
    print("PASS typed before/after changes, no description body, rollback and no-op suppression")

    c=request(tp+"/comments",201,"POST",{"content":"PRIVATE_COMMENT_BODY_456"},member)
    cp=tp+f"/comments/{c['id']}"
    request(cp,200,"PUT",{"content":"PRIVATE_EDIT_BODY_789"},member)
    request(cp,204,"DELETE",token=owner)
    fp=tp+"/attachments"
    f=upload(fp,owner,"check.txt",b"PRIVATE_FILE_BODY")
    request(fp+f"/{f['id']}",204,"DELETE",token=owner)
    comments=events(tp,owner,category="COMMENT")
    assert {e["action"] for e in comments}=={"ADDED","UPDATED","DELETED"}
    assert any(e["actorId"]==mid and e["action"]=="UPDATED" for e in comments)
    assert "PRIVATE_" not in json.dumps(events(tp,owner))
    assert {e["action"] for e in events(tp,owner,category="FILE")}=={"ADDED","REMOVED"}
    other=request(pp+"/tasks",201,"POST",{"title":"Audit second","status":"IN_PROGRESS"},owner)
    b=request(pp+"/board",token=owner)
    t=request(tp,token=owner)
    request(pp+"/board/move",200,"POST",{"taskId":t["id"],"version":t["version"],"boardRevision":b["revision"],"targetStatus":"IN_PROGRESS","targetIndex":1},owner)
    assert events(tp,owner)[0]["action"]=="REORDERED"
    assert not any(e["action"]=="REORDERED" for e in events(f"/tasks/{other['id']}",owner))
    print("PASS comment, file, board ordering, actor and private data exclusion")

    first=feed(pp,owner,size=2)
    second=feed(pp,owner,size=2,beforeId=first["nextBeforeId"])
    assert len(first["items"])==2 and second["items"][0]["id"]<first["items"][-1]["id"]
    assert all(e["category"]=="COMMENT" for e in events(pp,owner,category="COMMENT"))
    assert events(pp,owner,q="check.txt")
    assert not events(pp,owner,q="NO_MATCH_9876")
    # Resolve the expected Vietnam day from each recorded timestamp, not the machine zone.
    vietnam=timezone(timedelta(hours=7))
    for e in first["items"]:
        day=datetime.fromisoformat(e["createdAt"].replace("Z","+00:00")).astimezone(vietnam).date()
        assert any(r["id"]==e["id"] for r in events(pp,owner,**{"from":day.isoformat(),"to":day.isoformat()}))
        previous=(day-timedelta(days=1)).isoformat()
        following=(day+timedelta(days=1)).isoformat()
        assert all(r["id"]!=e["id"] for r in events(pp,owner,**{"from":previous,"to":previous}))
        assert all(r["id"]!=e["id"] for r in events(pp,owner,**{"from":following,"to":following}))
    assert events(pp,owner,**{"from":"2000-01-01","to":"2000-01-02"})==[]
    # Revision changes cause existing collaboration client to invalidate activity paths.
    before=request("/collaboration/watch",token=member)
    t=request(tp,token=owner)
    request(tp+"?version="+str(t["version"]),204,"DELETE",token=owner)
    after=request("/collaboration/watch",token=member)
    assert before["dataRevision"]!=after["dataRevision"]
    deleted=next(e for e in events(pp,member) if e["taskId"]==t["id"] and e["action"]=="DELETED" and e["category"]=="TASK")
    assert deleted["taskAvailable"] is False
    request(tp+"/activity",404,token=member)
    request(pp+"/archive",200,"POST",token=owner)
    assert events(pp,member)[0]["newValue"]=="ARCHIVED"
    request(pp+"/restore",200,"POST",token=owner)
    request(pp+f"/members/{mid}",204,"DELETE",token=owner)
    request(pp+"/activity",404,token=member)
    assert events(wp,member)==[]
    assert any(e["category"]=="MEMBER" and e["action"]=="REMOVED" for e in events(pp,owner))
    print("PASS cursor/filter/search, deletion history, archive, live revision and access revocation")

if __name__=="__main__":run()
