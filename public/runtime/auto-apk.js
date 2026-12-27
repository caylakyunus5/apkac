/*
 * Runs inside the embedded Android page (/emu). Once Android finishes booting, it fetches the
 * selected APK from this site and hands it to the emulator's installer input automatically.
 */
(function () {
  "use strict";
  var params = new URLSearchParams(location.search);
  var apkPath = params.get("apk") || "";
  var fileName = (params.get("name") || "uygulama.apk").replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!/^\/api\/sites\/[a-z0-9-]+\/apk$/.test(apkPath)) return;

  var bar = null;
  var msg = null;
  var retryBtn = null;
  var started = false;
  var installed = false;

  function ensureBar() {
    if (bar || !document.body) return;
    bar = document.createElement("div");
    bar.id = "apkac-bar";
    bar.setAttribute(
      "style",
      [
        "position:fixed",
        "top:10px",
        "right:10px",
        "z-index:99999",
        "max-width:340px",
        "background:#0b2154",
        "color:#fff",
        "border:2px solid #ffcc00",
        "border-radius:10px",
        "padding:10px 14px",
        "font:500 13px/1.45 system-ui,-apple-system,sans-serif",
        "box-shadow:0 8px 24px rgba(0,0,0,.35)",
        "display:flex",
        "flex-direction:column",
        "gap:8px",
      ].join(";"),
    );

    msg = document.createElement("div");
    msg.textContent = "Sanal Android hazırlanıyor… İlk açılışta ~440 MB iner, sonraki açılışlarda hızlı başlar.";

    var row = document.createElement("div");
    row.style.display = "flex";
    row.style.gap = "8px";
    row.style.alignItems = "center";

    retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.textContent = "Tekrar kur";
    retryBtn.hidden = true;
    retryBtn.setAttribute(
      "style",
      "background:#ffcc00;color:#0b2154;border:0;border-radius:6px;padding:5px 10px;font-weight:700;cursor:pointer;font-size:12px;",
    );
    retryBtn.onclick = function () {
      installed = false;
      installNow();
    };

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "Gizle";
    closeBtn.setAttribute(
      "style",
      "background:transparent;color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:6px;padding:5px 10px;font-weight:600;cursor:pointer;font-size:12px;margin-left:auto;",
    );
    closeBtn.onclick = function () {
      bar.remove();
    };

    row.append(retryBtn, closeBtn);
    bar.append(msg, row);
    document.body.append(bar);
  }

  function setStatus(text, showRetry) {
    ensureBar();
    if (msg) msg.textContent = text;
    if (retryBtn) retryBtn.hidden = !showRetry;
  }

  async function installNow() {
    if (installed || started) return;
    var input = document.getElementById("apkfile");
    if (!input) return;
    started = true;
    try {
      setStatus("APK indiriliyor ve telefona kuruluyor…", false);
      var response = await fetch(apkPath);
      if (!response.ok) throw new Error("APK alınamadı (" + response.status + ")");
      var blob = await response.blob();
      var file = new File([blob], fileName, { type: "application/vnd.android.package-archive" });
      var dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      installed = true;
      setStatus("Kurulum gönderildi, uygulama birazdan açılır.", true);
    } catch (error) {
      setStatus("Kurulum başarısız: " + (error && error.message ? error.message : "hata"), true);
    } finally {
      started = false;
    }
  }

  function poll() {
    ensureBar();
    if (!installed && !started) {
      var input = document.getElementById("apkfile");
      var addBtn = document.getElementById("row-addfiles");
      var termBtn = document.getElementById("row-term");
      if (input && addBtn && !addBtn.disabled && termBtn && !termBtn.disabled) {
        void installNow();
        return;
      }
    }
    if (installed) {
      var text = document.body ? document.body.innerText : "";
      if (/\bopened\s+[a-zA-Z0-9_.]+/i.test(text)) {
        setStatus("Uygulama açıldı! Ekranı tıklayarak kullanabilirsin.", true);
        setTimeout(function () {
          if (bar && bar.parentNode) bar.style.opacity = "0.85";
        }, 4000);
        return;
      }
      if (/\[apk\].*failed|did not open|will my app work/i.test(text)) {
        setStatus("Uygulama bu sanal telefonda açılamadı. APK indirip gerçek telefonda deneyebilirsin.", true);
        return;
      }
    }
    setTimeout(poll, 700);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", poll);
  else poll();
})();
