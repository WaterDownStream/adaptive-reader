(function (global) {
  "use strict";

  // PDF.js uses this newer Promise helper. Several still-supported WebViews do
  // not expose it even though they support the rest of the parser.
  if (typeof Promise.withResolvers !== "function") {
    Promise.withResolvers = function () {
      var resolve, reject;
      var promise = new Promise(function (res, rej) { resolve = res; reject = rej; });
      return {promise: promise, resolve: resolve, reject: reject};
    };
  }

  if (typeof URL !== "undefined" && typeof URL.parse !== "function") {
    URL.parse = function (input, base) {
      try { return new URL(input, base); } catch (_) { return null; }
    };
  }

  global.AdaptivePdfError = "";
  global.addEventListener("error", function (event) {
    if (!global.AdaptivePdf) {
      global.AdaptivePdfError = String(event.message || "PDF engine script error");
    }
  });
  global.addEventListener("unhandledrejection", function (event) {
    var reason = event && event.reason;
    if (!global.AdaptivePdf && reason) {
      global.AdaptivePdfError = String(reason.message || reason);
    }
  });
})(window);
