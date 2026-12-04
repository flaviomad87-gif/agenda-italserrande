# Iter71: /api/clients/mappa filter + /api/clients/{id}/geocode (Nominatim cache/miss) + auth/ownership
import os
import time
import uuid
from datetime import datetime, timedelta, timezone

import pytest
import requests

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
KEY = os.environ["REACT_APP_FIREBASE_API_KEY"]
FB = "https://identitytoolkit.googleapis.com/v1/accounts"
PWD = "TestPassword123!"


def _signup():
    email = f"testuser+iter71{int(time.time())}{uuid.uuid4().hex[:6]}@italserrande.test"
    r = requests.post(f"{FB}:signUp?key={KEY}", json={"email": email, "password": PWD, "returnSecureToken": True}, timeout=15)
    if r.status_code != 200:
        pytest.skip(f"signUp failed {r.text[:200]}")
    s = requests.Session()
    s.headers.update({"Authorization": "Bearer " + r.json()["idToken"]})
    s.fb_token = r.json()["idToken"]
    return s


@pytest.fixture(scope="module")
def s():
    ss = _signup()
    ss.created = []
    yield ss
    for cid in ss.created:
        ss.delete(f"{BASE}/clients/{cid}")
    requests.post(f"{FB}:delete?key={KEY}", json={"idToken": ss.fb_token}, timeout=15)


@pytest.fixture(scope="module")
def other():
    ss = _signup()
    yield ss
    requests.post(f"{FB}:delete?key={KEY}", json={"idToken": ss.fb_token}, timeout=15)


TODAY = datetime.now(timezone.utc).date()
D = lambda n: (TODAY + timedelta(days=n)).isoformat()  # noqa: E731


def mk(s, **kw):
    body = {"name": "TEST_I71 " + uuid.uuid4().hex[:5], "date": D(3)}
    body.update(kw)
    r = s.post(BASE + "/clients", json=body)
    assert r.status_code == 200, r.text
    s.created.append(r.json()["id"])
    return r.json()


@pytest.fixture(scope="module")
def data(s):
    return {
        "future": mk(s, address="Via Tuscolana 500", phone="3331112222", date=D(5)),
        "today": mk(s, address="Viale Marconi 50", date=D(0)),
        "past": mk(s, address="Via Tuscolana 500", date=D(-10)),
        "past_pending": mk(s, address="Viale Marconi 50", date=D(-30), pending=True),
        "awaiting": mk(s, address="Via Tuscolana 500", date=D(-30), pending=True, awaiting_materials=True),
        "noaddr": mk(s, address="", date=D(4)),
        "done": mk(s, address="Viale Marconi 50", date=D(6), status="lavoro_eseguito"),
        "bad": mk(s, address="Xyzzzq qwerty 99999", date=D(7)),
    }


# Auth
def test_auth_required():
    assert requests.get(BASE + "/clients/mappa", timeout=15).status_code in (401, 403)
    assert requests.post(f"{BASE}/clients/{uuid.uuid4()}/geocode", timeout=15).status_code in (401, 403)


# Map filter
def test_mappa_filter(s, data):
    r = s.get(BASE + "/clients/mappa")
    assert r.status_code == 200
    ids = {c["id"] for c in r.json()}
    for k in ("future", "today", "past_pending", "awaiting", "bad"):
        assert data[k]["id"] in ids, k
    for k in ("past", "noaddr", "done"):
        assert data[k]["id"] not in ids, k
    row = next(c for c in r.json() if c["id"] == data["future"]["id"])
    assert row["phone"] == "3331112222" and row["address"] == "Via Tuscolana 500" and "_id" not in row


# Geocode found + cached
def test_geocode_found_and_cache(s, data):
    cid = data["future"]["id"]
    r = s.post(f"{BASE}/clients/{cid}/geocode")
    assert r.status_code == 200, r.text
    g = r.json()["geo"]
    assert g and 41.6 < g["lat"] < 42.2 and 12.2 < g["lng"] < 12.8 and g["q"] == "Via Tuscolana 500, Roma"
    t = time.time()
    r2 = s.post(f"{BASE}/clients/{cid}/geocode")
    assert r2.json()["geo"] == g and time.time() - t < 1.0
    row = next(c for c in s.get(BASE + "/clients/mappa").json() if c["id"] == cid)
    assert row["geo"]["lat"] == g["lat"]


# Geocode miss saved, then instant
def test_geocode_miss(s, data):
    cid = data["bad"]["id"]
    r = s.post(f"{BASE}/clients/{cid}/geocode")
    assert r.status_code == 200 and r.json()["geo"] is None
    row = next(c for c in s.get(BASE + "/clients/mappa").json() if c["id"] == cid)
    assert row["geo"].get("miss") is True and row["geo"]["q"] == "Xyzzzq qwerty 99999, Roma"
    t = time.time()
    r2 = s.post(f"{BASE}/clients/{cid}/geocode")
    assert r2.json()["geo"] is None and time.time() - t < 1.0


# Address change triggers new lookup
def test_address_change_regeocode(s, data):
    c = data["bad"]
    u = s.put(f"{BASE}/clients/{c['id']}", json={"name": c["name"], "date": c["date"], "address": "Viale Marconi 50"})
    assert u.status_code == 200
    g = s.post(f"{BASE}/clients/{c['id']}/geocode").json()["geo"]
    assert g and g["q"] == "Viale Marconi 50, Roma"


# Ownership
def test_other_user_404(s, other, data):
    cid = data["future"]["id"]
    assert other.post(f"{BASE}/clients/{cid}/geocode").status_code == 404
    assert other.put(f"{BASE}/clients/{cid}/geo", json={"lat": 1, "lng": 2, "q": "x"}).status_code == 404
    assert cid not in {c["id"] for c in other.get(BASE + "/clients/mappa").json()}
    assert s.post(f"{BASE}/clients/{uuid.uuid4()}/geocode").status_code == 404


# Manual geo set
def test_set_geo(s, data):
    cid = data["today"]["id"]
    assert s.put(f"{BASE}/clients/{cid}/geo", json={"lat": 41.85, "lng": 12.47, "q": "Viale Marconi 50, Roma"}).json() == {"ok": True}
    row = next(c for c in s.get(BASE + "/clients/mappa").json() if c["id"] == cid)
    assert row["geo"] == {"lat": 41.85, "lng": 12.47, "q": "Viale Marconi 50, Roma"}
    assert s.put(f"{BASE}/clients/{cid}/geo", json={"lat": "x"}).status_code == 422
