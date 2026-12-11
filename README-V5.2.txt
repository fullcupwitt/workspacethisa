MY WORKSPACE V5.2 — CLOUD SYNC EDITION
=====================================
อัปเดตจาก V5.1 Professional UI โดยใช้ IndexedDB ชื่อ my-workspace-local / data / workspace เดิม (schema 5)

ก่อนอัปเดต
1. เปิด V5.1 บนอุปกรณ์ทุกเครื่องและสำรองข้อมูล JSON เก็บแยกชื่อไฟล์แต่ละเครื่อง
2. ปิดแท็บ V5.1 อื่น ๆ ให้เหลือเพียงแท็บเดียวต่อเครื่อง ป้องกันการบันทึกจากแท็บเก่า
3. นำ index.html, sw.js, cloud-sync.js ไปไว้ในโฟลเดอร์เว็บไซต์เดิม (ระดับเดียวกัน)
4. คง manifest.json, icon.png, icon-512.png, fonts/ ทั้งสามไฟล์ และ server.py เดิมไว้
5. Commit / Push ไป GitHub Pages เดิม เปิดเว็บใหม่ ตรวจสอบ V5.2 โดยไม่ล้าง Site Data
   SQL และ README ไม่จำเป็นต้องเผยแพร่บน GitHub Pages; SQL ต้องรันใน Supabase เท่านั้น

ตั้งค่า Supabase (ครั้งเดียว)
1. สมัครหรือเข้าสู่ระบบ https://supabase.com/dashboard แล้วสร้าง Project ใหม่
2. เปิด SQL Editor > New query นำเนื้อหาทั้งหมดของ supabase-setup.sql ไปวาง แล้วกด Run
3. Authentication > Users > Add user > Create new user: สร้างบัญชีอีเมล/รหัสผ่านส่วนตัว
   ยืนยันอีเมลให้เรียบร้อย (เลือก auto-confirm หากมีตัวเลือกและเป็นบัญชีของคุณเอง)
   ถ้าใช้ส่วนตัวแนะนำปิดการสมัครสาธารณะใน Authentication settings หลังสร้างบัญชี
4. หา Project URL ใน Connect หรือ Project Settings และ Publishable key ใน API Keys
   URL รูปแบบ https://<project-ref>.supabase.co; key เริ่ม sb_publishable_
   ห้ามใช้ secret key หรือ service_role key และห้ามเผยแพร่รหัสผ่านหรือ access/refresh token
5. ใน My Workspace V5.2 กด ซิงก์ข้อมูล / จุด Cloud บนแถบหัวเว็บ
   กรอก URL, Publishable key, อีเมล, รหัสผ่าน แล้วกดเข้าสู่ระบบ

เชื่อมข้อมูลครั้งแรก (สำคัญ)
- เครื่องที่มีข้อมูลหลัก: สำรอง JSON แล้วเลือก ใช้ข้อมูลในเครื่องเป็นหลัก เพื่อสร้างข้อมูล Cloud
- เครื่องอื่น: สำรอง JSON ของเครื่องนั้นก่อน แล้วเข้าสู่ระบบด้วยบัญชีเดียวกัน เลือก ใช้ข้อมูล Cloud เป็นหลัก
- หากมีข้อมูลที่ต่างกันและต้องเก็บทั้งสองชุด อย่าเลือกแทนที่จนกว่าจะสำรองและรวมข้อมูลด้วยตนเอง
- จากนั้นปิดหน้าตั้งค่า Cloud และใช้งานตามปกติ

การทำงาน
- บันทึกลง IndexedDB ก่อน ซิงก์หลังหยุดแก้ไขประมาณ 1.6 วินาที (เมื่อไม่ได้เปิดหน้าต่างแก้ไขหรือโฟกัสช่องพิมพ์)
- ตรวจ Cloud ทุก 15 วินาทีเมื่อแอปเปิดอยู่และมองเห็นหน้าเว็บ และตรวจเมื่อกลับมาออนไลน์/เปิดกลับมา
- หากทั้งสองเครื่องแก้พร้อมกัน ตรวจ revision และ hash ของ snapshot แล้วหยุดซิงก์; สำรอง JSON ทั้งสองฝั่งและเลือกข้อมูลหลัก
- ไม่รองรับการรวมข้อมูลรายงาน/รายฟิลด์อัตโนมัติ หรือซิงก์ขณะปิดแอป/เบื้องหลังบน iPhone
- ข้อมูลรวมที่ส่งต่อครั้งจำกัด 12 MiB (รวมไฟล์แนบที่เป็น Base64); ถ้าเกินยังทำงาน Local ได้ แต่ Cloud ไม่อัปเดต
- ใช้บัญชีเดียวกันทุกอุปกรณ์; RLS จำกัดแต่ละบัญชีให้เห็นเฉพาะแถวของตนเอง
- session tokens เก็บใน localStorage; ใช้บนอุปกรณ์ส่วนตัวเท่านั้น; ออกจากระบบหยุด Cloud แต่ข้อมูล Local ไม่ถูกลบ
- ใช้ Safari โดยตรงหรือ PWA หน้าจอโฮมบน iPhone ไม่ใช้ Messenger in-app browser สำหรับการเก็บข้อมูลระยะยาว
- ข้อมูลไม่ได้เข้ารหัสแบบ end-to-end; Supabase เก็บ snapshot และไม่ใช่ระบบประวัติหลายเวอร์ชัน สำรอง JSON เป็นประจำ
- ระบบ AI ออนไลน์เดิมยังต้องใช้ server.py/API แยกต่างหาก (มีเมนูการตั้งค่าเซิร์ฟเวอร์เดิม)

ผลทดสอบ
ตรวจ JavaScript syntax และจำลอง API/ฐานข้อมูลใน Node: initial choice, push/pull, auto push/pull,
conflict detection และ offline status ผ่าน การเปิด browser navigation ถูกบล็อก จึงยังไม่ได้ทดสอบ
Supabase จริง, SQL จริง, Service Worker offline จริง หรือ iPhone จริง ต้องทดสอบหลังตั้งค่า

ทดสอบหลังติดตั้ง: สร้างงานทดสอบบน PC, ตรวจ Cloud ซิงก์แล้ว, เปิด iPhone ตรวจงานปรากฏ,
แก้ไขงานบน iPhone แล้วตรวจ PC, เปิด airplane mode แก้ไขงานและกลับออนไลน์,
ทดสอบแก้ต่างกันสองเครื่องโดยใช้ข้อมูลทดสอบ และตรวจว่าหยุดซิงก์ไม่ทับข้อมูลโดยพลการ


Calendar update: replace index.html and sw.js; existing cloud-sync.js, Supabase settings, database and fonts remain unchanged. Back up JSON first, keep the same site URL, and reload after service worker updates. Native date picker appearance varies by browser.
