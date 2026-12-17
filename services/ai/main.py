import base64,io,re
from fastapi import FastAPI,HTTPException
from pydantic import BaseModel,Field
from PIL import Image
import imagehash
app=FastAPI(title="SpotlessRent AI screening",version="0.1.0")
known=set()
rules=[(r"pay\s+(now|immediately|quickly)","urgent_payment",.35),(r"before\s+(viewing|inspection|seeing)","pre_viewing_payment",.45),(r"mobile\s*money|\bmomo\b","momo_reference",.20),(r"personal\s+account|my\s+own\s+number","personal_account",.25),(r"first\s+to\s+pay|limited\s+time","coercive_urgency",.15)]
class Message(BaseModel): text:str=Field(min_length=1,max_length=5000)
class ImagePayload(BaseModel): image_base64:str=Field(min_length=20,max_length=8000000)
@app.get("/health")
def health(): return {"status":"healthy"}
@app.post("/analyze/message")
def analyze_message(x:Message):
 hits=[{"signal":name,"weight":weight} for pattern,name,weight in rules if re.search(pattern,x.text.lower())]
 score=min(1,sum(h["weight"] for h in hits))
 return {"flagged":score>=.35,"score":round(score,3),"severity":"high" if score>=.65 else "medium" if score>=.35 else "low","signals":[h["signal"] for h in hits],"explanation":"Potentially suspicious payment or pressure language detected." if hits else "No configured phrase pattern detected.","disclaimer":"Advisory only; false positives and false negatives are possible."}
@app.post("/analyze/image")
def analyze_image(x:ImagePayload):
 try:
  raw=x.image_base64.split(",",1)[-1];img=Image.open(io.BytesIO(base64.b64decode(raw,validate=True))).convert("RGB");value=str(imagehash.phash(img))
 except Exception as exc: raise HTTPException(400,"Invalid image") from exc
 current=imagehash.hex_to_hash(value);matches=[old for old in known if current-imagehash.hex_to_hash(old)<=6];known.add(value)
 return {"perceptual_hash":value,"possible_duplicates":matches,"flagged":bool(matches),"disclaimer":"Prototype in-memory hashes only; persist hashes and require human review before production."}
