"use strict";
(function () {
  var API = (window.APKAC_API || "").replace(/\/$/, "");
  var KEY = "apkac:admin";
  var $ = function (id) { return document.getElementById(id); };
  var password = "";
  try { password = localStorage.getItem(KEY) || ""; } catch (e) {}

  /* Everything from the server is added as text, never as HTML: app names come from uploaded files. */
  function el(tag, props, children) {
    var node = document.createElement(tag);
    Object.keys(props || {}).forEach(function (name) {
      if (name === "text") node.textContent = props[name];
      else if (name.indexOf("on") === 0) node.addEventListener(name.slice(2), props[name]);
      else node.setAttribute(name, props[name]);
    });
    (children || []).forEach(function (child) { if (child) node.append(child); });
    return node;
  }

  async function call(path, options) {
    options = options || {};
    var headers = Object.assign({ Authorization: "Bearer " + password }, options.headers);
    var response;
    try {
      response = await fetch(API + path, Object.assign({}, options, { headers: headers }));
    } catch (e) {
      throw new Error("Sunucuya ulaşılamadı. Uyuyorsa uyanması bir dakika sürer, tekrar dene.");
    }
    if (options.blob && response.ok) return response.blob();
    var data = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      var error = new Error(data.error || "Sunucu şu an yanıt veremiyor (" + response.status + "). Birazdan tekrar dene.");
      error.status = response.status;
      throw error;
    }
    return data;
  }

  var json = function (method, body) {
    return { method: method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  };

  function show(loggedIn) {
    $("login").hidden = loggedIn;
    $("panel").hidden = !loggedIn;
    $("session").hidden = !loggedIn;
  }

  async function load() {
    $("status").textContent = "Liste getiriliyor";
    var data = await call("/api/admin/apps");
    show(true);
    $("status").textContent = data.sites.length ? "" : "Henüz uygulama yok. Yukarıdan ilkini yükle.";
    $("apps").replaceChildren.apply($("apps"), data.sites.map(row));
  }

  async function signIn() {
    $("login-error").textContent = "";
    try {
      await load();
      try { localStorage.setItem(KEY, password); } catch (e) {}
    } catch (error) {
      show(false);
      $("login-error").textContent = error.message;
      if (error.status === 401) signOut(true);
    }
  }

  function signOut(keepMessage) {
    password = "";
    try { localStorage.removeItem(KEY); } catch (e) {}
    if (!keepMessage) $("login-error").textContent = "";
    show(false);
  }

  function row(app) {
    var page = (API || location.origin) + "/s/" + app.slug;
    var icon = app.hasIcon
      ? el("img", { class: "icon", alt: "", src: API + "/api/sites/" + app.slug + "/icon?v=" + app.version })
      : el("span", { class: "icon", style: "background:" + app.accent });
    var kind = app.mode === "web" ? "tarayıcıda çalışır" : app.mode === "remote" ? "web sitesi açar" : "sanal telefonda";
    var item = el("li");
    var editor = null;
    var toggle = el("button", {
      type: "button", class: "outline", "aria-expanded": "false", text: "Düzenle",
      onclick: function () {
        if (editor) { editor.remove(); editor = null; }
        else { editor = form(app); item.append(editor); }
        toggle.setAttribute("aria-expanded", String(Boolean(editor)));
      },
    });
    item.append(el("div", { class: "row" }, [
      icon,
      el("div", { class: "who" }, [
        el("p", { class: "name", text: app.title }),
        el("p", { class: "meta", text: app.engine + ", " + kind + ", " + (app.sizeBytes / 1048576).toFixed(1) + " MB" }),
      ]),
      el("div", { class: "row-actions" }, [el("a", { href: page, target: "_blank", rel: "noopener", text: "Aç" }), toggle]),
    ]));
    return item;
  }

  function form(app) {
    var message = el("p", { role: "status" });
    var say = function (text, bad) {
      message.textContent = text;
      message.className = bad ? "error" : "";
    };
    var title = el("input", { type: "text", maxlength: "80", required: "" });
    title.value = app.title;
    var tagline = el("input", { type: "text", maxlength: "140", placeholder: "Uygulama ne işe yarıyor?" });
    tagline.value = app.tagline;
    var description = el("textarea", { maxlength: "4000" });
    description.value = app.description;
    var accent = el("input", { type: "color" });
    accent.value = app.accent;
    var download = el("input", { type: "checkbox" });
    download.checked = app.allowDownload;
    var mode = el("select");
    [["web", "Uygulama sitede çalışsın", app.hasWebFiles], ["remote", "Kendi web adresine götürsün", app.remoteUrl],
      ["android", "Sanal telefonda denensin", true]].forEach(function (option) {
      if (option[2]) mode.append(el("option", { value: option[0], text: option[1] }));
    });
    mode.value = app.mode;

    var save = el("button", { type: "submit", class: "solid", text: "Kaydet" });
    var confirming = false;
    var remove = el("button", {
      type: "button", class: "outline", text: "Sil",
      onclick: async function () {
        if (!confirming) {
          confirming = true;
          remove.textContent = "Kalıcı olarak silinsin mi? Onaylamak için tekrar bas";
          remove.className = "danger";
          return;
        }
        remove.disabled = true;
        try {
          await call("/api/admin/apps/" + app.slug, { method: "DELETE" });
          await load();
        } catch (error) {
          remove.disabled = false;
          say(error.message, true);
        }
      },
    });
    var zip = app.hasWebFiles && el("button", {
      type: "button", class: "outline", text: "Web dosyalarını indir",
      onclick: async function () {
        try {
          say("ZIP hazırlanıyor");
          var blob = await call("/api/admin/apps/" + app.slug + "/export", { blob: true });
          var url = URL.createObjectURL(blob);
          el("a", { href: url, download: app.slug + ".zip" }).click();
          setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
          say("ZIP indirildi");
        } catch (error) {
          say(error.message, true);
        }
      },
    });

    return el("form", {
      class: "editor",
      onsubmit: async function (event) {
        event.preventDefault();
        save.disabled = true;
        try {
          var data = await call("/api/admin/apps/" + app.slug, json("PATCH", {
            title: title.value, tagline: tagline.value, description: description.value,
            accent: accent.value, allowDownload: download.checked, mode: mode.value,
          }));
          app = data.site;
          await load();
          $("status").textContent = app.title + " kaydedildi";
        } catch (error) {
          save.disabled = false;
          say(error.message, true);
        }
      },
    }, [
      el("label", { text: "Uygulama adı" }, [title]),
      el("label", { text: "Kısa tanıtım" }, [tagline]),
      el("label", { text: "Açıklama" }, [description]),
      el("label", { text: "Sayfa rengi" }, [accent]),
      el("label", { text: "Ziyaretçi nasıl açsın?" }, [mode]),
      el("label", { class: "check" }, [download, el("span", { text: "APK indirilebilsin" })]),
      el("div", { class: "buttons" }, [save, zip, remove]),
      message,
    ]);
  }

  /* Uploads run one at a time, in pieces, so large files survive proxy limits and short drops. */
  var queue = Promise.resolve();
  var pending = 0;

  function enqueue(files) {
    Array.from(files).forEach(function (file) {
      var text = el("span", { text: file.name + ": sırada" });
      var bar = el("progress", { max: "1", value: "0", "aria-label": file.name });
      var item = el("li", {}, [text, bar]);
      $("queue").append(item);
      pending++;
      queue = queue.then(function () { return upload(file, text, bar); }).finally(function () { pending--; });
    });
  }

  async function sendPiece(id, offset, piece) {
    for (var attempt = 1; ; attempt++) {
      try {
        return await call("/api/admin/uploads/" + id + "?offset=" + offset, {
          method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: piece,
        });
      } catch (error) {
        if (attempt === 4 || error.status === 401 || error.status === 422) throw error;
        await new Promise(function (resolve) { setTimeout(resolve, attempt * 2000); });
      }
    }
  }

  async function upload(file, text, bar) {
    try {
      if (file.size > 300 * 1048576) throw new Error("Dosya 300 MB'tan büyük.");
      text.textContent = file.name + ": başlıyor";
      var started = await call("/api/admin/uploads", json("POST", { size: file.size }));
      for (var offset = 0; offset < file.size; offset += started.chunkSize) {
        await sendPiece(started.id, offset, file.slice(offset, offset + started.chunkSize));
        bar.value = Math.min(1, (offset + started.chunkSize) / file.size);
        text.textContent = file.name + ": yükleniyor, %" + Math.round(bar.value * 100);
      }
      bar.removeAttribute("value");
      text.textContent = file.name + ": inceleniyor ve yayınlanıyor";
      var data = await call("/api/admin/uploads/" + started.id, { method: "POST" });
      bar.remove();
      text.textContent = data.site.title + (data.updated ? " güncellendi" : " yayında");
      await load();
    } catch (error) {
      bar.remove();
      text.textContent = file.name + ": " + error.message;
      text.className = "error";
    }
  }

  var drop = $("drop");
  drop.addEventListener("dragover", function (event) { event.preventDefault(); drop.classList.add("open"); });
  drop.addEventListener("dragleave", function (event) {
    if (!drop.contains(event.relatedTarget)) drop.classList.remove("open");
  });
  drop.addEventListener("drop", function (event) {
    event.preventDefault();
    drop.classList.remove("open");
    enqueue(event.dataTransfer.files);
  });
  $("pick").addEventListener("click", function () { $("file").click(); });
  $("file").addEventListener("change", function () { enqueue(this.files); this.value = ""; });
  window.addEventListener("beforeunload", function (event) { if (pending) event.preventDefault(); });

  $("public-link").href = API || "/";
  $("logout").addEventListener("click", function () { signOut(); });
  $("login").addEventListener("submit", function (event) {
    event.preventDefault();
    password = $("password").value;
    $("password").value = "";
    signIn();
  });

  if (password) signIn();
  else show(false);
})();
