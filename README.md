# งานของฉัน — UNIQTEK (เฟส 3)

แอปติดตามงาน Asana บนมือถือ ติดตั้งได้เหมือนแอปจริง เปิดเต็มจอ มีไอคอนโลโก้ของคุณ

## สิ่งที่ทำได้
- ดูงานที่มอบหมายให้คุณ: เลยกำหนด / ครบกำหนดใน 14 และ 30 วัน / ไม่มีวันกำหนด / ปิดแล้วใน 14 วัน
- ติ๊กเพื่อปิดงานใน Asana และเอาติ๊กออกเพื่อเปิดงานใหม่ (แอปเขียนลง Asana เฉพาะตอนคุณกดติ๊กเท่านั้น)
- สรุปตามโปรเจกต์ แตะชื่องานเพื่อเปิดในแอป Asana
- ตัวละครคุโระขยับตอนกำลังโหลด
- **แท็บทีม (เฟส 2):** โฟลเดอร์ Operation_Project Solution 26 — กราฟแต่ละโฟลเดอร์ (แตะเพื่อดูรายละเอียด) โปรเจกต์ย่อย และงานค้าง อ่านอย่างเดียว
- **แท็บสถานี (เฟส 2):** บันทึกสถานีและสถานะในเครื่องนี้ ใช้คู่กับ datasphere มีปุ่มสำรอง/นำเข้าไฟล์ .json
- **แท็บ OneDrive (เฟส 3):** เปิดโฟลเดอร์ Main Department › Operation › operation 2026 ในแอป ค้นหาโฟลเดอร์งานตามเลข ID Work แตะไฟล์เพื่อเปิดในตัวอ่านของ Microsoft · โปรเจกต์ในแท็บงานของฉันมีลิงก์ไปโฟลเดอร์งานให้อัตโนมัติ
  - ใช้ได้หลัง IT ลงทะเบียนแอปใน Microsoft Entra ID แล้วส่ง Client ID + Tenant ID มา → ใส่ใน ⚙ หัวข้อ OneDrive → กด "ล็อกอิน Microsoft"
  - Redirect URI ที่ IT ต้องตั้ง: `https://gouper962004-wq.github.io/my-work/` (ประเภท Single-page application)

## วิธีขึ้น GitHub Pages (ฟรี) — ทำบนคอมจะง่ายที่สุด
1. เข้า github.com → ปุ่ม **New** (สร้าง repository ใหม่)
   - Repository name: `uniqtek-app`
   - เลือก **Public** แล้วกด **Create repository**
2. ในหน้า repository ที่ว่างอยู่ กดลิงก์ **uploading an existing file**
3. แตกไฟล์ zip แล้วลาก **ทุกไฟล์และโฟลเดอร์ข้างใน** (index.html, app.js, app.css, sw.js, manifest.webmanifest, .nojekyll, โฟลเดอร์ img และ icons) ไปวาง → กด **Commit changes**
   - ถ้า .nojekyll ไม่ขึ้นตอนลาก ไม่เป็นไร แอปยังทำงานได้
4. ไปที่ **Settings → Pages**
   - Source: **Deploy from a branch**
   - Branch: **main** / **(root)** → **Save**
5. รอ 1–2 นาที ลิงก์แอปจะเป็น `https://<ชื่อผู้ใช้ GitHub>.github.io/uniqtek-app/`

โค้ดใน repository ไม่มี token หรือข้อมูลงานใด ๆ จึงเปิดเป็น Public ได้

## สร้าง token ของ Asana
Asana → รูปโปรไฟล์ → **Settings** → **Apps** → **Developer apps** / **Manage developer apps** → **Create new token** → คัดลอกไว้
- token มีสิทธิ์เท่ากับบัญชีของคุณ อย่าส่งให้ใครหรือวางในแชต
- ถ้ามือถือหาย ให้ลบ token นี้ใน Asana แล้วสร้างใหม่

## ติดตั้งบนมือถือ
**Android (Chrome):** เปิดลิงก์แอป → เมนู ⋮ → **ติดตั้งแอป** (หรือ "เพิ่มลงในหน้าจอหลัก") → เปิดแอป → แตะ ⚙ → วาง token → **บันทึกและเชื่อมต่อ**

**iPhone (Safari):** เปิดลิงก์แอป → ปุ่มแชร์ → **เพิ่มไปยังหน้าจอโฮม** → เปิดแอป → แตะ ⚙ → วาง token

## อัปเดตแอปทีหลัง
อัปโหลดไฟล์ใหม่ทับใน repository เดิม (Add file → Upload files) แล้วปิด-เปิดแอปบนมือถือ 1–2 ครั้ง
