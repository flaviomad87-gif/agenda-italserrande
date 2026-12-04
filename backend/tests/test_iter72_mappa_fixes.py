# Iter72: /clients/mappa Europe/Rome date + geocode network error {geo:null,error:true} without saving miss
import asyncio
import os
import sys
import time
import uuid
from datetime import datetime, timedelta
from unittest import mock
from zoneinfo import ZoneInfo

import httpx
import pytest
import requests

sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv  # noqa: E402

load_dotenv("/app/backend/.env")

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
KEY = os.environ["REACT_APP_FIREBASE_API_KEY"]
FB = "https://identitytoolkit.googleapis.com/v1/accounts"
PWD = "TestPassword123!"
ROME_TODAY = datetime.now(ZoneInfo("Europe/Rome")).date()
D = lambda n: (ROME_TODAY + timedelta(days=n)).isoformat()  # noqa: E731


@pytest.fixture(scope="module")
def s():
    email = f"testuser+iter72{int(time.time())}{uuid.uuid4().hex[:6]}@italserrande.test"
    r = requests.post(f"{FB}:signUp?key={KEY}", json={"email": email, "password": PWD, "returnSecureToken": True}, timeout=15)
    if r.status_code != 200:
        pytest.skip("signUp failed")
    ss = requests.Session()
    ss.headers.update({"Authorization": "Bearer " + r.json()["idToken"]})
    ss.uid = r.json()["localId"]
    ss.created = []
    yield ss
    for cid in ss.created:
        ss.delete(f"{BASE}/clients/{cid}")
    requests.post(f"{FB}:delete?key={KEY}", json={"idToken": r.json()["idToken"]}, timeout=15)


def mk(s, **kw):
    body = {"name": "TEST_I72 " + uuid.uuid4().hex[:5], "date": D(3)}
    body.update(kw)
    r = s.post(BASE + "/clients", json=body)
    assert r.status_code == 200, r.text
    s.created.append(r.json()["id"])
    return r.json()


# Map: Rome date boundary (today included, yesterday excluded)
def test_mappa_rome_date(s):
    t = mk(s, address="Via Appia Nuova 100", date=D(0))
    y = mk(s, address="Via Appia Nuova 100", date=D(-1))
    ids = {c["id"] for c in s.get(BASE + "/clients/mappa").json()}
    assert t["id"] in ids
    assert y["id"] not in ids


def _run_geocode(cid, uid, exc=None, status=None):
    from motor.motor_asyncio import AsyncIOMotorClient
    from routes import clients as rc

    class FakeClient:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def get(self, *a, **k):
            if exc:
                raise exc
            return httpx.Response(status, json=[], request=httpx.Request("GET", "https://x"))

    async def go():
        cl = AsyncIOMotorClient(os.environ["MONGO_URL"])
        db = cl[os.environ["DB_NAME"]]
        rc.db = db
        with mock.patch.object(rc.httpx, "AsyncClient", FakeClient):
            res = await rc.geocode_client(cid, user={"uid": uid})
        doc = await db.clients.find_one({"id": cid}, {"_id": 0, "geo": 1})
        cl.close()
        return res, doc

    rc._geo_lock = asyncio.Lock()
    return asyncio.run(go())


# Geocode: timeout -> error flag, no miss saved
def test_geocode_timeout_no_miss(s):
    c = mk(s, address="Via Casilina 200")
    res, doc = _run_geocode(c["id"], s.uid, exc=httpx.ReadTimeout("t"))
    assert res == {"geo": None, "error": True}
    assert not (doc or {}).get("geo")


# Geocode: 429 -> error flag, no miss saved
def test_geocode_429_no_miss(s):
    c = mk(s, address="Via Prenestina 300")
    res, doc = _run_geocode(c["id"], s.uid, status=429)
    assert res == {"geo": None, "error": True}
    assert not (doc or {}).get("geo")


# Geocode: real nonexistent address still saves miss (via public API)
def test_geocode_real_miss(s):
    c = mk(s, address="Xyzzzq qwerty 99999")
    r = s.post(f"{BASE}/clients/{c['id']}/geocode", timeout=30)
    assert r.status_code == 200
    assert r.json().get("geo") is None and not r.json().get("error")
    m = [x for x in s.get(BASE + "/clients/mappa").json() if x["id"] == c["id"]][0]
    assert m["geo"]["miss"] is True and "Xyzzzq" in m["geo"]["q"]
