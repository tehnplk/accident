# คู่มือเขียนโปรแกรมส่งข้อมูลอุบัติเหตุทุก 1 ชั่วโมง

สำหรับผู้ดูแลระบบหรือโปรแกรมเมอร์ของโรงพยาบาลในจังหวัดพิษณุโลก ใช้เขียนโปรแกรม (client) อ่านข้อมูลจาก HOSxP แล้วส่งเข้าเว็บ https://accident.plkhealth.go.th จะใช้ภาษาใดก็ได้

- อ่านแบบหน้าเว็บ: https://accident.plkhealth.go.th/manual
- อ่านแบบ Markdown สำหรับ AI: https://accident.plkhealth.go.th/manual.md

## สรุปสิ่งที่ต้องทำ

ทุก 1 ชั่วโมง โปรแกรมต้องทำ 4 ขั้นตอนนี้

1. รัน SQL กับฐานข้อมูล HOSxP
2. สร้าง token จาก `SECRET_KEY`
3. ส่งผลลัพธ์ทีละแถวไปที่ `POST /api/patient`
4. แจ้งจำนวนที่ส่งสำเร็จไปที่ `POST /api/sync-log`

สิ่งที่ต้องมีก่อนเริ่ม

- เครื่องที่เปิดตลอดเวลา ต่อ HOSxP และอินเทอร์เน็ตได้
- ผู้ใช้ฐานข้อมูล HOSxP ที่อ่านได้อย่างเดียว แนะนำให้ต่อเครื่อง slave
- `SECRET_KEY` ขอจาก สสจ.พิษณุโลก คีย์ที่ใช้ช่วงสงกรานต์ 2569 ใช้ไม่ได้แล้ว

> **`SECRET_KEY` เป็นความลับ** ผู้ที่มีคีย์จะเข้าถึงข้อมูลผู้ป่วยได้ ให้เก็บใน environment variable หรือไฟล์ที่ไม่ขึ้น GitHub ห้ามใส่ในโค้ด ห้ามโพสต์ในกลุ่มไลน์ และห้ามวางในแชทของ AI

## กติกาการส่ง

- ส่งทุก 1 ชั่วโมง ตลอด 24 ชั่วโมง
- ส่งเฉพาะผู้ที่มารับบริการตั้งแต่ 22 ธันวาคม 2569 (`2026-12-22`) และมีรหัส ICD-10 ขึ้นต้นด้วย `V` อย่างน้อย 1 รหัส
- ทุกรอบให้ส่งทุกแถวที่ได้จาก SQL รวมรายเดิม เพราะการวินิจฉัยและสถานะอาจเปลี่ยนภายหลัง
- ส่งซ้ำได้ ไม่เกิดรายการซ้ำ ระบบถือว่าเป็นรายเดิมเมื่อ `hoscode` + `cid` + `visit_date` ตรงกัน แล้วเขียนทับด้วยข้อมูลล่าสุด
- ถ้าแถวใดได้รับ `400` หรือ `500` ให้บันทึก log แล้ว**ส่งแถวถัดไปต่อ** ห้ามหยุดทั้งรอบ
- ถ้าได้รับ `401` ให้หยุดรอบนั้น เพราะคีย์ผิดและแถวอื่นจะไม่ผ่านเช่นกัน
- log ให้บันทึก `vn` กับข้อความ error เท่านั้น ห้ามบันทึกชื่อหรือเลขบัตรประชาชน

## SQL สำหรับ HOSxP

เลือกตามชนิดฐานข้อมูลของโรงพยาบาล ชื่อคอลัมน์ที่ได้ตรงกับชื่อฟิลด์ที่ API รับ จึงแปลงแต่ละแถวเป็น JSON แล้วส่งได้ทันที

### MySQL / MariaDB

ดาวน์โหลด: https://accident.plkhealth.go.th/manual/hosxp-mysql.sql

```sql
{{hosxp-mysql.sql}}
```

### PostgreSQL

ดาวน์โหลด: https://accident.plkhealth.go.th/manual/hosxp-postgres.sql

```sql
{{hosxp-postgres.sql}}
```

ถ้า SQL แจ้งว่าไม่พบตารางหรือคอลัมน์ แปลว่า HOSxP ของโรงพยาบาลเป็นคนละรุ่น ให้ปรับเฉพาะส่วนที่ไม่พบ โดยต้องคงชื่อคอลัมน์ผลลัพธ์ไว้เหมือนเดิม

## การยืนยันตัวตน

ใช้ JWT แบบ HS256 ลงลายเซ็นด้วย `SECRET_KEY` แล้วส่งใน header

```text
Authorization: Bearer <token>
```

| ส่วนของ token | ค่า |
|---|---|
| Header | `{"alg":"HS256","typ":"JWT"}` |
| Payload | `{"scope":"patient-api","exp":<เวลาหมดอายุ>}` |

- `scope` ต้องเป็น `patient-api` เท่านั้น
- `exp` เป็น Unix time หน่วย**วินาที** แนะนำให้ตั้งเป็นเวลาปัจจุบัน + 3600
- สร้าง token ใหม่ทุกรอบ และตั้งนาฬิกาเครื่องให้ตรง

## ส่งข้อมูลผู้ป่วย

```text
POST https://accident.plkhealth.go.th/api/patient
Content-Type: application/json; charset=utf-8
Authorization: Bearer <token>
```

ส่งครั้งละ 1 ราย body เป็น JSON object ไม่ใช่ array

| ฟิลด์ | ชนิด | จำเป็น | คำอธิบาย |
|---|---|---|---|
| `hoscode` | string | ใช่ | รหัสโรงพยาบาล 5 หลัก |
| `hosname` | string | ควรมี | ชื่อโรงพยาบาล |
| `cid` | string | ใช่ | เลขบัตรประชาชน หรือเลขพาสปอร์ต |
| `patient_name` | string | ใช่ | คำนำหน้า ชื่อ นามสกุล |
| `visit_date` | string | ใช่ | `YYYY-MM-DD` ปี ค.ศ. |
| `visit_time` | string | ใช่ | `HH:MM:SS` |
| `source` | string | ใช่ | ต้องเป็น `auto` |
| `hn` | string | ควรมี | HN |
| `vn` | string | ควรมี | VN |
| `sex` | string | ควรมี | `ชาย` หรือ `หญิง` |
| `age` | number | ควรมี | อายุเป็นปี 0-150 |
| `status` | string | ควรมี | `กลับบ้าน` `รับไว้รักษา` `ส่งต่อ` หรือ `เสียชีวิต` |
| `alcohol` | number | ควรมี | `1` ดื่ม, `0` ไม่ดื่มหรือไม่มีข้อมูล |
| `triage` | string | ควรมี | ระดับความเร่งด่วน |
| `cc` | string | ควรมี | อาการสำคัญและประวัติการเจ็บป่วย |
| `pdx` | string | ควรมี | การวินิจฉัยหลัก เช่น `S910-Open wound of ankle` |
| `ext_dx` | string | ควรมี | สาเหตุภายนอก รูปแบบเดียวกับ `pdx` |
| `dx_list` | string | ควรมี | รหัสทั้งหมด คั่นด้วย ` \| ` |
| `house_no` `moo` `road` | string | ไม่ | ที่อยู่ผู้ป่วย |
| `tumbon` `amphoe` `changwat` | string | ไม่ | ชื่อตำบล อำเภอ จังหวัด |

ข้อควรระวัง

- `hoscode`, `cid`, `hn`, `vn` ต้องส่งเป็น **string** ถ้าส่งเป็นตัวเลข ระบบจะถือว่าไม่มีค่า และเลข 0 นำหน้าจะหาย
- `visit_date` ต้องเป็นปี ค.ศ. และห้ามเว้นว่าง ถ้าว่าง ระบบจะใช้วันที่ส่งแทน ทำให้ข้อมูลผิดวัน
- ฟิลด์ที่ไม่มีข้อมูลให้ส่ง `null`

ตัวอย่าง (ข้อมูลสมมติ)

```json
{
  "hoscode": "00000",
  "hosname": "โรงพยาบาลตัวอย่าง",
  "hn": "000012345",
  "cid": "1234567890121",
  "patient_name": "นายทดสอบ ระบบ",
  "vn": "691222090831",
  "visit_date": "2026-12-22",
  "visit_time": "09:08:31",
  "sex": "ชาย",
  "age": 35,
  "house_no": "1",
  "moo": "2",
  "road": null,
  "tumbon": "ในเมือง",
  "amphoe": "เมืองพิษณุโลก",
  "changwat": "พิษณุโลก",
  "cc": "cc: รถจักรยานยนต์ล้ม",
  "triage": "Urgent",
  "status": "กลับบ้าน",
  "pdx": "S910-Open wound of ankle",
  "ext_dx": "V2849-Motorcycle rider injured in noncollision transport accident",
  "dx_list": "S910 | V2849",
  "source": "auto",
  "alcohol": 0
}
```

### ผลตอบกลับ

| Status | ความหมาย | สิ่งที่โปรแกรมต้องทำ |
|---|---|---|
| `201` | บันทึกแล้ว ทั้งรายใหม่และรายเดิม | นับเป็นสำเร็จ |
| `400` | ข้อมูลไม่ครบหรือไม่ถูกต้อง ดูเหตุผลใน `message` | บันทึก log แล้วส่งแถวถัดไป |
| `401` | token ผิด หมดอายุ หรือคีย์ไม่ตรง | หยุดรอบนี้ และตรวจคีย์กับนาฬิกาเครื่อง |
| `500` | ระบบขัดข้อง หรือรูปแบบวันที่/`source` ผิด | บันทึก log แล้วส่งแถวถัดไป รอบหน้าจะส่งซ้ำเอง |
| `502` | เว็บปิดอยู่ | หยุดรอบนี้ รอรอบหน้า |

## แจ้งผลการส่ง

เมื่อส่งครบทุกแถวแล้ว ให้แจ้งจำนวนที่**สำเร็จ** 1 ครั้งต่อรอบ แม้จะไม่มีผู้ป่วยก็ให้ส่ง `0` เวลานี้จะแสดงที่ปุ่ม Sync บนหน้า Dashboard

```text
POST https://accident.plkhealth.go.th/api/sync-log
Content-Type: application/json; charset=utf-8
```

```json
{ "hoscode": "00000", "hosname": "โรงพยาบาลตัวอย่าง", "num_pt_case": 12 }
```

## ตัวอย่างโปรแกรม Python

สำหรับ HOSxP บน MySQL ติดตั้งไลบรารีก่อนด้วย `pip install pymysql` วางไฟล์ `hosxp-mysql.sql` ไว้โฟลเดอร์เดียวกัน และบันทึกโปรแกรมเป็น `send_accident.py`

```python
import base64, hashlib, hmac, json, os, sys, time
import urllib.error, urllib.request
from pathlib import Path

import pymysql

API = "https://accident.plkhealth.go.th/api"
SQL = Path(__file__).with_name("hosxp-mysql.sql").read_text(encoding="utf-8")


def b64url(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def make_token(secret):
    header = b64url(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    payload = b64url(json.dumps({"scope": "patient-api", "exp": int(time.time()) + 3600}).encode())
    signature = hmac.new(secret.encode(), f"{header}.{payload}".encode(), hashlib.sha256).digest()
    return f"{header}.{payload}.{b64url(signature)}"


def post(path, body, token=None):
    headers = {"Content-Type": "application/json; charset=utf-8"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(API + path, data=data, headers=headers, method="POST")
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.status


def main():
    connection = pymysql.connect(
        host=os.environ["DB_HOST"],
        port=int(os.environ.get("DB_PORT", "3306")),
        user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],
        database=os.environ["DB_NAME"],
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
    )
    with connection, connection.cursor() as cursor:
        cursor.execute("SELECT hospitalcode AS hoscode, hospitalname AS hosname FROM opdconfig LIMIT 1")
        hospital = cursor.fetchone()
        cursor.execute(SQL)
        rows = cursor.fetchall()

    token = make_token(os.environ["SECRET_KEY"])
    sent = 0
    for row in rows:
        try:
            post("/patient", row, token)
            sent += 1
        except urllib.error.HTTPError as error:
            print(f"vn={row['vn']} HTTP {error.code} {error.read().decode('utf-8', 'replace')[:200]}")
            if error.code in (401, 502):
                sys.exit(1)
        except OSError as error:
            print(f"vn={row['vn']} {error}")

    post("/sync-log", {**hospital, "num_pt_case": sent})
    print(f"{time.strftime('%Y-%m-%d %H:%M:%S')} sent {sent}/{len(rows)}")


if __name__ == "__main__":
    main()
```

โปรแกรมอ่านค่าจาก environment variable: `DB_HOST` `DB_PORT` `DB_USER` `DB_PASSWORD` `DB_NAME` และ `SECRET_KEY`

ถ้า HOSxP ใช้ PostgreSQL ให้ติดตั้ง `pip install psycopg2-binary` แล้วแก้ 3 จุด

1. เปลี่ยน `import pymysql` เป็น `import psycopg2, psycopg2.extras`
2. เปลี่ยนชื่อไฟล์ SQL เป็น `hosxp-postgres.sql`
3. เปลี่ยนคำสั่งเชื่อมต่อเป็น

```python
    connection = psycopg2.connect(
        host=os.environ["DB_HOST"],
        port=int(os.environ.get("DB_PORT", "5432")),
        user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],
        dbname=os.environ["DB_NAME"],
        client_encoding="UTF8",
        cursor_factory=psycopg2.extras.RealDictCursor,
    )
```

## ตั้งเวลาทุก 1 ชั่วโมง

สร้างสคริปต์ที่ตั้ง environment variable แล้วเรียกโปรแกรม จากนั้นให้ระบบปฏิบัติการเรียกสคริปต์นี้ทุกชั่วโมง ไฟล์นี้มีรหัสผ่านและคีย์ จึงต้องให้เฉพาะผู้ดูแลระบบเปิดอ่านได้

### Linux

บันทึกเป็น `/opt/accident/run.sh` แล้วรัน `chmod 700 /opt/accident/run.sh`

```bash
#!/bin/sh
export DB_HOST='192.168.0.10'
export DB_PORT='3306'
export DB_USER='readonly_user'
export DB_PASSWORD='รหัสผ่านฐานข้อมูล'
export DB_NAME='hos'
export SECRET_KEY='คีย์จาก สสจ.พิษณุโลก'
exec python3 /opt/accident/send_accident.py
```

รัน `crontab -e` แล้วเพิ่มบรรทัดนี้

```text
0 * * * * /opt/accident/run.sh >> /opt/accident/send.log 2>&1
```

### Windows

บันทึกเป็น `C:\accident\run.bat` แบบ UTF-8 ถ้ารหัสผ่านมีเครื่องหมาย `%` ให้พิมพ์เป็น `%%` และถ้าหา `python` ไม่พบ ให้ใส่ที่อยู่เต็มของ `python.exe`

```bat
@echo off
set "PYTHONUTF8=1"
set "DB_HOST=192.168.0.10"
set "DB_PORT=3306"
set "DB_USER=readonly_user"
set "DB_PASSWORD=your-db-password"
set "DB_NAME=hos"
set "SECRET_KEY=your-secret-key"
python C:\accident\send_accident.py >> C:\accident\send.log 2>&1
```

รันคำสั่งนี้ใน Command Prompt แบบ Administrator

```text
schtasks /Create /TN "AccidentSync" /SC HOURLY /MO 1 /ST 00:00 /RU SYSTEM /TR "C:\accident\run.bat"
```

## ทดสอบก่อนใช้จริง

1. **ทดสอบคีย์โดยไม่บันทึกข้อมูล:** ส่ง `{}` ไปที่ `/api/patient` พร้อม token ถ้าได้ `400` และข้อความ `Hospital code (hoscode) is required` แปลว่าคีย์ถูกต้อง ถ้าได้ `401` แปลว่าคีย์หรือ token ผิด
2. **ตรวจผล SQL:** ดูว่าจำนวนแถวใกล้เคียงกับจำนวนผู้ป่วยจริง และภาษาไทยอ่านออก
3. **ส่งจริง 1 รอบ:** ต้องได้ `201` และจำนวนของโรงพยาบาลขึ้นบนหน้า Dashboard
4. **ส่งซ้ำอีก 1 รอบ:** จำนวนบน Dashboard ต้องไม่เพิ่มเป็นสองเท่า

ห้ามส่งข้อมูลสมมติเข้าระบบจริง เพราะจะถูกนับรวมในรายงานของจังหวัด

## ปัญหาที่พบบ่อย

| อาการ | สาเหตุ | วิธีแก้ |
|---|---|---|
| `401 Unauthorized` | คีย์เก่าหรือพิมพ์ผิด, `exp` เป็นมิลลิวินาที, นาฬิกาเครื่องไม่ตรง | ขอคีย์ล่าสุด และตรวจการสร้าง token |
| `CID / Passport is required` | ไม่ได้ลงเลขบัตรใน HOSxP หรือส่ง `cid` เป็นตัวเลข | ลงเลขบัตรให้ครบ และส่งเป็น string |
| `Patient name is required` | คำนำหน้า ชื่อ หรือนามสกุลเป็นค่าว่าง | แก้ข้อมูลใน HOSxP |
| ภาษาไทยเป็น `?` หรืออ่านไม่ออก | charset ของการเชื่อมต่อฐานข้อมูลไม่ตรง | ตั้งเป็น `utf8mb4` หรือ `tis620` ตามฐานข้อมูล แล้วส่ง JSON เป็น UTF-8 |
| ส่งสำเร็จแต่ไม่ขึ้น Dashboard | `visit_date` เป็นปี พ.ศ. หรืออยู่นอกช่วง 22 ธ.ค. 2569 - 10 ม.ค. 2570 | ส่งวันที่เป็นปี ค.ศ. |
| ผู้ป่วยบางรายไม่ถูกส่ง | ยังไม่ได้ลงรหัสวินิจฉัยกลุ่ม `V` | ลงรหัสใน HOSxP แล้วรอรอบถัดไป |

## ให้ AI ช่วยเขียนโปรแกรม

คัดลอกข้อความนี้ให้ AI แล้วแก้ส่วนในวงเล็บ ห้ามวาง `SECRET_KEY` รหัสผ่าน หรือข้อมูลผู้ป่วยจริงลงไปด้วย

```text
อ่านคู่มือที่ https://accident.plkhealth.go.th/manual.md แล้วเขียนโปรแกรมส่งข้อมูลอุบัติเหตุตามคู่มือ
- ภาษา: (เช่น Python, Node.js, PHP, C#)
- ฐานข้อมูล HOSxP: (MySQL หรือ PostgreSQL)
- ระบบปฏิบัติการ: (Windows หรือ Linux)
ใช้ SQL ในคู่มือโดยไม่เปลี่ยนชื่อคอลัมน์ผลลัพธ์ อ่านค่าลับจาก environment variable
แถวที่ได้ 400 หรือ 500 ให้ข้ามไปแถวถัดไป และตั้งให้ทำงานทุก 1 ชั่วโมง
```
