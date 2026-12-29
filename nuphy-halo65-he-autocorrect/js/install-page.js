// Browser install, typing test, and revert for Halo65 HE v6.
// Flash runs in the visitor's Chrome or Edge against the keyboard plugged into that computer.
(function () {
  "use strict";

  var V6_URL = "firmware/Halo65HE_V119_new_engine_v6_1246a968.bin";
  var V6_SHA = "1246a96801bc9c0020a942767d69f853b5892969aeb5d4230a6b38f58421edb7";
  var V6_SIZE = 434176;
  var STOCK_URL = "firmware/Halo65HE_V119_stock_full_wchisp.bin";
  var STOCK_SHA = "a6234e580a9dd04811268bfe2a611bcde7481ed884ea2131109fcc2129bdbb01";
  var STOCK_SIZE = 162816;

  var images = { v6: null, stock: null };
  var busy = false;

  function $(id) { return document.getElementById(id); }

  function setLog(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }

  function setProgress(id, done, total) {
    var el = $(id);
    if (!el) return;
    var pct = total > 0 ? Math.max(0, Math.min(100, Math.round((done / total) * 100))) : 0;
    el.style.width = pct + "%";
  }

  function hasWebUsb() {
    return typeof navigator !== "undefined" && !!navigator.usb;
  }

  function isWindows() {
    var ua = navigator.userAgent || "";
    var plat = navigator.platform || "";
    return /Win/i.test(plat) || /Windows/i.test(ua);
  }

  async function digestHex(buffer) {
    var hash = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(hash), function (b) {
      return b.toString(16).padStart(2, "0");
    }).join("");
  }

  async function loadImage(url, expectedSha, expectedSize, label) {
    var response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error("Could not load " + label + " (HTTP " + response.status + ")");
    var buffer = await response.arrayBuffer();
    if (buffer.byteLength !== expectedSize) {
      throw new Error(label + " size mismatch: " + buffer.byteLength + " bytes");
    }
    var sha = await digestHex(buffer);
    if (sha !== expectedSha) throw new Error(label + " hash mismatch: " + sha);
    return new Uint8Array(buffer);
  }

  function phaseLabel(phase) {
    if (phase === "identify") return "Identifying the keyboard";
    if (phase === "read-config") return "Reading keyboard config";
    if (phase === "erase") return "Erasing flash";
    if (phase === "write") return "Writing firmware";
    if (phase === "verify") return "Verifying firmware";
    if (phase === "reset") return "Resetting the keyboard";
    return phase || "Working";
  }

  function progressHandler(logId, fillId) {
    return function (event) {
      var phase = event.phase || "work";
      var done = event.done || 0;
      var total = event.total || 0;
      var extra = total > 0 ? ": " + done + " / " + total : "";
      setLog(logId, phaseLabel(phase) + extra + ". Keep the cable connected.");
      if (phase === "write" || phase === "verify" || phase === "erase") {
        setProgress(fillId, done, total || 1);
      }
    };
  }

  async function flashImage(kind) {
    if (busy) return;
    if (!hasWebUsb()) throw new Error("WebUSB is not available. Use Chrome or Edge.");
    if (!window.WchIsp || !window.WchIsp.WebUsbTransport || !window.WchIsp.WchIspFlasher) {
      throw new Error("Flash library failed to load.");
    }
    var image = images[kind];
    if (!image) throw new Error("Firmware image is not loaded yet.");
    var confirmId = kind === "v6" ? "install-confirm" : "restore-confirm";
    if (!$(confirmId).checked) throw new Error("Tick the confirmation box first.");

    var logId = kind === "v6" ? "install-flash-log" : "restore-flash-log";
    var fillId = kind === "v6" ? "install-progress-fill" : "restore-progress-fill";
    var label = kind === "v6" ? "v6 autocorrect firmware" : "stock restore image";
    if (!window.confirm("Flash " + label + " to the keyboard attached to this computer? Keep the cable connected.")) {
      return;
    }

    busy = true;
    $("install-flash-btn").disabled = true;
    $("restore-flash-btn").disabled = true;
    setProgress(fillId, 0, 1);
    setLog(logId, "Choose the WCH ISP device in the browser prompt.");

    var transport = null;
    var flasher = null;
    try {
      transport = await window.WchIsp.WebUsbTransport.request();
      flasher = new window.WchIsp.WchIspFlasher(transport);
      var info = await flasher.connect(progressHandler(logId, fillId));
      setLog(logId, "Connected: " + (info.name || "WCH ISP") + ". Writing " + label + ".");
      await flasher.flash(image, {
        erase: true,
        verify: true,
        reset: true,
        unprotect: false,
        progress: progressHandler(logId, fillId)
      });
      setProgress(fillId, 1, 1);
      setLog(logId, "Flash and verify succeeded. Unplug and replug the keyboard, then continue.");
    } finally {
      try { if (flasher) await flasher.close(); } catch (e) {}
      busy = false;
      updateButtons();
    }
  }

  function updateButtons() {
    var usb = hasWebUsb();
    var ready = usb && images.v6 && images.stock && !busy;
    $("install-flash-btn").disabled = !(ready && $("install-confirm").checked);
    $("restore-flash-btn").disabled = !(ready && $("restore-confirm").checked);
  }

  function watchTypingTest() {
    var input = $("confirm-try-input");
    var status = $("confirm-try-status");
    if (!input || !status) return;
    input.addEventListener("input", function () {
      var value = input.value;
      if (/\bthe\s$/.test(value) && value.indexOf("teh") === -1) {
        status.textContent = "The keyboard sent \"the\". That correction came from the board, not this page.";
      } else if (/\bteh\s$/.test(value)) {
        status.textContent = "The box still shows \"teh\". v6 is not correcting yet, or the flash did not take.";
      } else {
        status.textContent = "This box has no browser scripts fixing your text, so any correction comes straight from your keyboard.";
      }
    });
  }

  async function boot() {
    var warning = $("install-browser-warning");
    if (!hasWebUsb() && warning) warning.classList.remove("hidden");

    var winNote = $("windows-driver-note");
    if (winNote) {
      if (isWindows()) winNote.classList.remove("hidden");
      else winNote.classList.add("hidden");
    }

    try {
      setLog("firmware-status", "Checking hosted firmware hashes...");
      images.v6 = await loadImage(V6_URL, V6_SHA, V6_SIZE, "v6 firmware");
      images.stock = await loadImage(STOCK_URL, STOCK_SHA, STOCK_SIZE, "stock restore image");
      setLog("firmware-status", "Firmware ready. v6 SHA-256 " + V6_SHA.slice(0, 8) + " and stock restore image match.");
    } catch (error) {
      setLog("firmware-status", "Firmware load failed: " + error.message);
    }

    $("install-confirm").addEventListener("change", updateButtons);
    $("restore-confirm").addEventListener("change", updateButtons);
    $("install-flash-btn").addEventListener("click", function () {
      flashImage("v6").catch(function (error) {
        var message = error && error.message ? error.message : String(error);
        if (/No device selected|cancelled|canceled/i.test(message)) {
          message = "No WCH ISP device was selected. Put the keyboard in flashing mode, then try again.";
        }
        setLog("install-flash-log", "FAILED: " + message);
        setProgress("install-progress-fill", 0, 1);
      });
    });
    $("restore-flash-btn").addEventListener("click", function () {
      flashImage("stock").catch(function (error) {
        var message = error && error.message ? error.message : String(error);
        if (/No device selected|cancelled|canceled/i.test(message)) {
          message = "No WCH ISP device was selected. Put the keyboard in flashing mode, then try again.";
        }
        setLog("restore-flash-log", "FAILED: " + message);
        setProgress("restore-progress-fill", 0, 1);
      });
    });
    watchTypingTest();
    updateButtons();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
