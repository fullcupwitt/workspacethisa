My Workspace V5.3.1 — Smart Sync Edition

สำรอง JSON ทุกเครื่องก่อนอัปเดต ปิดแท็บอื่น แล้วแทนที่ index.html, sw.js, drive-sync.js, cloud-sync.js ใน repository เดิม คง fonts, icons, manifest และฐานข้อมูลเดิมไว้ ไม่ต้องตั้ง Google Cloud หรือ Supabase ใหม่
กด Sync จะเปิดผู้ให้บริการที่เคยเลือกโดยตรง เปลี่ยนได้ที่ Settings หรือในหน้าซิงก์ เลือกครั้งแรกเท่านั้น
Google Drive แสดงบัญชีที่เชื่อมต่อจริง เวลาซิงก์ล่าสุดของบัญชีนี้ (บันทึกเมื่อซิงก์สำเร็จหลังอัปเดต) และเปิดปิด Auto Sync ได้ ค่าเริ่มต้นเปิด
เมื่อ token หมดอายุหรือเปิดแอปใหม่ต้องเชื่อมต่อ Google ใหม่ ไม่มี background sync เมื่อปิดแอป ไม่รวมข้อมูลขัดแย้งอัตโนมัติ จำกัด 12 MB ต่อ snapshot
ห้าม Clear Site Data. เปิด URL เดิมและรีเฟรชเมื่อ deploy เสร็จ. SQL เดิมไม่ต้องรันซ้ำ.
