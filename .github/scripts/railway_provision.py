#!/usr/bin/env python3
"""Provision Railway project/service/env/domain for the WA worker via GraphQL.

Idempotent: reuses existing project/service/domain when present. Writes
project_id / env_id / service_id / health outputs for later workflow steps.
"""
import json
import os
import sys
import urllib.error
import urllib.request

TOKEN = os.environ.get("RAILWAY_TOKEN", "")
URL = "https://api.railway.com/graphql"
PROJECT_NAME = "siam-wa-worker"
SERVICE_NAME = "worker"


def gql(query, variables=None):
    body = json.dumps({"query": query, "variables": variables or {}}).encode()
    req = urllib.request.Request(
        URL,
        data=body,
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            return json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return {"http_error": e.code, "body": e.read().decode()[:2000]}


def out(key, value):
    print(f"{key}={value}")
    gh_out = os.environ.get("GITHUB_OUTPUT")
    if gh_out:
        with open(gh_out, "a") as f:
            f.write(f"{key}={value}\n")


def main():
    if not TOKEN:
        print("RAILWAY_TOKEN missing", file=sys.stderr)
        sys.exit(1)

    r = gql("query{me{name email}}")
    print("me:", json.dumps(r)[:300])

    # Find workspace/team
    ws = None
    r = gql("query{workspaces{edges{node{id name}}}}")
    print("workspaces:", json.dumps(r)[:400])
    try:
        ws = r["data"]["workspaces"]["edges"][0]["node"]["id"]
    except Exception:
        r2 = gql("query{teams{edges{node{id name}}}}")
        print("teams:", json.dumps(r2)[:400])
        try:
            ws = r2["data"]["teams"]["edges"][0]["node"]["id"]
        except Exception:
            pass

    # Find or create project
    proj = None
    r = gql("query{projects{edges{node{id name}}}}")
    print("projects:", json.dumps(r)[:600])
    for edge in r.get("data", {}).get("projects", {}).get("edges", []):
        if edge.get("node", {}).get("name") == PROJECT_NAME:
            proj = edge["node"]["id"]
            break
    if not proj:
        variables = {"i": {"name": PROJECT_NAME}}
        if ws:
            variables["i"]["teamId"] = ws
        r = gql("mutation($i: ProjectCreateInput!){projectCreate(input:$i){id}}", variables)
        print("projectCreate:", json.dumps(r)[:400])
        try:
            proj = r["data"]["projectCreate"]["id"]
        except Exception:
            print("FATAL: projectCreate failed", file=sys.stderr)
            sys.exit(2)
    out("project_id", proj)

    # Environment
    env_id = None
    r = gql(
        'query($id: String!){project(id:$id){environments{edges{node{id name}}}}}',
        {"id": proj},
    )
    print("environments:", json.dumps(r)[:600])
    edges = r.get("data", {}).get("project", {}).get("environments", {}).get("edges", [])
    for edge in edges:
        if edge.get("node", {}).get("name", "").lower() in ("production", "prod"):
            env_id = edge["node"]["id"]
            break
    if not env_id and edges:
        env_id = edges[0]["node"]["id"]
    out("env_id", env_id or "")

    # Service
    svc = None
    r = gql(
        'query($id: String!){project(id:$id){services{edges{node{id name}}}}}',
        {"id": proj},
    )
    print("services:", json.dumps(r)[:600])
    for edge in r.get("data", {}).get("project", {}).get("services", {}).get("edges", []):
        if edge.get("node", {}).get("name") == SERVICE_NAME:
            svc = edge["node"]["id"]
            break
    if not svc:
        r = gql(
            "mutation($i: ServiceCreateInput!){serviceCreate(input:$i){id}}",
            {"i": {"projectId": proj, "name": SERVICE_NAME}},
        )
        print("serviceCreate:", json.dumps(r)[:400])
        try:
            svc = r["data"]["serviceCreate"]["id"]
        except Exception:
            print("FATAL: serviceCreate failed", file=sys.stderr)
            sys.exit(3)
    out("service_id", svc)

    # Variables (try known mutation spellings)
    variables_payload = {
        "SUPABASE_URL": "https://ruiybftuxfutqrzxorlg.supabase.co",
        "SUPABASE_SERVICE_ROLE_KEY": os.environ.get("SUPABASE_SERVICE_ROLE_KEY", ""),
        "PORT": "8080",
    }
    for mutation in (
        "mutation($i: VariableCollectionUpsertInput!){variableCollectionUpsert(input:$i){id}}",
        "mutation($i: VariableSetInput!){variableSet(input:$i){id}}",
        "mutation($i: VariableUpsertInput!){variableUpsert(input:$i){id}}",
    ):
        r = gql(
            mutation,
            {"i": {"projectId": proj, "environmentId": env_id, "serviceId": svc,
                    "variables": variables_payload}},
        )
        print("variables attempt:", mutation.split("(")[0], "->", json.dumps(r)[:300])
        if r.get("data") and not r.get("errors"):
            break

    # Public domain
    domain = ""
    r = gql(
        "mutation($i: ServiceDomainCreateInput!){serviceDomainCreate(input:$i){domain}}",
        {"i": {"serviceId": svc, "environmentId": env_id}},
    )
    print("serviceDomainCreate:", json.dumps(r)[:400])
    try:
        domain = r["data"]["serviceDomainCreate"]["domain"]
    except Exception:
        r2 = gql(
            "query($id: String!){service(id:$id){domains{customDomain serviceDomain{id domain}}}}",
            {"id": svc},
        )
        print("domains query:", json.dumps(r2)[:600])
        try:
            d = r2["data"]["service"]["domains"]
            domain = (d.get("customDomain") or d["serviceDomain"]["domain"])
        except Exception:
            pass
    if domain and not domain.startswith("http"):
        domain = "https://" + domain
    if domain:
        out("health", domain.rstrip("/") + "/health")
    else:
        out("health", "")
    print("RAILWAY PROVISION DONE")


if __name__ == "__main__":
    main()
