# MecTech PR – ระบบขอซื้อ & อนุมัติ

เว็บแอปสำหรับทีม MecTech ใช้สร้างใบขอซื้อ (PR) ส่งขออนุมัติตามวงเงิน ติดตามการสั่งซื้อ/รับของ
ใช้ได้ทั้งมือถือและคอม ฟรีทั้งหมด (Google Apps Script + Google Sheet) ข้อมูลอยู่ใน Google Drive ของเราเอง

## ทำอะไรได้บ้าง

- สร้างใบขอซื้อหลายรายการ แนบใบเสนอราคา/รูปถ่ายจากมือถือได้
- อนุมัติตามยอดเงิน: ต่ำกว่า 5,000 บาท หัวหน้าทีมอนุมัติ, ตั้งแต่ 5,000 บาท หัวหน้าทีม → ผู้จัดการ (ปรับได้ในแท็บ `Config`)
- สถานะ: ร่าง → รออนุมัติ → อนุมัติ/ไม่อนุมัติ → สั่งซื้อแล้ว → รับของแล้ว (ถูกตีกลับแก้แล้วส่งใหม่ได้)
- แจ้งเตือนทางอีเมลทุกขั้น
- หน้าแรกมีสรุป: รออนุมัติ, อนุมัติเดือนนี้, ยอดใช้จ่ายเดือนนี้, รอรับของ
- **Statement อัตโนมัติ**: ทุกครั้งที่มีการเปลี่ยนแปลง แท็บ `Statement` (1 แถวต่อ 1 รายการสินค้า) และ `Monthly Summary` ใน Google Sheet อัปเดตทันที
- **ไฟล์ Excel อัตโนมัติ**: ทุกวัน 18:00 บันทึก `.xlsx` ลงโฟลเดอร์ `MecTech PR/Excel Statements` ใน Drive (1 ไฟล์ต่อเดือน) และกดดาวน์โหลด Excel จากในแอปได้ทุกเมื่อ

## ติดตั้ง (ประมาณ 10 นาที ทำครั้งเดียว)

### วิธีที่ 1: ก็อปวางในเบราว์เซอร์ (ง่ายสุด)

1. ไปที่ [script.google.com](https://script.google.com) → **New project** ตั้งชื่อ `MecTech PR`
2. ไฟล์ `Code.gs`: ลบของเดิม แล้ววางเนื้อหาจาก [`src/Code.gs`](src/Code.gs)
3. กด **+** → **HTML** ตั้งชื่อ `Index` แล้ววางเนื้อหาจาก [`src/Index.html`](src/Index.html)
4. ⚙️ Project Settings → ติ๊ก **Show "appsscript.json" manifest file** แล้ววางเนื้อหาจาก [`src/appsscript.json`](src/appsscript.json)
5. กลับไปที่ `Code.gs` เลือกฟังก์ชัน **`setup`** แล้วกด **Run** → อนุญาตสิทธิ์ (ถ้าขึ้นว่า "Google hasn't verified this app" กด Advanced → Go to MecTech PR)
   - จะได้ Google Sheet ชื่อ `MecTech PR – Purchase Requests` ในโฟลเดอร์ `MecTech PR` ใน Drive
6. **Deploy → New deployment** → ประเภท **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone with Google account**
   - คนที่มีอีเมล @mectech-inter.com ระบบรู้ตัวตนเอง (และเพิ่มเป็นผู้ขอซื้ออัตโนมัติ) ส่วนคนที่ใช้ Gmail ต้องล็อกอินด้วยอีเมล + PIN จากแท็บ Users
   - กด Deploy แล้วก็อปลิงก์ Web app ไปแชร์ให้ทีม

### วิธีที่ 2: ใช้ clasp (สำหรับคนที่ถนัด command line)

```bash
npm install
npx clasp login
npx clasp create --type standalone --title "MecTech PR" --rootDir src   # หรือก็อป .clasp.json.example เป็น .clasp.json แล้วใส่ scriptId
npx clasp push
```
จากนั้นทำข้อ 5–6 ด้านบน ทุกครั้งที่แก้โค้ด: `npx clasp push` แล้ว Deploy → Manage deployments → Edit → New version

## เพิ่มสมาชิกทีม

เปิด Google Sheet แท็บ **`Users`** แล้วเพิ่มแถว:

| email | name | role | pin | active |
|---|---|---|---|---|
| somchai@gmail.com | สมชาย | requester | 1234 | TRUE |
| lead@gmail.com | หัวหน้าทีม | lead | 5678 | TRUE |
| manager@gmail.com | ผู้จัดการ | manager | 9012 | TRUE |
| buyer@gmail.com | ฝ่ายจัดซื้อ | purchasing | 3456 | TRUE |

- **role**: `requester` (ขอซื้อ), `lead` (หัวหน้าทีม), `manager` (ผู้จัดการ), `purchasing` (จัดซื้อ), `admin` (ทำได้ทุกอย่าง) ใส่หลาย role ได้ เช่น `lead,purchasing`
- **pin**: ใช้เข้าระบบสำหรับคนที่ใช้ Gmail ส่วนตัว (ถ้าทั้งทีมใช้ Google Workspace โดเมนเดียวกัน ระบบจำอีเมลได้เอง ไม่ต้องใช้ PIN)
- ปิดสิทธิ์ใครก็เปลี่ยน `active` เป็น `FALSE`
- ผู้ขอซื้อเห็นเฉพาะใบของตัวเอง หัวหน้าทีม/ผู้จัดการ/จัดซื้อเห็นทั้งหมด
- ไม่มีใครอนุมัติใบของตัวเองได้: หัวหน้าทีมขอซื้อ จะข้ามไปให้ผู้จัดการอนุมัติ

## ปัญหาที่เจอบ่อย

- เปิดลิงก์แล้วขึ้น "ขออภัย ไม่สามารถเปิดไฟล์ได้ในเวลานี้": เบราว์เซอร์ล็อกอิน Google หลายบัญชี และบัญชีหลักไม่ใช่บัญชีเจ้าของแอป ให้เปิดในหน้าต่างไม่ระบุตัวตน หรือใช้บัญชีบริษัทเป็นบัญชีหลัก

## ใช้บนมือถือ

เปิดลิงก์ Web app ใน Chrome (Android) หรือ Safari (iPhone) → เมนู **Add to Home Screen / เพิ่มลงหน้าจอหลัก**

## ตั้งค่า (แท็บ `Config`)

| key | ค่าเริ่มต้น | ความหมาย |
|---|---|---|
| COMPANY | MecTech | ชื่อบนหัวแอป |
| THRESHOLD | 5000 | ยอดที่ต้องให้ผู้จัดการอนุมัติเพิ่ม |
| PR_PREFIX | PR | เลขที่ใบขอซื้อ เช่น `PR-2612-0001` |
| NOTIFY_EMAIL | TRUE | ส่งอีเมลแจ้งเตือน |
| ATTACH_SHARING | link | ไฟล์แนบ: `link` ใครมีลิงก์ดูได้, `domain` เฉพาะในองค์กร, `private` เจ้าของเท่านั้น |

## โครงสร้างข้อมูลใน Google Sheet

- `Requests` – ใบขอซื้อ 1 แถวต่อ 1 ใบ (ฐานข้อมูลหลัก อย่าแก้หัวคอลัมน์)
- `Items` – รายการสินค้าในแต่ละใบ
- `Log` – ประวัติทุกการเปลี่ยนสถานะ
- `Statement` – รายงานอ่านง่าย 1 แถวต่อ 1 รายการสินค้า (สร้างใหม่อัตโนมัติ)
- `Monthly Summary` – สรุปยอดรายเดือน (สร้างใหม่อัตโนมัติ)

## พัฒนาต่อ

- `npm run check` ตรวจ syntax ก่อน push
- ข้อจำกัด: อีเมลจาก Apps Script ส่งได้ ~100 ฉบับ/วัน (Gmail ส่วนตัว) หรือ ~1,500 (Workspace)
