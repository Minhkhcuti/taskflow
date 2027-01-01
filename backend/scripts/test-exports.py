"""DEV only; creates accounts and data using local verification test mail."""
import csv
import io
import json
import runpy
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

helpers = runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request, account = helpers["request"], helpers["account"]
file_helpers = runpy.run_path(str(Path(__file__).with_name("test-files.py")))
raw, upload = file_helpers["raw"], file_helpers["upload"]

def csv_rows(path, token):
    body, headers = raw(path, 200, token)
    assert body.startswith(b"\xef\xbb\xbf")
    assert headers["Cache-Control"] == "no-store"
    assert "attachment" in headers["Content-Disposition"]
    return list(csv.reader(io.StringIO(body.decode("utf-8-sig"))))

def run():
    owner, oid, _ = account("Export owner")
    member, mid, email = account("Export member")
    outsider, _, _ = account("Export outsider")
    w = request("/workspaces",201,"POST",{"name":"Export QA"},owner)
    wp = f"/workspaces/{w['id']}"
    invite=request(wp+"/invitations",201,"POST",{"email":email},owner)
    request(f"/invitations/{invite['id']}/accept",200,"POST",token=member)
    visible=request(wp+"/projects",201,"POST",{"name":"Visible"},owner)
    hidden=request(wp+"/projects",201,"POST",{"name":"Private"},owner)
    pp=f"/projects/{visible['id']}"
    request(pp+"/members",201,"POST",{"userId":mid},owner)
    t=request(pp+"/tasks",201,"POST",{"title":"Tài liệu","description":'=SUM(1,2)\n"quoted"',"status":"TODO","priority":"HIGH"},owner)
    request(f"/projects/{hidden['id']}/tasks",201,"POST",{"title":"PRIVATE_HIDDEN"},owner)
    removed=request(pp+"/tasks",201,"POST",{"title":"Deleted task"},owner)
    tp=f"/tasks/{removed['id']}"
    f=upload(tp+"/attachments",owner)
    request(tp+"?version="+str(request(tp,token=owner)["version"]),204,"DELETE",token=owner)
    root=wp+"/exports"
    raw(root+"/tasks",401);raw(root+"/tasks",404,outsider)
    raw(root+"/tasks?format=pdf",400,owner)
    raw(root+f"/tasks?projectId={hidden['id']}",404,member)
    rows=csv_rows(root+"/tasks?status=TODO&priority=HIGH&q=tai%20lieu",owner)
    assert len(rows)==2 and len(rows[0])==14 and rows[1][2]=="Tài liệu"
    assert rows[1][3].startswith("'=SUM")
    assert len(csv_rows(root+"/tasks",member))==2
    assert len(csv_rows(root+"/tasks",owner))==3
    workbook,headers=raw(root+"/tasks?format=xlsx",200,owner)
    assert "spreadsheetml" in headers["Content-Type"]
    with zipfile.ZipFile(io.BytesIO(workbook)) as z:
        assert z.testzip() is None
        for name in z.namelist():
            ET.fromstring(z.read(name))
        xml=ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
        ns={"x":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        assert not xml.findall(".//x:f",ns)
        assert len(xml.findall(".//x:row",ns))==3
        assert any("=SUM(1,2)" in (e.text or "") for e in xml.findall(".//x:t",ns))
    raw(root+"/summary",403,member);raw(root+"/backup",403,member)
    raw(root+"/backup",404,outsider)
    summary=request(root+"/summary",token=owner)
    assert summary["tasks"]==2 and summary["deletedTasks"]==1 and summary["files"]==1
    for include in (False,True):
        body,headers=raw(root+"/backup?includeFiles="+str(include).lower(),200,owner)
        assert "application/zip" in headers["Content-Type"]
        with zipfile.ZipFile(io.BytesIO(body)) as z:
            assert z.testzip() is None
            manifest=json.loads(z.read("manifest.json"))
            assert manifest["attachmentsIncluded"]==include
            tasks=json.loads(z.read("data/tasks.json"))
            assert {x["title"] for x in tasks}=={"Tài liệu","PRIVATE_HIDDEN","Deleted task"}
            assert "data/users.json" not in z.namelist() and "data/auth_sessions.json" not in z.namelist()
            attachment=json.loads(z.read("data/attachments.json"))[0]
            assert attachment["id"]==f["id"] and "content" not in attachment
            assert (f"attachments/{f['id']}.bin" in z.namelist())==include
            if include:assert z.read(f"attachments/{f['id']}.bin")==b"TaskFlow test file"
    print("PASS CSV, OOXML, filter, formula defense, permission scope, backup manifest and attachment bytes")

if __name__=="__main__":
    run()
