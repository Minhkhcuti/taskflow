"""DEV only: creates test accounts and projects. Requires verification test mail."""
import io
import json
import runpy
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

helpers=runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request,account=helpers["request"],helpers["account"]
raw,upload=(lambda h:(h["raw"],h["upload"]))(runpy.run_path(str(Path(__file__).with_name("test-files.py"))))

def run():
    owner,_,_=account("Document owner")
    member,uid,email=account("Document editor")
    outsider,_,_=account("Document outsider")
    w=request("/workspaces",201,"POST",{"name":"Document QA"},owner)
    wp=f"/workspaces/{w['id']}"
    inv=request(wp+"/invitations",201,"POST",{"email":email},owner)
    request(f"/invitations/{inv['id']}/accept",200,"POST",token=member)
    p=request(wp+"/projects",201,"POST",{"name":"Document studio"},owner)
    pp=f"/projects/{p['id']}"
    path=pp+"/documents"
    request(path,401)
    request(path,404,token=outsider)
    request(path,404,token=member)
    request(pp+"/members",201,"POST",{"userId":uid},owner)
    request(path,400,"POST",{"title":"XSS","content":"<script>alert(1)</script>"},member)
    request(path,400,"POST",{"title":"XXE","content":"<!DOCTYPE x [<!ENTITY x SYSTEM 'file:///etc/passwd'>]><p>&x;</p>"},member)
    d=request(path,201,"POST",{"title":"Biên bản","content":"<p onclick='bad()' style='position:fixed;text-align:center'><b>Xin chào</b></p>"},member)
    assert d["content"]=='<p style="text-align:center"><b>Xin chào</b></p>'
    dp=f"{path}/{d['id']}"
    assert len(request(path,token=owner))==1 and "content" not in request(path,token=owner)[0]
    request(dp,404,token=outsider)
    body={"title":"Kế hoạch","content":"<h2>Xin chào Việt Nam</h2><p><b>Nội dung</b></p>","version":d["version"]}
    current=request(dp,200,"PUT",body,owner)
    request(dp,409,"PUT",body,member)
    assert request(dp,token=member)["content"]==body["content"]
    request(dp+"/history",404,token=outsider)
    request(dp+"/history/1",404,token=outsider)
    request(dp+"/presence",404,"POST",{},outsider)
    request(dp+"/presence?typing=true",200,"POST",{},member)
    room=request(dp+"/presence",200,"POST",{},owner)
    assert any(peer["id"]==uid and peer["typing"] for peer in room["peers"])
    assert [v["action"] for v in request(dp+"/history",token=member)]==["BOTH","CREATE"]
    assert request(dp+"/history/1",token=member)["content"]==d["content"]
    archive={"version":current["version"],"archived":True}
    request(dp+"/archive",403,"PUT",archive,member)
    archived=request(dp+"/archive",200,"PUT",archive,owner)
    request(dp,409,"PUT",{**body,"version":archived["version"]},member)
    restored=request(dp+"/archive",200,"PUT",{"version":archived["version"],"archived":False},owner)
    assert not restored["archived"]
    raw(dp+"/word",404,outsider)
    word,headers=raw(dp+"/word",200,member)
    assert "wordprocessingml" in headers["Content-Type"]
    with zipfile.ZipFile(io.BytesIO(word)) as z:
        assert not z.testzip()
        for name in z.namelist():ET.fromstring(z.read(name))
        assert "Xin chào Việt Nam" in z.read("word/document.xml").decode()
    task=request(pp+"/tasks",201,"POST",{"title":"Word source"},owner)
    tp=f"/tasks/{task['id']}/attachments"
    file=upload(tp,owner,"source.docx",word,mime="application/vnd.openxmlformats-officedocument.wordprocessingml.document")
    preview=tp+f"/{file['id']}/preview"
    request(preview,404,token=outsider)
    assert "Xin chào Việt Nam" in request(preview,token=member)["text"]
    backup,_=raw(wp+"/exports/backup",200,owner)
    with zipfile.ZipFile(io.BytesIO(backup)) as z:
        documents=json.loads(z.read("data/project_documents.json"))
        assert len(documents)==1 and documents[0]["title"]=="Kế hoạch"
    events=request(pp+"/activity",token=owner)["items"]
    assert any(e["field"]=="DOCUMENT_CREATED" for e in events)
    assert any(e["field"]=="DOCUMENT_RESTORED" for e in events)
    print("PASS project isolation, safe markup, version conflict, archive/restore, DOCX, preview and backup")

if __name__=="__main__":run()
