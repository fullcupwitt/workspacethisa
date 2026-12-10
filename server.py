import os,json,hmac,sqlite3,urllib.request
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
ROOT=Path(__file__).resolve().parent
TOKEN=os.environ.get('WORKSPACE_TOKEN','')
DB=Path(os.environ.get('WORKSPACE_DB',str(Path.home()/'.workspace-v5.sqlite')))
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw): super().__init__(*a,directory=str(ROOT),**kw)
 def reply(self,code,data):
  b=json.dumps(data,ensure_ascii=False).encode();self.send_response(code);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
 def auth(self):
  if TOKEN and hmac.compare_digest(self.headers.get('Authorization',''), 'Bearer '+TOKEN):return True
  self.reply(401,{'error':'Token ไม่ถูกต้อง'});return False
 def do_GET(self):
  if self.path=='/api/sync':
   if not self.auth():return
   with sqlite3.connect(DB) as c:r=c.execute('select rev,state from workspace where id=1').fetchone()
   self.reply(200,{'rev':r[0] if r else 0,'state':json.loads(r[1]) if r else None});return
  if self.path.split('?')[0] not in ['/', '/index.html','/sw.js','/manifest.json','/icon.png','/icon-512.png']:self.send_error(404);return
  super().do_GET()
 def do_POST(self):
  if not self.auth():return
  try:
   n=int(self.headers.get('Content-Length','0'))
   if not 0<n<=64*1024*1024: self.reply(413,{'error':'ข้อมูลเกิน 64 MB หรือว่าง'});return
   data=json.loads(self.rfile.read(n))
   if self.path=='/api/sync':
    state=data['state'];rev=data['rev']
    if not isinstance(state,dict) or state.get('version')!=5 or not isinstance(state.get('projects'),list):raise ValueError()
    with sqlite3.connect(DB) as c:
     c.execute('BEGIN IMMEDIATE');r=c.execute('select rev from workspace where id=1').fetchone();current=r[0] if r else 0
     if rev!=current:self.reply(409,{'error':'ข้อมูลเซิร์ฟเวอร์เปลี่ยนแล้ว สำรองข้อมูลก่อนดาวน์โหลดเวอร์ชันล่าสุด'});return
     c.execute('insert or replace into workspace values (1,?,?)',(current+1,json.dumps(state,ensure_ascii=False)))
    self.reply(200,{'rev':current+1});return
   if self.path=='/api/ai':
    key=os.environ.get('OPENAI_API_KEY');model=os.environ.get('OPENAI_MODEL')
    if not key or not model:self.reply(503,{'error':'ยังไม่ได้ตั้งค่า OPENAI_API_KEY และ OPENAI_MODEL'});return
    goal=data['goal']
    if not isinstance(goal,str) or not 0<len(goal)<=4000:raise ValueError()
    body={'model':model,'messages':[{'role':'system','content':'สร้างแผนงานภาษาไทย 5-12 ขั้นตอนที่ปฏิบัติได้ ตอบ JSON object ที่มี tasks เป็น array ของ strings เท่านั้น'},{'role':'user','content':goal}],'response_format':{'type':'json_object'}}
    req=urllib.request.Request('https://api.openai.com/v1/chat/completions',data=json.dumps(body).encode(),headers={'Authorization':'Bearer '+key,'Content-Type':'application/json'})
    try:
     with urllib.request.urlopen(req,timeout=60) as r:result=json.load(r)
     tasks=json.loads(result['choices'][0]['message']['content'])['tasks'];self.reply(200,{'tasks':[t for t in tasks if isinstance(t,str)][:20]})
    except Exception:self.reply(502,{'error':'AI API ไม่สำเร็จ ตรวจสอบโมเดล คีย์ และโควตา'})
    return
   self.reply(404,{'error':'ไม่พบ API'})
  except (ValueError,KeyError,TypeError):self.reply(400,{'error':'ข้อมูลไม่ถูกต้อง'})
if __name__=='__main__':
 if len(TOKEN)<24:raise SystemExit('Set WORKSPACE_TOKEN to a random secret of at least 24 characters')
 DB.parent.mkdir(parents=True,exist_ok=True)
 with sqlite3.connect(DB) as c:c.execute('create table if not exists workspace(id integer primary key, rev integer, state text)')
 ThreadingHTTPServer((os.environ.get('HOST','127.0.0.1'),int(os.environ.get('PORT','8000'))),Handler).serve_forever()
