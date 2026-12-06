# Iter74 UI setup/teardown: Firebase user + TEST_ quotes for modern quote style UI. Usage: python iter74_setup.py setup|teardown
import json
import os
import sys
import time
import uuid

import requests

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
KEY = os.environ["REACT_APP_FIREBASE_API_KEY"]
FB = "https://identitytoolkit.googleapis.com/v1/accounts"
F = "/tmp/iter74_user.json"

if sys.argv[1] == "setup":
    email = f"testuser+iter74ui{int(time.time())}{uuid.uuid4().hex[:4]}@italserrande.test"
    r = requests.post(f"{FB}:signUp?key={KEY}", json={"email": email, "password": "TestPassword123!", "returnSecureToken": True}).json()
    h = {"Authorization": "Bearer " + r["idToken"]}
    a = requests.post(BASE + "/quotes", headers=h, json={
        "clientName": "TEST_I74 Rossi", "clientAddress": "Via Roma 1", "subject": "Fornitura serranda", "date": "2026-12-10",
        "lineItems": [{"description": "Serranda avvolgibile zincata\nmisure 300x250\nmotore incluso", "amount": 2450, "vatRate": 22},
                      {"description": "Smaltimento vecchia serranda", "amount": 290, "vatRate": 22}]}).json()
    long = "Descrizione molto lunga della lavorazione con materiali certificati, posa in opera e collaudo finale " * 2
    items = [{"description": f"Riga {i+1} TEST\n{long}\nSeconda riga dettagli {i+1}\nTerza riga {i+1}\nQuarta riga {i+1}", "amount": 100 + i, "vatRate": 22 if i % 2 else 10} for i in range(15)]
    b = requests.post(BASE + "/quotes", headers=h, json={"clientName": "TEST_I74 Multi", "subject": "Molte righe", "lineItems": items,
                                                         "extra": {"validita": "30", "garanzia": "2 anni", "chiusura": {"tipo": "Porta sezionale"}}}).json()
    json.dump({"email": email, "ids": [a["id"], b["id"]]}, open(F, "w"))
    print(email, a["id"], a["number"], b["id"], b["number"])
else:
    d = json.load(open(F))
    r = requests.post(f"{FB}:signInWithPassword?key={KEY}", json={"email": d["email"], "password": "TestPassword123!", "returnSecureToken": True}).json()
    h = {"Authorization": "Bearer " + r["idToken"]}
    for q in requests.get(BASE + "/quotes", headers=h).json():
        print(q["id"], requests.delete(f"{BASE}/quotes/{q['id']}", headers=h).status_code)
    print("fb delete", requests.post(f"{FB}:delete?key={KEY}", json={"idToken": r["idToken"]}).status_code)
