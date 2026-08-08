# Phase 4 — เวอร์ชันใช้งานจริง

เกมการศึกษา “ตะลุยโลกอาหารหลัก 5 หมู่” แบบ Multiplayer Online

## รวมความสามารถจาก Phase 1–3
- Node.js + Express + Socket.IO
- Room Code + QR Code
- Presenter Mode
- Player Mode
- กระดาน 3D Cartoon
- ลูกเต๋าและ Animation
- คะแนน Real-time
- คลังคำถาม 320 ข้อ
- นำเข้าคำถามจาก Excel
- การ์ดโบนัส
- ภารกิจสุขภาพ

## เพิ่มใน Phase 4
- Teacher Dashboard
- ดูจำนวนทีม/ออนไลน์/จำนวนครั้งทอย/ตอบถูกแบบ Real-time
- ปรับคะแนนทีม +1/-1 จาก Dashboard
- พักเกม/เล่นต่อ
- Export คะแนนเป็น Excel
- Excel มีชีต “คะแนน” และ “สรุป”
- หน้าสรุปผู้ชนะและอันดับ
- Responsive สำหรับมือถือ/แท็บเล็ต
- รองรับ 2–30 ทีม
- `render.yaml` สำหรับ Render Free Web Service
- `/api/health` สำหรับ Health Check

## URL หลัก
เมื่อรันในเครื่อง:

- `/` หน้าหลัก
- `/presenter.html` หน้าครู/จอโปรเจ็กเตอร์
- `/player.html` หน้านักเรียน
- `/dashboard.html` Dashboard ครู
- `/questions.html` จัดการคำถาม
- `/winner.html?room=ROOMCODE` สรุปผู้ชนะ

## รันบนเครื่อง
ต้องมี Node.js 20+

```bash
npm install
npm start
```

จากนั้นเปิด:
`http://localhost:3000`

## Deploy บน Render Free

โปรเจกต์มี `render.yaml` อยู่ที่ root แล้ว

1. สร้าง GitHub repository
2. อัปโหลดไฟล์ทั้งหมดในโฟลเดอร์นี้
3. เข้า Render Dashboard
4. เลือก `New` > `Blueprint`
5. เชื่อม GitHub repository
6. Render จะอ่าน `render.yaml`
7. กด Apply / Deploy
8. เมื่อ Deploy สำเร็จ Render จะสร้าง URL ประมาณ:
   `https://food-game-phase4.onrender.com`

URL จริงขึ้นกับชื่อ service ที่ว่างในบัญชี Render

## ข้อจำกัดของ Render Free
- Free Web Service อาจ spin down หลังไม่มี HTTP/WebSocket traffic 15 นาที
- เมื่อมีผู้ใช้ใหม่เข้ามา service จะ spin up อีกครั้ง
- filesystem เป็น ephemeral
- Room และคะแนนเก็บใน RAM ดังนั้นเมื่อ instance restart ห้องปัจจุบันจะหาย
- คำถามที่อัปโหลดระหว่าง runtime อาจหายหลัง restart/redeploy

สำหรับการใช้งานถาวร ควรเพิ่ม PostgreSQL/Key Value ในรุ่นถัดไป

## Export คะแนน
ตัวอย่าง endpoint:
`/api/room/ABC123/export.xlsx`

ไฟล์ Excel มี:
- อันดับ
- ชื่อทีม
- คะแนน
- ตำแหน่ง
- จำนวนครั้งทอย
- ตอบถูก/ผิด
- จำนวนการ์ดโบนัส
- จำนวนภารกิจ
- สถานะออนไลน์

## หมายเหตุด้านการใช้งานจริง
แนะนำให้ครูเปิด Presenter ก่อนเริ่มคาบ เพื่อให้ Render Free ตื่นจาก sleep ก่อนนักเรียนสแกน QR
