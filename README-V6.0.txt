My Workspace V6.0 — Supabase Cloud Edition

1. ก่อนอัปเดต: ซิงก์ Google Drive ให้เสร็จทุกเครื่อง แล้วสำรอง JSON ของเครื่องหลักและเครื่องอื่น ๆ ตรวจสอบข้อมูลล่าสุดให้ครบ
2. เปิด https://supabase.com/dashboard สร้าง Project (Free ถ้าเหมาะสม) และเก็บรหัสฐานข้อมูลไว้ส่วนตัว
3. SQL Editor > New query > วางเนื้อหา supabase-setup.sql > Run (สร้างตาราง snapshot พร้อม RLS และ revision guard)
4. Authentication > Users > Add user > Create user ตั้งอีเมลและรหัสผ่านเฉพาะแอป ยืนยันอีเมลตามหน้าจอ ปิด public signup หากใช้ส่วนตัว
5. Settings > API Keys (หรือ Connect): คัดลอก Project URL และ Publishable key sb_publishable_... เท่านั้น ห้ามใช้ secret/service_role/database password ในเว็บ
6. อัปโหลด index.html, sw.js, cloud-sync.js, drive-sync.js แทนที่ไฟล์เดิมที่ GitHub Pages คง manifest, icons, fonts และไฟล์อื่นทั้งหมด
7. เปิดเว็บใหม่ ตรวจ V6.0 บนเครื่องหลัก กด ซิงก์ > ตั้งค่า / เปลี่ยนผู้ให้บริการ Cloud > Supabase URL และ Publishable key กรอกไว้แล้ว ตรวจสอบค่า แล้วกรอก email, password ในแอปเอง
8. ตรวจสถานะ เลือกข้อมูลหลักครั้งแรก หาก Supabase ว่างและข้อมูลเครื่องหลักครบ ให้ใช้ข้อมูลในเครื่องเป็นหลัก แล้วยืนยัน ตรวจว่าซิงก์สำเร็จ
9. เครื่องอื่นสำรอง JSON ก่อน เปลี่ยนผู้ให้บริการเป็น Supabase และเข้าสู่ระบบบัญชีเดียวกัน เลือกใช้ข้อมูล Cloud เป็นหลักหลังตรวจว่า Cloud มีข้อมูลที่ถูกต้อง
10. ทดสอบเพิ่มงานทั้งสองทิศทาง ปิด/เปิดแอปใหม่ และทดสอบออฟไลน์แล้วกลับออนไลน์

Existing provider choice is preserved until explicitly changed. New installs default to Supabase. Google Drive data is not deleted. Do not edit on multiple devices simultaneously during migration. Sync uses full snapshots with revision conflict detection, not automatic merging or WebSocket realtime. Limit 12 MB per snapshot; polling 15 seconds while app is open and eligible. Session tokens are stored in localStorage; browser data deletion, revocation or auth policy can require re-login. Use trusted devices only. Free project can be paused by provider. No live Supabase or iPhone tests performed. Keep periodic JSON backups.
