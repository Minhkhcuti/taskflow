"""Workspace smoke checks: run against a DEV database only (creates test accounts/workspace)."""
from mailpit_helper import request_code
import json
import os
import urllib.error
import urllib.request
import uuid

BASE = os.environ.get("TASKFLOW_API", "http://127.0.0.1:8080/api/v1")

def request(path, expected=200, method="GET", body=None, token=None):
    headers = {"X-TaskFlow-CSRF": "1"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if body is not None:
        headers["Content-Type"] = "application/json"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        result = urllib.request.urlopen(req, timeout=20)
    except urllib.error.HTTPError as error:
        result = error
    with result:
        raw = result.read()
        assert result.status == expected, (method, path, result.status, expected, raw[:500])
        return json.loads(raw) if raw else None

def account(name):
    email = uuid.uuid4().hex + "@example.com"
    password = "Testing!" + uuid.uuid4().hex
    request("/auth/register", 201, "POST", {"fullName": name, "email": email, "password": password, "code": request_code(email, BASE)})
    auth = request("/auth/login", 200, "POST", {"email": email, "password": password})
    token = auth["accessToken"]
    return token, request("/users/me", token=token)["id"]

def run():
    owner, owner_id = account("Workspace test owner")
    outsider, outsider_id = account("Workspace test outsider")
    root = "/workspaces"
    request(root, 401)
    assert request(root, token=owner) == []
    request(root, 400, "POST", {"name": " "}, owner)
    request(root, 400, "POST", {"name": "x" * 101}, owner)
    w = request(root, 201, "POST", {"name": "  TaskFlow QA  ", "description": "Test"}, owner)
    assert w["name"] == "TaskFlow QA" and w["myRole"] == "OWNER" and w["status"] == "ACTIVE"
    assert w["createdBy"] == owner_id
    path = root + "/" + str(w["id"])
    assert request(root, token=owner)[0]["id"] == w["id"]
    assert request(path, token=owner)["myRole"] == "OWNER"
    assert request(path + "/members", token=owner)[0]["userId"] == owner_id
    assert request(root, token=outsider) == []
    for method, suffix, body in [
        ("GET", "", None), ("GET", "/members", None),
        ("PUT", "", {"name": "Denied"}), ("POST", "/archive", None),
        ("POST", "/restore", None), ("POST", "/transfer-ownership", {"userId": outsider_id})
    ]:
        request(path + suffix, 404, method, body, outsider)
    print("PASS create, validation, owner membership, list and resource isolation")

    request(path + "/transfer-ownership", 400, "POST", {"userId": owner_id}, owner)
    request(path + "/transfer-ownership", 404, "POST", {"userId": outsider_id}, owner)
    assert request(path, token=owner)["myRole"] == "OWNER"
    revised = request(path, 200, "PUT", {"name": "Renamed workspace"}, owner)
    assert revised["name"] == "Renamed workspace" and revised["description"] is None
    archived = request(path + "/archive", 200, "POST", token=owner)
    assert archived["status"] == "ARCHIVED"
    assert request(root, token=owner)[0]["status"] == "ARCHIVED"
    request(path, 409, "PUT", {"name": "Forbidden"}, owner)
    request(path + "/archive", 409, "POST", token=owner)
    request(path + "/transfer-ownership", 409, "POST", {"userId": outsider_id}, owner)
    restored = request(path + "/restore", 200, "POST", token=owner)
    assert restored["status"] == "ACTIVE"
    request(path + "/restore", 409, "POST", token=owner)
    print("PASS update, invalid transfer, archive/read-only/restore")
    print("Test data retained in the development database; workspace ID:", w["id"])

if __name__ == "__main__":
    run()
