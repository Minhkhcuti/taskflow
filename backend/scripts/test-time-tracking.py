"""DEV only. Creates accounts/workspaces; use local Mailpit and disposable database."""
import runpy
from pathlib import Path
from datetime import datetime, timedelta, timezone
from concurrent.futures import ThreadPoolExecutor
helpers=runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request,account=helpers["request"],helpers["account"]
VN=timezone(timedelta(hours=7))
def run():
    owner,oid,_=account("Time owner")
    member,mid,mail=account("Time member")
    outsider,xid,_=account("Time outsider")
    w=request("/workspaces",201,"POST",{"name":"Timesheet QA"},owner)
    wp=f"/workspaces/{w['id']}"
    inv=request(wp+"/invitations",201,"POST",{"email":mail},owner)
    request(f"/invitations/{inv['id']}/accept",200,"POST",token=member)
    p=request(wp+"/projects",201,"POST",{"name":"Time project"},owner)
    hidden=request(wp+"/projects",201,"POST",{"name":"Other project"},owner)
    pp=f"/projects/{p['id']}"
    request(pp+"/members",201,"POST",{"userId":mid},owner)
    task=request(pp+"/tasks",201,"POST",{"title":"Timer task","assigneeId":mid,"status":"TODO"},owner)
    other=request(pp+"/tasks",201,"POST",{"title":"Other task","assigneeId":mid,"status":"TODO"},owner)
    private=request(f"/projects/{hidden['id']}/tasks",201,"POST",{"title":"Private task","status":"TODO"},owner)
    tp=f"/tasks/{task['id']}"; op=f"/tasks/{other['id']}"; hp=f"/tasks/{private['id']}"
    request(tp+"/time",404,token=outsider)
    assert request(tp+"/time",token=member)["estimate"]=={"minutes":0,"version":0}
    est=request(tp+"/time-estimate",200,"PUT",{"minutes":120,"version":0},member)
    assert est=={"minutes":120,"version":1},est
    request(tp+"/time-estimate",409,"PUT",{"minutes":90,"version":0},member)
    # A fixed historical window straddles midnight in Vietnam.
    today=datetime.now(VN).date()
    midnight=datetime.combine(today-timedelta(days=1),datetime.min.time(),VN)
    start=midnight-timedelta(minutes=30);end=midnight+timedelta(minutes=30)
    body={"startedAt":start.isoformat(),"endedAt":end.isoformat(),"note":"PRIVATE_SESSION_NOTE"}
    e=request(tp+"/time-entries",201,"POST",body,member)
    request(op+"/time-entries",409,"POST",body,member)
    request(tp+f"/time-entries/{e['id']}",404,"PUT",{**body,"version":0},owner)
    assert request(tp+"/time",token=owner)["entries"][0]["note"]==""
    assert request(tp+"/time",token=member)["entries"][0]["note"]=="PRIVATE_SESSION_NOTE"
    e=request(tp+f"/time-entries/{e['id']}",200,"PUT",{**body,"note":"Edited","version":e["version"]},member)
    request(tp+f"/time-entries/{e['id']}",409,"PUT",{**body,"version":0},member)
    today_s=midnight.date().isoformat();prev=(midnight.date()-timedelta(days=1)).isoformat()
    rev=wp+f"/time-summary?from={prev}&to={today_s}"
    summary=request(rev,token=member)
    assert {d["date"]:d["seconds"] for d in summary["days"]}=={prev:1800,today_s:1800},summary
    assert summary["estimates"][0]["minutes"]==120
    sheet=request(wp+f"/timesheet?from={today_s}&to={today_s}&memberIds={mid}",token=member)
    assert len(sheet["items"])==1 and sheet["items"][0]["seconds"]==1800,sheet
    assert request(wp+f"/timesheet?from={today_s}&to={today_s}&memberIds={oid}",token=member)["items"]==[]
    request(hp+"/time-entries",201,"POST",body,owner)
    assert all(x["projectId"]==p["id"] for x in request(rev,token=member)["days"])
    request(wp+"/time-summary",404,token=outsider)
    request(wp+"/time-summary?from=2000-01-01&to=2020-01-01",400,token=owner)
    print("PASS estimates/version, overlap, private note, date clipping, filtering and scope")
    def start_timer(path):
        try:request(path+"/timer/start",204,"POST",token=member);return 204
        except AssertionError as ex:return ex.args[0][2]
    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(start_timer,[tp,op]))==[204,409]
    active=request("/time/active",token=member)["active"]
    assert active["taskId"] in [task["id"],other["id"]]
    request(f"/time/stop/{active['id']}",404,"POST",token=owner)
    request(pp+f"/members/{mid}",204,"DELETE",token=owner)
    revoked=request("/time/active",token=member)["active"]
    assert revoked["id"]==active["id"] and revoked["taskTitle"] is None and revoked["projectId"] is None
    request(f"/time/stop/{active['id']}",204,"POST",token=member)
    assert request("/time/active",token=member)["active"] is None
    assert request(rev,token=member)["days"]==[]
    # Restore membership; owner can see historical timing but not edit others' entries.
    request(pp+"/members",201,"POST",{"userId":mid},owner)
    events=request(tp+"/activity",token=owner)["items"]
    assert any(x["field"]=="TIME_ESTIMATE" for x in events)
    assert all("PRIVATE_SESSION_NOTE" not in str(x) for x in events)
    request(tp+f"/time-entries/{e['id']}?version={e['version']}",404,"DELETE",token=owner)
    request(tp+"/time-estimate",200,"PUT",{"minutes":0,"version":1},owner)
    request(tp+"/timer/start",204,"POST",token=owner)
    own=request("/time/active",token=owner)["active"]
    request(pp+"/archive",200,"POST",token=owner)
    request(tp+"/timer/start",409,"POST",token=owner)
    request(f"/time/stop/{own['id']}",204,"POST",token=owner)
    request(pp+"/restore",200,"POST",token=owner)
    assert request("/time/active",token=owner)["active"] is None
    request(tp+"/time-entries",400,"POST",{"startedAt":end.isoformat(),"endedAt":start.isoformat()},owner)
    # member was unassigned by removal; reassign so own record may be edited.
    t=request(tp,token=owner)
    request(tp+"/assignee",200,"PUT",{"assigneeId":mid,"version":t["version"]},owner)
    request(tp+f"/time-entries/{e['id']}?version={e['version']}",204,"DELETE",token=member)
    assert not any(row["id"]==e["id"] for row in request(tp+"/time",token=member)["entries"])
    print("PASS concurrent timer, restart persistence, stop after revoked/archive, ownership, audit and delete")
if __name__=="__main__":run()
