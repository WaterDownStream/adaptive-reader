"use strict";
importScripts("core.js");

self.onmessage = event => {
  const {name, mime, bytes:input, base64} = event.data || {};
  try {
    const bytes = input || self.AdaptiveCore.base64ToBytes(base64);
    const document = self.AdaptiveCore.parseFile(name, mime, bytes);
    self.postMessage({ok: true, document});
  } catch (error) {
    self.postMessage({ok: false, error: error && error.message ? error.message : String(error)});
  }
};
