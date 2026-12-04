# Iter73 UI setup/teardown: creates Firebase user + TEST_ jobs for map UI. Usage: python iter73_setup.py setup|teardown
import json
import os
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone

import requests
from zoneinfo import ZoneInfo

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
KEY = os.environ["REACT_APP_FIREBASE_API_KEY"]
FB = "https://identitytoolkit.googleapis.com/v1/accounts"
F = "/tmp/iter73_user.json"
T = datetime.now(ZoneInfo('Europe/Rome')).date()
D = lambda n: (T + timedelta(days=n)).isoformat()  # noqa: E731

if sys.argv[1] == "setup":
    email = f"testuser+iter73ui{int(time.time())}{uuid.uuid4().hex[:4]}@italserrande.test"
    r = requests.post(f"{FB}:signUp?key={KEY}", json={"email": email, "password": "TestPassword123!", "returnSecureToken": True}).json()
    h = {"Authorization": "Bearer " + r["idToken"]}
    ids = []
    for body in [
        {"name": "TEST_I73 Rossi", "address": "Via Tuscolana 500", "phone": "3331112222", "date": D(-20), "pending": True},
        {"name": "TEST_I73 Bianchi", "address": "Viale Marconi 50", "date": D(3)},
        {"name": "TEST_I73 Vecchio", "address": "Via Tuscolana 500", "date": D(-10)},
        {"name": "TEST_I73 Attesa", "address": "Viale Marconi 50", "date": D(-5), "pending": True, "awaiting_materials": True},
        {"name": "TEST_I73 Sbagliato", "address": "Xyzzzq qwerty 99999", "date": D(4)},
        {"name": "TEST_I73 Rete", "address": "Via Ostiense 100", "date": D(5)},
        {"name": "TEST_I73 Flaminia", "address": "Via Flaminia 300", "date": D(-3), "pending": True},
    ]:
        ids.append(requests.post(BASE + "/clients", json=body, headers=h).json()["id"])
    json.dump({"email": email, "ids": ids}, open(F, "w"))
    print(email, ids)
else:
    d = json.load(open(F))
    r = requests.post(f"{FB}:signInWithPassword?key={KEY}", json={"email": d["email"], "password": "TestPassword123!", "returnSecureToken": True}).json()
    h = {"Authorization": "Bearer " + r["idToken"]}
    for cid in d["ids"]:
        print(cid, requests.delete(f"{BASE}/clients/{cid}", headers=h).status_code)
    left = [c["name"] for c in requests.get(BASE + "/clients/mappa", headers=h).json()]
    print("left on map:", left)
    print("fb delete", requests.post(f"{FB}:delete?key={KEY}", json={"idToken": r["idToken"]}).status_code)
