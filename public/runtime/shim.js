/*
 * Runs before an app's own code. Apps are served in an opaque-origin sandbox, so storage APIs that would
 * throw are replaced, and "/absolute" paths (an APK is served from its own root) are pointed at the app's folder.
 */
(function () {
  "use strict";
  var config = window.__APK || {};
  var prefix = config.prefix || "";
  var embedded = window.parent !== window;
  var tell = function (message) {
    if (embedded) window.parent.postMessage(Object.assign({ apk: true }, message), "*");
  };
  var define = function (target, name, value) {
    try {
      Object.defineProperty(target, name, { value: value, configurable: true, writable: true });
    } catch (e) {}
  };

  /* Storage: kept in window.name (survives navigation) and mirrored to the page around the frame. */
  var saved = {};
  try {
    var parsed = JSON.parse(window.name || "{}");
    if (parsed && parsed.apk) saved = parsed.data || {};
  } catch (e) {}
  var timer = 0;
  var persist = function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      window.name = JSON.stringify({ apk: true, data: saved });
      tell({ type: "store", data: saved });
    }, 80);
  };
  var makeStorage = function (initial, onChange) {
    var map = new Map(Object.entries(initial));
    var changed = function () {
      if (onChange) onChange(Object.fromEntries(map));
    };
    var api = {
      getItem: function (k) { k = String(k); return map.has(k) ? map.get(k) : null; },
      setItem: function (k, v) { map.set(String(k), String(v)); changed(); },
      removeItem: function (k) { map.delete(String(k)); changed(); },
      clear: function () { map.clear(); changed(); },
      key: function (i) { var keys = Array.from(map.keys()); return i < keys.length ? keys[i] : null; },
    };
    return new Proxy(api, {
      get: function (t, k) {
        if (k === "length") return map.size;
        if (typeof k === "symbol" || k in t) return t[k];
        return map.has(k) ? map.get(k) : undefined;
      },
      set: function (t, k, v) { t.setItem(k, v); return true; },
      deleteProperty: function (t, k) { t.removeItem(k); return true; },
      has: function (t, k) { return k in t || map.has(k); },
      ownKeys: function () { return Array.from(map.keys()); },
      getOwnPropertyDescriptor: function (t, k) {
        return map.has(k) ? { value: map.get(k), enumerable: true, configurable: true, writable: true } : undefined;
      },
    });
  };
  define(window, "localStorage", makeStorage(saved, function (data) { saved = data; persist(); }));
  define(window, "sessionStorage", makeStorage({}));

  var jar = new Map();
  try {
    Object.defineProperty(document, "cookie", {
      configurable: true,
      get: function () { return Array.from(jar, function (p) { return p[0] + "=" + p[1]; }).join("; "); },
      set: function (text) {
        var pair = String(text).split(";")[0];
        var at = pair.indexOf("=");
        if (at < 1) return;
        var name = pair.slice(0, at).trim();
        if (/max-age=(0|-)/i.test(text) || /expires=[^;]*1970/i.test(text)) jar.delete(name);
        else jar.set(name, pair.slice(at + 1).trim());
      },
    });
  } catch (e) {}

  var never = new Promise(function () {});
  define(navigator, "serviceWorker", {
    controller: null,
    ready: never,
    register: function () { return never; },
    getRegistration: function () { return Promise.resolve(undefined); },
    getRegistrations: function () { return Promise.resolve([]); },
    addEventListener: function () {},
    removeEventListener: function () {},
    startMessages: function () {},
  });
  var emptyCache = {
    match: function () { return Promise.resolve(undefined); },
    matchAll: function () { return Promise.resolve([]); },
    put: function () { return Promise.resolve(); },
    add: function () { return Promise.resolve(); },
    addAll: function () { return Promise.resolve(); },
    delete: function () { return Promise.resolve(false); },
    keys: function () { return Promise.resolve([]); },
  };
  define(window, "caches", {
    open: function () { return Promise.resolve(emptyCache); },
    match: emptyCache.match,
    has: emptyCache.delete,
    delete: emptyCache.delete,
    keys: emptyCache.keys,
  });

  /* Absolute paths. */
  var origin = location.protocol + "//" + location.host;
  var inside = function (path) { return path === prefix || path.indexOf(prefix + "/") === 0; };
  var map = function (url) {
    if (typeof url !== "string") return url;
    if (url.indexOf(origin + "/") === 0) url = url.slice(origin.length);
    else if (/^https?:\/\/localhost\//.test(url)) url = url.replace(/^https?:\/\/localhost/, "");
    if (url[0] !== "/" || url[1] === "/" || inside(url.split(/[?#]/)[0]) || url.indexOf("/runtime/") === 0) return url;
    return prefix + url;
  };
  var unmap = function (url) {
    return typeof url === "string" && url.indexOf(prefix + "/") === 0 ? url.slice(prefix.length) : url;
  };

  /* The next two functions are copied into workers as text, so they use nothing from this scope. */
  function prepareWorker(address, prefix) {
    var base = new URL(address);
    var resolve = function (url) {
      var full = new URL(url, base);
      if (full.origin === base.origin && full.pathname.indexOf(prefix + "/") !== 0) full.pathname = prefix + full.pathname;
      return full.href;
    };
    try { Object.defineProperty(self, "location", { value: base, configurable: true }); } catch (e) {}
    var nativeFetch = self.fetch;
    self.fetch = function (input, init) {
      return nativeFetch.call(self, input instanceof Request ? input : resolve(String(input)), init);
    };
    var nativeOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
      var args = Array.prototype.slice.call(arguments);
      args[1] = resolve(String(url));
      return nativeOpen.apply(this, args);
    };
    var nativeImport = self.importScripts;
    self.importScripts = function () {
      return nativeImport.apply(self, Array.prototype.map.call(arguments, function (url) { return resolve(String(url)); }));
    };
  }
  function loadClassic(address) {
    try {
      self.importScripts(address);
    } catch (error) {
      if (error.name !== "NetworkError") throw error;
      // Chrome can refuse importScripts here even though the same file is readable.
      var request = new XMLHttpRequest();
      request.open("GET", address, false);
      request.send();
      if (request.status !== 200) throw error;
      (0, eval)(request.responseText);
    }
  }

  var nativeFetch = window.fetch;
  window.fetch = function (input, init) {
    if (typeof input === "string") input = map(input);
    else if (input instanceof URL) input = map(input.href);
    else if (input instanceof Request && map(input.url) !== input.url) input = new Request(map(input.url), input);
    return nativeFetch.call(window, input, init);
  };
  var nativeOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    var args = Array.prototype.slice.call(arguments);
    args[1] = map(url instanceof URL ? url.href : url);
    return nativeOpen.apply(this, args);
  };
  ["Worker", "SharedWorker"].forEach(function (name) {
    var Native = window[name];
    if (!Native) return;
    window[name] = function (url, options) {
      var target = new URL(map(url instanceof URL ? url.href : String(url)), document.baseURI).href;
      if (target.indexOf("blob:") === 0 || target.indexOf("data:") === 0) return new Native(target, options);
      // An opaque origin may not start a worker by URL, but it may start one from a blob that loads it.
      var script = function (code) { return URL.createObjectURL(new Blob([code], { type: "text/javascript" })); };
      var setup = "(" + prepareWorker + ")(" + JSON.stringify(target) + "," + JSON.stringify(prefix) + ");";
      var code = options && options.type === "module"
        ? "import " + JSON.stringify(script(setup)) + ";import " + JSON.stringify(target) + ";"
        : setup + "(" + loadClassic + ")(" + JSON.stringify(target) + ");";
      return new Native(script(code), options);
    };
    window[name].prototype = Native.prototype;
  });

  var isUrlAttribute = function (element, name) {
    name = String(name).toLowerCase();
    return element.tagName !== "A" && (name === "src" || name === "href" || name === "poster");
  };
  var nativeSet = Element.prototype.setAttribute;
  var nativeGet = Element.prototype.getAttribute;
  Element.prototype.setAttribute = function (name, value) {
    return nativeSet.call(this, name, isUrlAttribute(this, name) ? map(String(value)) : value);
  };
  Element.prototype.getAttribute = function (name) {
    var value = nativeGet.call(this, name);
    return isUrlAttribute(this, name) ? unmap(value) : value;
  };
  [
    ["HTMLImageElement", "src"], ["HTMLScriptElement", "src"], ["HTMLLinkElement", "href"],
    ["HTMLMediaElement", "src"], ["HTMLSourceElement", "src"], ["HTMLIFrameElement", "src"],
    ["HTMLVideoElement", "poster"], ["HTMLEmbedElement", "src"],
  ].forEach(function (pair) {
    var proto = window[pair[0]] && window[pair[0]].prototype;
    var descriptor = proto && Object.getOwnPropertyDescriptor(proto, pair[1]);
    if (!descriptor || !descriptor.set) return;
    Object.defineProperty(proto, pair[1], {
      configurable: true,
      enumerable: descriptor.enumerable,
      get: descriptor.get,
      set: function (value) { descriptor.set.call(this, map(String(value))); },
    });
  });
  var mapStyle = function (value) {
    return typeof value === "string" ? value.replace(/url\(\s*(["']?)\/(?!\/)/gi, function (match, quote, at) {
      var path = value.slice(at + match.length - 1);
      return path.indexOf(prefix + "/") === 0 ? match : "url(" + quote + prefix + "/";
    }) : value;
  };
  var styles = CSSStyleDeclaration.prototype;
  var nativeSetProperty = styles.setProperty;
  styles.setProperty = function (name, value, priority) {
    return nativeSetProperty.call(this, name, mapStyle(value), priority || "");
  };
  ["cssText", "background", "backgroundImage", "maskImage", "borderImage", "listStyleImage"].forEach(function (name) {
    var descriptor = Object.getOwnPropertyDescriptor(styles, name);
    if (!descriptor || !descriptor.set) return;
    Object.defineProperty(styles, name, {
      configurable: true,
      enumerable: descriptor.enumerable,
      get: descriptor.get,
      set: function (value) { descriptor.set.call(this, mapStyle(value)); },
    });
  });
  // Markup inserted as a string bypasses the setters above.
  new MutationObserver(function (records) {
    records.forEach(function (record) {
      record.addedNodes.forEach(function (node) {
        if (node.nodeType !== 1) return;
        var found = [node].concat(Array.from(node.querySelectorAll("[src],[poster],image[href],use[href]")));
        found.forEach(function (element) {
          ["src", "poster", "href"].forEach(function (name) {
            if (!isUrlAttribute(element, name)) return;
            var value = nativeGet.call(element, name);
            if (value && map(value) !== value) nativeSet.call(element, name, map(value));
          });
        });
      });
    });
  }).observe(document, { childList: true, subtree: true });

  /* Apps built for the root path expect location.pathname to start at "/". */
  if (config.root && inside(location.pathname)) {
    var path = location.pathname.slice(prefix.length).replace(/index\.html$/, "") || "/";
    try {
      history.replaceState(history.state, "", path + location.search + location.hash);
    } catch (e) {}
  }
  if (config.root) {
    window.addEventListener("click", function (event) {
      var link = event.target.closest && event.target.closest("a[href]");
      if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey) return;
      var href = link.getAttribute("href");
      if (href[0] === "#") {
        event.preventDefault();
        location.hash = href;
      }
    });
  }
  if (window.navigation) {
    window.navigation.addEventListener("navigate", function (event) {
      if (event.hashChange || event.formData || event.downloadRequest || !event.cancelable) return;
      if (event.navigationType === "traverse") return;
      var url = new URL(event.destination.url);
      if (url.origin !== origin || inside(url.pathname) || event.destination.sameDocument) return;
      event.preventDefault();
      location.assign(prefix + url.pathname + url.search + url.hash);
    });
  }

  /* Tell the surrounding page when the app never drew anything, so it can offer another way to run it. */
  var failures = 0;
  window.addEventListener("error", function () { failures++; });
  window.addEventListener("load", function () {
    tell({ type: "loaded" });
    setTimeout(function () {
      var body = document.body;
      var drawn = body && (body.innerText.trim() || body.querySelector("canvas,img,svg,video,input,button"));
      if (!drawn) tell({ type: "blank", failures: failures });
    }, 5000);
  });
})();
