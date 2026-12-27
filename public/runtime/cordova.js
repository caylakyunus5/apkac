/* Stand-in for cordova.js: plugins report "unavailable" and deviceready fires, so apps start in a browser. */
(function () {
  "use strict";
  var noop = function () {};
  var unavailable = function (success, fail) {
    if (typeof fail === "function") setTimeout(function () { fail("not available in a browser"); }, 0);
  };
  var ready = false;
  var listen = document.addEventListener;
  document.addEventListener = function (type, handler, options) {
    if (type === "deviceready" && ready) {
      setTimeout(function () {
        if (typeof handler === "function") handler.call(document, new Event("deviceready"));
        else if (handler && handler.handleEvent) handler.handleEvent(new Event("deviceready"));
      }, 0);
      return;
    }
    return listen.call(document, type, handler, options);
  };
  window.cordova = window.PhoneGap = window.Cordova = {
    version: "12.0.0",
    platformId: "browser",
    platformVersion: "7.0.0",
    exec: unavailable,
    plugins: {},
    define: noop,
    require: function () { return {}; },
    addConstructor: function (fn) { fn(); },
    fireDocumentEvent: function (type) { document.dispatchEvent(new Event(type)); },
    getAppVersion: { getVersionNumber: function () { return Promise.resolve("1.0"); } },
    InAppBrowser: { open: function (url, target) { return window.open(url, target === "_system" ? "_blank" : target); } },
  };
  window.device = { platform: "browser", available: true, version: "0", uuid: "browser", model: "Browser", cordova: "12.0.0" };
  window.StatusBar = new Proxy({}, { get: function () { return noop; } });
  navigator.splashscreen = { show: noop, hide: noop };
  navigator.app = { exitApp: noop, backHistory: function () { history.back(); }, overrideButton: noop, clearHistory: noop };
  navigator.notification = {
    alert: function (message, done) { window.alert(message); if (done) done(); },
    confirm: function (message, done) { var ok = window.confirm(message); if (done) done(ok ? 1 : 2); },
    prompt: function (message, done) {
      var text = window.prompt(message);
      if (done) done({ buttonIndex: text === null ? 2 : 1, input1: text || "" });
    },
    beep: noop,
  };
  var start = function () {
    setTimeout(function () {
      document.dispatchEvent(new Event("deviceready"));
      ready = true;
    }, 0);
  };
  if (document.readyState === "loading") listen.call(document, "DOMContentLoaded", start);
  else start();
})();
