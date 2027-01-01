"""DEV only: use a disposable database and configured local mail test service."""
import runpy
from pathlib import Path
from uuid import uuid4

helpers=runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request, account=helpers["request"],helpers["account"]

def run():
    owner,oid,_=account("Custom owner")
    member,mid,email=account("Custom member")
    outsider,_,_=account("Custom outsider")
    w=request("/workspaces",201,"POST",{"name":"Custom "+uuid4().hex[:8]},owner)
    wp=f"/workspaces/{w['id']}"
    inv=request(wp+"/invitations",201,"POST",{"email":email},owner)
    request(f"/invitations/{inv['id']}/accept",200,"POST",token=member)
    p=request(wp+"/projects",201,"POST",{"name":"Source","description":"Outline"},owner)
    p2=request(wp+"/projects",201,"POST",{"name":"Other"},owner)
    pp=f"/projects/{p['id']}"; pp2=f"/projects/{p2['id']}"
    request(pp+"/members",201,"POST",{"userId":mid},owner)
    t=request(pp+"/tasks",201,"POST",{"title":"QA","assigneeId":mid,"priority":"HIGH","dueDate":"2027-03-01"},owner)
    t2=request(pp+"/tasks",201,"POST",{"title":"Owner only","assigneeId":oid},owner)
    tp=f"/tasks/{t['id']}"; tp2=f"/tasks/{t2['id']}"
    fp=pp+"/custom-fields"; tv=tp+"/custom-fields"
    body={"name":"Điểm","kind":"NUMBER","options":[]}
    request(fp,401)
    request(fp,404,token=outsider)
    request(fp,403,"POST",body,member)
    f=request(fp,201,"POST",body,owner)
    request(fp,409,"POST",{**body,"name":"diem"},owner)
    request(fp,400,"POST",{"name":"Bad","kind":"SELECT","options":["A","a"]},owner)
    foreign=request(pp2+"/custom-fields",201,"POST",{"name":"Other","kind":"TEXT"},owner)
    request(tv+f"/{foreign['id']}",404,"PUT",{"value":"X","version":0},owner)
    uri=tv+f"/{f['id']}"
    request(tp2+f"/custom-fields/{f['id']}",403,"PUT",{"value":"2","version":0},member)
    request(uri,400,"PUT",{"value":"oops","version":0},member)
    val=request(uri,200,"PUT",{"value":"2.50","version":0},member)
    assert val["value"]=="2.5" and val["version"]==1
    request(uri,409,"PUT",{"value":"3","version":0},member)
    assert request(tv,token=member)["values"][0]==val
    val=request(uri,200,"PUT",{"value":None,"version":1},member)
    assert val["value"] is None and val["version"]==2
    for kind,good,bad in [("TEXT","Hello",None),("DATE","2027-01-01","2027-02-30"),("SELECT","A","X"),("CHECKBOX","false","maybe")]:
        field=request(fp,201,"POST",{"name":kind,"kind":kind,"options":["A","B"] if kind=="SELECT" else []},owner)
        endpoint=tv+f"/{field['id']}"
        if bad: request(endpoint,400,"PUT",{"value":bad,"version":0},member)
        assert request(endpoint,200,"PUT",{"value":good,"version":0},member)["value"]==good
    f2=request(fp+f"/{f['id']}",200,"PUT",{"name":"Score","version":0},owner)
    request(fp+f"/{f['id']}?version=0",409,"DELETE",token=owner)
    label=request(pp+"/labels",201,"POST",{"name":"QA","color":"BLUE"},owner)
    request(tp+f"/labels/{label['id']}",204,"PUT",token=member)
    sub=request(tp+"/subtasks",201,"POST",{"title":"Checklist"},member)
    request(tp+f"/subtasks/{sub['id']}",200,"PUT",{"title":"Checklist","done":True,"version":0},member)
    templates=wp+"/project-templates"
    request(templates,403,token=member)
    request(templates,404,token=outsider)
    request(pp+"/project-templates",403,"POST",{"name":"Reusable"},member)
    tpl=request(pp+"/project-templates",201,"POST",{"name":"Reusable"},owner)
    assert tpl["taskCount"]==2 and tpl["fieldCount"]==5 and tpl["labelCount"]==1
    request(pp+"/project-templates",409,"POST",{"name":"reusable"},owner)
    inst=templates+f"/{tpl['id']}/instantiate"
    request(inst,403,"POST",{"name":"No"},member)
    other=request("/workspaces",201,"POST",{"name":"Other space"},owner)
    request(f"/workspaces/{other['id']}/project-templates/{tpl['id']}/instantiate",404,"POST",{"name":"No"},owner)
    clone=request(inst,201,"POST",{"name":"Clone"},owner)
    cp=f"/projects/{clone['id']}"
    fields=request(cp+"/custom-fields",token=owner)["fields"]
    assert len(fields)==5 and all(x["id"]!=f["id"] for x in fields)
    tasks=request(cp+"/tasks",token=owner)["items"]
    assert len(tasks)==2 and all(x["status"]=="TODO" and x["assigneeId"] is None and x["dueDate"] is None for x in tasks)
    newtask=next(x for x in tasks if x["title"]=="QA")
    assert not request(f"/tasks/{newtask['id']}/custom-fields",token=owner)["values"]
    org=request(f"/tasks/{newtask['id']}/organization",token=owner)
    assert len(org["labelIds"])==1 and not org["subtasks"][0]["done"]
    request(templates+f"/{tpl['id']}",204,"DELETE",token=owner)
    request(inst,404,"POST",{"name":"Gone"},owner)
    assert len(request(cp+"/tasks",token=owner)["items"])==2
    request(fp+f"/{f['id']}?version={f2['version']}",204,"DELETE",token=owner)
    assert f["id"] not in [x["fieldId"] for x in request(tv,token=owner)["values"]]
    request(pp+"/archive",200,"POST",token=owner)
    request(fp,409,"POST",body,owner)
    assert not request(tv,token=member)["canEdit"]
    print("PASS typed fields, versions, permissions, template cloning and isolation")

if __name__=="__main__":
    run()
