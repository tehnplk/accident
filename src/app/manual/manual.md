# คู่มือส่งข้อมูลอุบัติเหตุทางถนน 7 วันอันตราย เทศกาลปีใหม่ 2570

**กรุณาส่งทุก 1 ชม.**

แต่ละรอบ ให้รัน SQL กับ HOSxP แล้วส่งผลลัพธ์ทุกแถวเข้า endpoint ด้านล่าง แถวละ 1 request ส่งซ้ำได้ ระบบจะเขียนทับรายเดิม (`hoscode` + `cid` + `visit_date` ตรงกัน)

## 1. Endpoint

### ส่งข้อมูลผู้ป่วย

```text
POST https://accident.plkhealth.go.th/api/patient
Content-Type: application/json; charset=utf-8
Authorization: Bearer <token>
```

`<token>` ขอจาก สสจ.พิษณุโลก ห้ามเผยแพร่

ตัวอย่าง payload (ข้อมูลสมมติ ห้ามส่งเข้าระบบจริง)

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

- ห้ามว่าง: `hoscode` `cid` `patient_name` `visit_date` `visit_time` `source` ฟิลด์อื่นที่ไม่มีข้อมูลให้ส่ง `null`
- `hoscode` `cid` `hn` `vn` ต้องเป็น string และ `visit_date` ต้องเป็นปี ค.ศ.

| ผลตอบกลับ | ความหมาย | ต้องทำ |
|---|---|---|
| `201` | บันทึกแล้ว | ส่งแถวถัดไป |
| `400` `500` | ข้อมูลไม่ถูกต้อง หรือระบบขัดข้อง | บันทึก log แล้วส่งแถวถัดไป |
| `401` | token ผิดหรือหมดอายุ | หยุด แล้วติดต่อ สสจ.พิษณุโลก |

### แจ้งจำนวนที่ส่งสำเร็จ

ส่ง 1 ครั้งหลังจบแต่ละรอบ ไม่ต้องใช้ token ถ้าไม่มีผู้ป่วยให้ส่ง `0`

```text
POST https://accident.plkhealth.go.th/api/sync-log
Content-Type: application/json; charset=utf-8
```

```json
{ "hoscode": "00000", "hosname": "โรงพยาบาลตัวอย่าง", "num_pt_case": 12 }
```

## 2. SQL สำหรับ MySQL

ชื่อคอลัมน์ตรงกับ payload แล้ว [ดาวน์โหลดไฟล์](https://accident.plkhealth.go.th/manual/hosxp-mysql.sql)

```sql
{{hosxp-mysql.sql}}
```

## 3. SQL สำหรับ PostgreSQL

ชื่อคอลัมน์ตรงกับ payload แล้ว [ดาวน์โหลดไฟล์](https://accident.plkhealth.go.th/manual/hosxp-postgres.sql)

```sql
{{hosxp-postgres.sql}}
```
