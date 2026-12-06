# Iter74: /api/quotes 'extra' field (stile moderno/classico, garanzia, chiusura, qr, firme) + backward compat
import os, time, uuid
import pytest
import requests
from dotenv import dotenv_values

env = dotenv_values("/app/frontend/.env")
BASE_URL = (os.environ.get("REACT_APP_BACKEND_URL") or env["REACT_APP_BACKEND_URL"]).rstrip("/")
KEY = env["REACT_APP_FIREBASE_API_KEY"]
API = f"{BASE_URL}/api"
DEFAULT_PAY_START = "Per l'attivazione del preventivo è richiesto il versamento di un acconto pari al 50%"

EXTRA = {
    "stile": "moderno", "validita": "30", "garanzia": "2 anni", "consegna": "15 giorni",
    "installazione": "1 giorno", "incluso": "Certificazione CE",
    "chiusura": {"tipo": "Porta sezionale", "misure": "300 x 250 cm", "azionamento": "Motorizzato 230 V", "norme": "UNI EN 13241"},
    "qr": True, "firme": True,
}


@pytest.fixture(scope="module")
def ctx():
    email = f"testuser+iter74{int(time.time())}{uuid.uuid4().hex[:6]}@italserrande.test"
    r = requests.post(f"https://identitytoolkit.googleapis.com/v1/accounts:signUp?key={KEY}",
                      json={"email": email, "password": "TestPassword123!", "returnSecureToken": True})
    if r.status_code != 200:
        pytest.skip(f"signup failed {r.text}")
    tok = r.json()["idToken"]
    h = {"Authorization": f"Bearer {tok}"}
    ids = []
    yield h, ids
    for i in ids:
        requests.delete(f"{API}/quotes/{i}", headers=h)
    requests.post(f"https://identitytoolkit.googleapis.com/v1/accounts:delete?key={KEY}", json={"idToken": tok})


# create with extra -> GET returns it
def test_create_with_extra(ctx):
    h, ids = ctx
    r = requests.post(f"{API}/quotes", headers=h, json={"clientName": "TEST_rossi", "extra": EXTRA,
                      "lineItems": [{"description": "A", "amount": 2450, "vatRate": 22}]})
    assert r.status_code == 200, r.text
    q = r.json(); ids.append(q["id"])
    assert q["extra"] == EXTRA
    g = requests.get(f"{API}/quotes/{q['id']}", headers=h).json()
    assert g["extra"] == EXTRA
    assert g["paymentTerms"].startswith(DEFAULT_PAY_START)
    assert "_id" not in g and "user_id" not in g


# create without extra -> default {}
def test_create_without_extra(ctx):
    h, ids = ctx
    r = requests.post(f"{API}/quotes", headers=h, json={"clientName": "TEST_old"})
    assert r.status_code == 200
    q = r.json(); ids.append(q["id"])
    assert q["extra"] == {}
    assert requests.get(f"{API}/quotes/{q['id']}", headers=h).status_code == 200


# PUT updates extra (full replace) and keeps other fields
def test_put_extra(ctx):
    h, ids = ctx
    q = requests.post(f"{API}/quotes", headers=h, json={"clientName": "TEST_put", "subject": "SERRANDA"}).json()
    ids.append(q["id"])
    new = {**EXTRA, "stile": "classico", "qr": False, "firme": False, "garanzia": ""}
    r = requests.put(f"{API}/quotes/{q['id']}", headers=h, json={**q, "extra": new})
    assert r.status_code == 200, r.text
    g = requests.get(f"{API}/quotes/{q['id']}", headers=h).json()
    assert g["extra"]["stile"] == "classico" and g["extra"]["qr"] is False and g["extra"]["firme"] is False
    assert g["extra"]["chiusura"]["tipo"] == "Porta sezionale"
    assert g["subject"] == "SERRANDA" and g["clientName"] == "TEST_PUT"


# PUT without extra key leaves stored extra untouched (exclude_unset)
def test_put_without_extra_preserves(ctx):
    h, ids = ctx
    q = requests.post(f"{API}/quotes", headers=h, json={"clientName": "TEST_keep", "extra": EXTRA}).json()
    ids.append(q["id"])
    r = requests.put(f"{API}/quotes/{q['id']}", headers=h, json={"notes": "nota"})
    assert r.status_code == 200
    g = requests.get(f"{API}/quotes/{q['id']}", headers=h).json()
    assert g["extra"] == EXTRA and g["notes"] == "nota"


# legacy doc without extra key (simulated via import) works
def test_import_legacy_without_extra(ctx):
    h, ids = ctx
    src = f"TEST_legacy_{uuid.uuid4().hex[:6]}"
    r = requests.post(f"{API}/quotes/import", headers=h, json={"quotes": [{"id": src, "number": "900", "clientName": "TEST_legacy"}]})
    assert r.status_code == 200 and r.json()["imported"] == 1
    lst = requests.get(f"{API}/quotes", headers=h).json()
    q = next(x for x in lst if x.get("source_id") == src)
    ids.append(q["id"])
    assert requests.get(f"{API}/quotes/{src}", headers=h).json()["id"] == q["id"]


# invalid extra type -> 422
def test_extra_invalid_type(ctx):
    h, _ = ctx
    r = requests.post(f"{API}/quotes", headers=h, json={"clientName": "TEST_bad", "extra": "nope"})
    assert r.status_code == 422
