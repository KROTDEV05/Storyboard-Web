from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json,shutil,subprocess,zipfile,re,xml.etree.ElementTree as ET
from PIL import Image,ImageOps
ROOT=Path(r'C:/Users/Administrator/.codex/visualizations/2026/11/26/01a2171c-e8f1-7262-8b3c-de2875b01442')
OUT=Path(r'C:/Users/Administrator/.codex/visualizations/2026/11/26/01a2171c-e8f1-7262-8b3c-de2875b01442/phra-nakhon-scout')/'dist'
D=ROOT/'mv-document'
V=ROOT/'davinci-mv'
F=Path(r'C:/Users/Administrator/AppData/Local/CapCut/Apps/9.8.0.4213/ffmpeg.exe')
data=json.loads((V/'manifest.json').read_text())
shots=json.loads((D/'shots.json').read_text(encoding='utf-8-sig'))
camera=json.loads((D/'camera.json').read_text(encoding='utf-8-sig'))
story=[shot for rows in shots.values() for shot in rows]
story.sort(key=lambda s:s.split()[0])
def copy(src,target):
 @__import__('functools').wraps(copy)
 def inner():shutil.copyfile(src,target)
 return inner
def render(item):
 i, row=item
 pos=min(1.5,row['frames']/30/2)
 path=OUT/'img'/f's{i+1:02}.jpg'
 subprocess.run([str(F),'-y','-hide_banner','-loglevel','error','-ss',str(pos),'-i',row['path'],'-frames:v','1','-vf','scale=768:-2','-q:v','4',str(path)],check=True)
 return path
with ThreadPoolExecutor(5) as workers:
 list(workers.map(render,enumerate(data['cut'][:38])))
for shot in story:
 key=shot.split()[0]
 path=D/'frames'/f'{key}.jpg'
 if key in ('01A','01C'):
  for candidate in (D/'revised-frames'/f'{key}.jpg',D/'google-flow'/'frames'/f'{key}.jpg'):
   if candidate.is_file():path=candidate;break
 image=ImageOps.exif_transpose(Image.open(path)).convert('RGB')
 image.thumbnail((720,405))
 image.save(OUT/'img'/f'{key}.jpg',quality=83,optimize=True)
docs=[
 ('Mueang-Nang-Fa-Reading.docx','เอกสารอ่านประกอบ','เรื่องย่อ ตัวละคร และแนวคิด'),
 ('Mueang-Nang-Fa-Storyboard-Document.docx','สตอรี่บอร์ดฉบับเอกสาร','เรื่องย่อและช็อตอ้างอิง'),
 ('Mueang-Nang-Fa-Storyboard-Slides.pptx','สตอรี่บอร์ดฉบับพรีเซนต์','ภาพและลำดับการเล่าเรื่อง'),
 ('Mueang-Nang-Fa-Storyboard-Camera.pptx','พรีเซนต์มุมกล้อง','ขนาดภาพ มุม และการเคลื่อนกล้อง'),
 ('Mueang-Nang-Fa-Storyboard-36-Shots.zip','ภาพสตอรี่บอร์ด 36 ช็อต','ไฟล์ภาพสำหรับเปิดแยก'),
 ('Mueang-Nang-Fa-Google-Flow-Kit.zip','ชุด Google Flow','รวมภาพและพรอมต์'),
 ('Google-Flow-Prompts-36-Shots.txt','พรอมต์ Google Flow','พรอมต์รายช็อตและรายละเอียดการเคลื่อนกล้อง'),
 ('Shot-Order.csv','ตารางลำดับช็อต CSV','รายการสำหรับใช้ในสเปรดชีต'),
]
for filename,*_ in docs:
 src=D/filename
 if not src.exists():src=D/'google-flow'/filename
 shutil.copyfile(src,OUT/'files'/filename)
reading=[]
ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
with zipfile.ZipFile(D/'Mueang-Nang-Fa-Reading.docx') as z:
 root=ET.fromstring(z.read('word/document.xml'))
 for p in root.findall('./w:body/w:p',ns):
  tx=''.join(n.text or '' for n in p.findall('.//w:t',ns)).strip()
  st=p.find('./w:pPr/w:pStyle',ns)
  style=st.get('{'+ns['w']+'}val','') if st is not None else ''
  if tx:reading.append([tx,style])
export=dict(times=[s['start'] for s in data['cut']],story=story,camera=camera,docs=docs,reading=reading)
(OUT/'data.js').write_text('window.PRODUCTION = '+json.dumps(export,ensure_ascii=False)+';\n',encoding='utf8')
print(len(story),len(export['times']),len(docs),len(reading),flush=True)
