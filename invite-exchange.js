(() => {
  const $ = (id) => document.getElementById(id);
  const state = $("exchangeState");
  const message = $("exchangeMessage");
  const submitButton = $("exchangeSubmit");
  const claimButton = $("exchangeClaim");
  const ownInput = $("exchangeOwnUrl");
  const receivedPanel = $("exchangeReceived");
  const receivedInput = $("exchangeReceivedUrl");
  const openLink = $("exchangeOpen");
  if (!state || !message) return;

  let functions = null;
  let receivedInviteId = null;
  let busy = false;

  function showState(text, good = false) {
    state.textContent = text;
    state.className = "pill" + (good ? " done" : "");
  }
  function setBusy(value) {
    busy = value;
    submitButton.disabled = value || !functions;
    claimButton.disabled = value || !functions;
  }
  function setMessage(text) {
    message.textContent = text;
  }
  function validHttps(value) {
    try { return new URL(value).protocol === "https:"; }
    catch (_) { return false; }
  }

  async function connect() {
    try {
      if (!window.firebase || !firebase.apps.length || !firebase.auth || !firebase.functions) {
        throw new Error("Firebase SDK ยังโหลดไม่ครบ");
      }
      const auth = firebase.auth();
      if (!auth.currentUser) await auth.signInAnonymously();
      else if (!auth.currentUser.isAnonymous) {
        // Existing signed-in Google users can use the same callable backend.
      }
      functions = firebase.app().functions("asia-southeast1");
      setBusy(false);
      showState("เชื่อมต่อแล้ว", true);
      setMessage("เชื่อมต่อระบบกลางแล้ว ไม่ต้องสมัครสมาชิก");
    } catch (error) {
      console.error("Invite exchange connection failed", error);
      showState("ยังไม่พร้อม");
      setMessage("เชื่อมต่อไม่ได้: " + (error.code || error.message || "ตรวจสอบการตั้งค่า Firebase"));
      submitButton.disabled = true;
      claimButton.disabled = true;
    }
  }

  submitButton.addEventListener("click", async () => {
    const url = ownInput.value.trim() || (($("myInviteUrl") || {}).value || "").trim();
    if (!validHttps(url)) {
      setMessage("กรุณาใส่ลิงก์เชิญ HTTPS ที่ถูกต้องก่อน");
      return;
    }
    ownInput.value = url;
    setBusy(true);
    setMessage("กำลังส่งลิงก์เข้าคิวกลาง...");
    try {
      const response = await functions.httpsCallable("submitInvite")({ url });
      setMessage(response.data.message || "เพิ่มลิงก์เข้าคิวแล้ว");
      showState("อยู่ในคิว", true);
    } catch (error) {
      console.error("submitInvite failed", error);
      setMessage("ส่งเข้าคิวไม่สำเร็จ: " + (error.message || error.code));
      showState("ส่งไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  });

  claimButton.addEventListener("click", async () => {
    setBusy(true);
    receivedPanel.hidden = true;
    receivedInviteId = null;
    setMessage("กำลังค้นหาลิงก์จากผู้เล่นคนอื่น...");
    try {
      const response = await functions.httpsCallable("claimInvite")({});
      const data = response.data || {};
      if (!data.ok || !data.url) {
        setMessage(data.message || "ยังไม่มีลิงก์ในคิว ลองใหม่ภายหลัง");
        showState("รอผู้เล่น");
        return;
      }
      receivedInviteId = data.inviteId;
      receivedInput.value = data.url;
      openLink.href = data.url;
      receivedPanel.hidden = false;
      setMessage("ได้รับลิงก์แล้ว กดเปิดเพื่อไปดำเนินการต่อในเกม");
      showState("ได้รับลิงก์แล้ว", true);
    } catch (error) {
      console.error("claimInvite failed", error);
      setMessage("รับลิงก์ไม่สำเร็จ: " + (error.message || error.code));
      showState("รับไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  });

  openLink.addEventListener("click", () => {
    const id = receivedInviteId;
    if (!id || !functions) return;
    // This records only that the user clicked the link, not that the game accepted it.
    functions.httpsCallable("markInviteOpened")({ inviteId: id }).catch((error) => {
      console.warn("Could not record invite-open event", error);
    });
    setMessage("เปิดลิงก์แล้ว · สถานะนี้ยืนยันเฉพาะการกดเปิด ไม่ใช่การรับรางวัลในเกม");
    showState("เปิดลิงก์แล้ว", true);
  });

  const myInvite = $("myInviteUrl");
  if (myInvite) {
    myInvite.addEventListener("input", () => {
      if (!ownInput.value.trim()) ownInput.value = myInvite.value.trim();
    });
    if (myInvite.value.trim()) ownInput.value = myInvite.value.trim();
  }
  connect();
})();
