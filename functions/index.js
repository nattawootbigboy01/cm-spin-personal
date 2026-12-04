const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp();
const db = getFirestore();
const REGION = "asia-southeast1";

// This service exchanges user-submitted invite URLs. It does not interact with
// Coin Master, accept invitations, or guarantee in-game rewards.
function requireUser(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "กรุณาเริ่มเซสชันส่วนตัวก่อน");
  return request.auth.uid;
}

function validateInviteUrl(value) {
  if (typeof value !== "string" || value.length > 2048) {
    throw new HttpsError("invalid-argument", "ลิงก์ไม่ถูกต้อง");
  }
  let url;
  try { url = new URL(value.trim()); } catch (_) {
    throw new HttpsError("invalid-argument", "รูปแบบ URL ไม่ถูกต้อง");
  }
  if (url.protocol !== "https:" || !url.hostname) {
    throw new HttpsError("invalid-argument", "รองรับเฉพาะลิงก์ HTTPS");
  }
  return url.toString();
}

exports.submitInvite = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const uid = requireUser(request);
  const url = validateInviteUrl(request.data && request.data.url);
  const ref = db.collection("invitePool").doc(uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists && snap.get("status") === "claimed") {
      throw new HttpsError("failed-precondition", "ลิงก์ก่อนหน้ายังมีผู้รับอยู่");
    }
    tx.set(ref, {
      ownerUid: uid,
      url,
      status: "available",
      createdAt: snap.exists ? (snap.get("createdAt") || FieldValue.serverTimestamp()) : FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      claimedBy: null,
      claimedAt: null,
      openedAt: null
    });
  });
  return { ok: true, status: "available", message: "เพิ่มลิงก์เข้าคิวแล้ว" };
});

exports.claimInvite = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const uid = requireUser(request);
  const pool = db.collection("invitePool");
  const candidates = await pool.where("status", "==", "available").limit(30).get();
  const candidate = candidates.docs.find((doc) => doc.id !== uid);
  if (!candidate) return { ok: false, status: "waiting", message: "ยังไม่มีลิงก์จากผู้เล่นคนอื่นในคิว" };

  let claimed = null;
  await db.runTransaction(async (tx) => {
    const fresh = await tx.get(candidate.ref);
    if (!fresh.exists || fresh.get("status") !== "available" || fresh.id === uid) return;
    tx.update(candidate.ref, {
      status: "claimed",
      claimedBy: uid,
      claimedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    claimed = { inviteId: fresh.id, url: fresh.get("url") };
  });
  if (!claimed) return { ok: false, status: "retry", message: "คิวเปลี่ยนแปลง กรุณาลองใหม่" };
  return { ok: true, status: "claimed", inviteId: claimed.inviteId, url: claimed.url,
    message: "ได้รับลิงก์แล้ว กรุณาเปิดใน Coin Master และทำขั้นตอนในเกมด้วยตนเอง" };
});

exports.markInviteOpened = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const uid = requireUser(request);
  const inviteId = request.data && request.data.inviteId;
  if (typeof inviteId !== "string" || !/^[A-Za-z0-9_-]{10,128}$/.test(inviteId)) {
    throw new HttpsError("invalid-argument", "รหัสรายการไม่ถูกต้อง");
  }
  const ref = db.collection("invitePool").doc(inviteId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get("claimedBy") !== uid || snap.get("status") !== "claimed") {
      throw new HttpsError("permission-denied", "ไม่พบรายการที่คุณได้รับ");
    }
    tx.update(ref, { status: "opened", openedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
  });
  return { ok: true, status: "opened", message: "บันทึกว่าเปิดลิงก์แล้ว ไม่ได้ยืนยันการรับรางวัลในเกม" };
});
