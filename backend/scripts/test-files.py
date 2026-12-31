"""DEV only: creates test accounts and projects. Requires local Mailpit verification."""
import base64
import json
import runpy
import uuid
import urllib.request
import urllib.error
from pathlib import Path

helpers = runpy.run_path(str(Path(__file__).with_name("test-memberships.py")))
request, account, BASE = helpers["request"], helpers["account"], helpers["BASE"]
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP438AARAwQCgAt7gX9iz9uhAAAAABJRU5ErkJggg==")

def raw(path, expected, token=None, method="GET", filename=None, data=None, mime="application/octet-stream"):
    headers = {"X-TaskFlow-CSRF": "1"}
    if token: headers["Authorization"] = "Bearer " + token
    if filename is not None:
        boundary=uuid.uuid4().hex
        headers["Content-Type"]="multipart/form-data; boundary="+boundary
        data=(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{filename}"\r\nContent-Type: {mime}\r\n\r\n'.encode()
              + data + f'\r\n--{boundary}--\r\n'.encode())
    req=urllib.request.Request(BASE+path,data=data,headers=headers,method=method)
    try: response=urllib.request.urlopen(req,timeout=30)
    except urllib.error.HTTPError as exc: response=exc
    with response:
        content=response.read()
        assert response.status==expected,(method,path,response.status,expected,content[:400])
        return content,response.headers

def upload(path, token, filename="notes.txt", data=b"TaskFlow test file", expected=201, method="POST", mime="text/plain"):
    value,_=raw(path,expected,token,method,filename,data,mime)
    return json.loads(value) if value else None

def run():
    owner,oid,oe=account("File test owner")
    member,mid,me=account("File test editor")
    viewer,vid,ve=account("File test reader")
    outsider,xid,xe=account("File test outsider")
    w=request("/workspaces",201,"POST",{"name":"File QA"},owner)
    wp=f"/workspaces/{w['id']}"
    for token,email in [(member,me),(viewer,ve)]:
        invite=request(wp+"/invitations",201,"POST",{"email":email},owner)
        request(f"/invitations/{invite['id']}/accept",200,"POST",token=token)
    p=request(wp+"/projects",201,"POST",{"name":"Files"},owner)
    pp=f"/projects/{p['id']}"
    for uid in [mid,vid]:request(pp+"/members",201,"POST",{"userId":uid},owner)
    t=request(pp+"/tasks",201,"POST",{"title":"File task","assigneeId":mid},owner)
    tp=f"/tasks/{t['id']}"
    fp=tp+"/attachments"
    request(fp,401); request(fp,404,token=outsider)
    assert request(fp,token=viewer)["canWrite"] is False
    upload(fp,viewer,expected=403)
    upload(fp,outsider,expected=404)
    upload(fp,owner,"payload.svg",b"<svg/>",400)
    upload(fp,owner,"fake.pdf",b"<html>",400,mime="application/pdf")
    upload(fp,owner,"empty.txt",b"",400)
    upload(fp,owner,"big.txt",b"a"*(10*1024*1024+1),413)
    note=upload(fp,member,"notes.txt",b"TaskFlow test file")
    image=upload(fp,owner,"photo.png",PNG,mime="image/png")
    assert image["mediaType"]=="image/png"
    listing=request(fp,token=viewer)
    library=request(pp+"/files?q=notes",token=viewer)
    assert library["total"]==2 and library["matching"]==1 and library["items"][0]["taskId"]==t["id"]
    request(pp+"/files",404,token=outsider)
    assert len(listing["items"])==2 and listing["usedBytes"]==len(PNG)+len(b"TaskFlow test file")
    path=fp+f"/{note['id']}"
    content,headers=raw(path+"/download",200,viewer)
    assert content==b"TaskFlow test file"
    assert headers["Content-Type"]=="application/octet-stream"
    assert "attachment" in headers["Content-Disposition"]
    assert "no-store" in headers["Cache-Control"]
    raw(path+"/download",404,outsider)
    raw(path,403,viewer,"DELETE")
    other=request(pp+"/tasks",201,"POST",{"title":"Other"},owner)
    raw(f"/tasks/{other['id']}/attachments/{note['id']}/download",404,owner)
    request(pp+"/archive",200,"POST",token=owner)
    raw(path+"/download",200,member)
    upload(fp,member,expected=409)
    raw(path,409,owner,"DELETE")
    request(pp+"/restore",200,"POST",token=owner)
    raw(path,204,member,"DELETE")
    raw(path+"/download",404,owner)
    before=request("/collaboration/watch",token=viewer)
    upload(fp,owner)
    after=request("/collaboration/watch",token=viewer)
    assert before["dataRevision"]!=after["dataRevision"]
    print("PASS file upload/download, exact bytes, isolation, read-only, archive, validation and realtime")
    # Fill metadata quota with tiny files.
    for _ in range(18):upload(fp,owner)
    assert len(request(fp,token=owner)["items"])==20
    upload(fp,owner,expected=409)
    request(pp+f"/members/{vid}",204,"DELETE",token=owner)
    request(fp,404,token=viewer)
    raw(fp+f"/{image['id']}/download",404,viewer)
    current=request(tp,token=owner)
    request(tp+"?version="+str(current["version"]),204,"DELETE",token=owner)
    request(fp,404,token=owner)
    assert request(pp+"/files",token=owner)["total"]==0
    print("PASS file-count quota and revoked task access")
    ap="/users/me/avatar"
    upload(ap,owner,"fake.png",b"<svg/>",400,"PUT","image/png")
    upload(ap,owner,"big.jpg",b"a"*(2*1024*1024+1),413,"PUT","image/jpeg")
    profile=upload(ap,owner,"photo.png",PNG,200,"PUT","image/png")
    assert profile["avatarRevision"] and request("/users/me",token=owner)["avatarRevision"]==profile["avatarRevision"]
    url=f"/users/{oid}/avatar"
    body,headers=raw(url,200,owner)
    assert body[:2]==b"\xff\xd8" and headers["Content-Type"]=="image/jpeg"
    raw(url,200,member); raw(url,404,outsider); raw(url,401)
    assert next(u for u in request(wp+"/members",token=member) if u["userId"]==oid)["avatarRevision"]==profile["avatarRevision"]
    request(wp+f"/members/{mid}",204,"DELETE",token=owner)
    raw(url,404,member)
    updated=request(ap,200,"DELETE",token=owner)
    assert updated["avatarRevision"] is None
    raw(url,404,owner)
    print("PASS avatar normalization, ownership, workspace access and deletion")

if __name__=="__main__": run()
