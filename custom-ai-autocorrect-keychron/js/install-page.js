// Controller for the post-purchase Install & Restore page (install.html).
(function () {
  "use strict";

  var KEYCHRON_VID = 0x3434;
  var currentSelectedBoard = null;

  function normHex(val) {
    if (val === null || typeof val === "undefined") return null;
    if (typeof val === "number") return "0x" + val.toString(16).toLowerCase().padStart(4, "0");
    var s = String(val).trim().toLowerCase();
    return s.startsWith("0x") ? "0x" + s.slice(2).padStart(4, "0") : "0x" + s.padStart(4, "0");
  }

  function validateFileAgainstModeAndBoard(filename, mode, board) {
    var lower = filename.toLowerCase();
    if (!lower.endsWith(".bin")) {
      return { ok: false, msg: "Please choose a .bin firmware file from your unzipped download." };
    }
    var looksStock = /(^|[^a-z0-9])(stock|factory|original)([^a-z0-9]|$)/.test(lower);
    var looksAutocorrect = /(^|[^a-z0-9])(autocorrect|tuned|custom)([^a-z0-9]|$)/.test(lower);

    if (mode === "install" && looksStock) {
      return { ok: false, msg: "That looks like an Official Stock restore file (" + filename + "). Use Step 8 (Restore Original Firmware) for stock files, or pick your Autocorrect .bin here." };
    }
    if (mode === "restore" && !looksStock && looksAutocorrect) {
      return { ok: false, msg: "That looks like an Autocorrect firmware file (" + filename + "). Pick your Official Stock Keychron .bin file here to restore." };
    }

    if (board && board.slug) {
      // Exact delimiter-bounded board slug match (prevents knob firmware matching non-knob boards)
      var normFile = "_" + lower.replace(/\.bin$/, "").replace(/[^a-z0-9]+/g, "_") + "_";
      var fullSlugToken = "_" + board.slug.toLowerCase() + "_";
      var shortSlugToken = "_" + board.slug.toLowerCase().replace(/^keychron_/, "") + "_";
      var fileHasEncoder = normFile.indexOf("_encoder_") !== -1 || normFile.indexOf("_knob_") !== -1;
      var boardHasEncoder = board.slug.toLowerCase().indexOf("_encoder") !== -1;

      if (normFile.indexOf("_keychron_") !== -1) {
        if (fileHasEncoder !== boardHasEncoder || (normFile.indexOf(fullSlugToken) === -1 && normFile.indexOf(shortSlugToken) === -1)) {
          return {
            ok: false,
            msg: "Board mismatch: you selected " + board.name + " in Step 4, but picked " + filename + ". Double-check Step 4 or choose the exact matching .bin file."
          };
        }
      }
    }
    return { ok: true, msg: "" };
  }

  function wireFlashFlow(opts) {
    var session = window.KeychronFlasher.createSession();
    var fileInput = document.getElementById(opts.fileInputId);
    var connectBtn = document.getElementById(opts.connectBtnId);
    var flashBtn = document.getElementById(opts.flashBtnId);
    var progressBar = document.getElementById(opts.progressBarId);
    var logEl = document.getElementById(opts.logId);

    var selectedFile = null;
    var connected = false;

    function updateFlashEnabled() {
      if (flashBtn) {
        flashBtn.disabled = !(selectedFile && connected && currentSelectedBoard);
      }
    }

    async function releaseSession() {
      connected = false;
      if (typeof session.disconnect === "function") {
        await session.disconnect();
      }
      updateFlashEnabled();
    }

    function setLog(msg) {
      if (logEl) logEl.textContent = msg;
    }

    function setProgress(pct) {
      if (progressBar) progressBar.style.width = pct + "%";
    }

    if (!session.isSupported()) {
      if (connectBtn) connectBtn.disabled = true;
      if (flashBtn) flashBtn.disabled = true;
      setLog("Browser flashing requires Google Chrome or Microsoft Edge. See the Safari / Firefox fallback guide below.");
      return { revalidate: function () {}, releaseSession: releaseSession };
    }

    function checkCurrentFile() {
      var f = fileInput && fileInput.files && fileInput.files[0];
      if (!f) {
        selectedFile = null;
        updateFlashEnabled();
        return;
      }
      var check = validateFileAgainstModeAndBoard(f.name, opts.mode, currentSelectedBoard);
      if (!check.ok) {
        selectedFile = null;
        setLog(check.msg);
        updateFlashEnabled();
        return;
      }
      selectedFile = f;
      if (!currentSelectedBoard) {
        setLog("File picked (" + f.name + "). First select or detect your Keychron board in Step 4 so we can verify this file matches your exact keyboard.");
      } else {
        setLog("Ready: " + f.name + (connected ? " (bootloader connected, click button below to flash)" : " (next, click Connect Bootloader)"));
      }
      updateFlashEnabled();
    }

    if (fileInput) {
      fileInput.addEventListener("change", checkCurrentFile);
    }

    if (connectBtn) {
      connectBtn.addEventListener("click", async function () {
        try {
          if (typeof opts.onBeforeConnect === "function") {
            await opts.onBeforeConnect();
          }
          setLog("Opening browser device picker... select STM32 BOOTLOADER or STM32 DFU.");
          var info = await session.connect();
          connected = true;
          if (!currentSelectedBoard) {
            setLog("Connected: " + info.productName + ". Select or detect your Keychron board in Step 4 before flashing.");
          } else {
            setLog("Connected: " + info.productName + ". " + (selectedFile ? "Ready to flash " + selectedFile.name + "." : "Now choose your .bin file above."));
          }
          updateFlashEnabled();
        } catch (err) {
          connected = false;
          updateFlashEnabled();
          if (err && err.name === "NotFoundError") {
            setLog("No bootloader selected. Make sure your keyboard is in Bootloader Mode (lights off) and try again. On Windows, use QMK Toolbox below if nothing appears.");
          } else {
            setLog("Connection note: " + (err && err.message ? err.message : String(err)));
          }
        }
      });
    }

    if (flashBtn) {
      flashBtn.addEventListener("click", async function () {
        if (!selectedFile || !connected) return;
        flashBtn.disabled = true;
        if (connectBtn) connectBtn.disabled = true;
        try {
          setProgress(2);
          setLog("Reading " + selectedFile.name + "...");
          var buf = await selectedFile.arrayBuffer();
          var flashOpts = currentSelectedBoard ? {
            maxFlashBytes: currentSelectedBoard.flash_max_bytes,
            expectedFirstSector: currentSelectedBoard.expected_first_sector,
            boardName: currentSelectedBoard.name
          } : {};
          await session.flashBinary(buf, function (pct, msg) {
            setProgress(pct);
            setLog(msg);
          }, flashOpts);
          connected = false;
        } catch (err) {
          connected = false;
          setProgress(0);
          setLog("Stopped: " + (err && err.message ? err.message : String(err)) + " Reconnect Bootloader Mode before retrying. Your keyboard can always re-enter Bootloader Mode safely.");
        } finally {
          if (connectBtn) connectBtn.disabled = false;
          updateFlashEnabled();
        }
      });
    }

    return { revalidate: checkCurrentFile, releaseSession: releaseSession };
  }

  async function initInstallPage() {
    var cfg = window.SITE_CONFIG || {};
    var browserWarn = document.getElementById("install-browser-warning");
    var winNote = document.getElementById("windows-driver-note");
    var boardSelect = document.getElementById("install-board-select");
    var detectBtn = document.getElementById("install-detect-btn");
    var detectStatus = document.getElementById("install-detect-status");
    var bootBox = document.getElementById("bootloader-instructions");
    var launcherLink = document.getElementById("launcher-backup-link");
    var launcherFallbackLink = document.getElementById("launcher-fallback-link");
    var toolboxLink = document.getElementById("toolbox-fallback-link");
    var supportSlot = document.getElementById("install-support-email");

    if (launcherLink && cfg.keychronLauncherUrl) launcherLink.href = cfg.keychronLauncherUrl;
    if (launcherFallbackLink && cfg.keychronLauncherUrl) launcherFallbackLink.href = cfg.keychronLauncherUrl;
    if (toolboxLink && cfg.qmkToolboxUrl) toolboxLink.href = cfg.qmkToolboxUrl;
    if (supportSlot) {
      supportSlot.innerHTML = cfg.supportEmail && cfg.supportEmail.indexOf("PASTE_") !== 0
        ? '<a href="mailto:' + cfg.supportEmail + '">' + cfg.supportEmail + "</a>"
        : "<code>[PASTE SUPPORT EMAIL]</code>";
    }

    if (browserWarn && !(typeof navigator !== "undefined" && "usb" in navigator)) {
      browserWarn.classList.remove("hidden");
    }

    if (winNote && typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent || "")) {
      winNote.classList.remove("hidden");
    }

    var boards = [];
    try {
      var res = await fetch("data/boards.json");
      var data = await res.json();
      boards = data.supported || [];
    } catch (_err) {
      boards = [];
    }

    var installFlow = null;
    var restoreFlow = null;

    installFlow = wireFlashFlow({
      mode: "install",
      fileInputId: "install-file-input",
      connectBtnId: "install-connect-btn",
      flashBtnId: "install-flash-btn",
      progressBarId: "install-progress-fill",
      logId: "install-flash-log",
      onBeforeConnect: function () {
        return restoreFlow ? restoreFlow.releaseSession() : Promise.resolve();
      }
    });

    restoreFlow = wireFlashFlow({
      mode: "restore",
      fileInputId: "restore-file-input",
      connectBtnId: "restore-connect-btn",
      flashBtnId: "restore-flash-btn",
      progressBarId: "restore-progress-fill",
      logId: "restore-flash-log",
      onBeforeConnect: function () {
        return installFlow ? installFlow.releaseSession() : Promise.resolve();
      }
    });

    function renderBootloader(board) {
      currentSelectedBoard = board || null;
      installFlow.revalidate();
      restoreFlow.revalidate();
      var boardGuardNote = document.getElementById("step-6-board-note");
      if (boardGuardNote) {
        if (board) {
          boardGuardNote.classList.add("hidden");
        } else {
          boardGuardNote.classList.remove("hidden");
        }
      }
      if (!bootBox) return;
      if (!board) {
        bootBox.innerHTML =
          "<p><strong>Standard Keychron method:</strong> Unplug USB, hold <kbd>Esc</kbd>, plug USB back in, then release <kbd>Esc</kbd> after 2 seconds.</p>" +
          "<p style='margin-bottom:0;'><strong>If Esc does not work:</strong> Remove the Spacebar keycap, unplug USB, hold the small round Reset button next to the switch, plug USB back in, then release.</p>";
        return;
      }
      var badge = '<span class="badge ' + (board.status === "verified" ? "badge-verified" : "badge-beta") + '">' + board.status_label + "</span>";
      var expectedFiles = board.autocorrect_file && board.stock_file
        ? "<p style='margin-top:8px;margin-bottom:0;font-size:0.88rem;'><strong>Your bundle files:</strong> Install <code>" + board.autocorrect_file + "</code> in Step 6, or restore <code>" + board.stock_file + "</code> in Step 8.</p>"
        : "";
      bootBox.innerHTML =
        '<p style="margin-bottom:8px;"><strong>' + board.name + "</strong> " + badge + "</p>" +
        "<p><strong>Method 1 (fastest):</strong> " + board.bootloader_primary + "</p>" +
        "<p style='margin-bottom:0;'><strong>Method 2 (reset button):</strong> " + board.bootloader_fallback + "</p>" +
        expectedFiles;
    }

    if (boardSelect) {
      boards.forEach(function (b) {
        var opt = document.createElement("option");
        opt.value = b.slug;
        opt.textContent = b.name + " (" + b.status_label + ")";
        boardSelect.appendChild(opt);
      });
      boardSelect.addEventListener("change", function () {
        var b = boards.find(function (x) { return x.slug === boardSelect.value; });
        renderBootloader(b);
        if (detectStatus && b) {
          detectStatus.textContent = "Selected: " + b.name + ". Bootloader steps below updated.";
        }
      });

      // Pre-select board carried over from product page (?board=slug or sessionStorage)
      var params = new URLSearchParams(window.location.search);
      var initialSlug = params.get("board");
      if (!initialSlug) {
        try { initialSlug = sessionStorage.getItem("selectedKeychronSlug"); } catch (_ignore) {}
      }
      if (initialSlug) {
        var pre = boards.find(function (x) { return x.slug === initialSlug; });
        if (pre) {
          boardSelect.value = pre.slug;
          renderBootloader(pre);
          if (detectStatus) detectStatus.textContent = "Loaded from your board check: " + pre.name + ".";
        } else {
          renderBootloader(null);
        }
      } else {
        renderBootloader(null);
      }
    } else {
      renderBootloader(null);
    }

    if (detectBtn) {
      if (!(typeof navigator !== "undefined" && "hid" in navigator)) {
        detectBtn.disabled = true;
        if (detectStatus) detectStatus.textContent = "USB detection needs Chrome or Edge. Pick your Keychron from the dropdown.";
      } else {
        detectBtn.addEventListener("click", async function () {
          try {
            var devs = await navigator.hid.requestDevice({ filters: [{ vendorId: KEYCHRON_VID }] });
            if (!devs || !devs.length) {
              if (detectStatus) detectStatus.textContent = "No keyboard picked. Select your Keychron from the dropdown instead.";
              return;
            }
            var vid = normHex(devs[0].vendorId);
            var pid = normHex(devs[0].productId);
            var match = boards.find(function (b) { return normHex(b.vid) === vid && normHex(b.pid) === pid; });
            if (match && boardSelect) {
              boardSelect.value = match.slug;
              renderBootloader(match);
              if (detectStatus) detectStatus.textContent = "Detected via USB: " + match.name + ".";
            } else if (detectStatus) {
              detectStatus.textContent = "Unrecognized Keychron device (" + vid + ":" + pid + "). Check the product page board list before flashing.";
            }
          } catch (err) {
            if (detectStatus) {
              detectStatus.textContent = "Could not detect keyboard (" + (err && err.message ? err.message : "permission cancelled") + "). Pick your model from the dropdown.";
            }
          }
        });
      }
    }

    // Step 7: Real hardware confirmation test (no browser JS modifying text)
    var confirmInput = document.getElementById("confirm-try-input");
    var confirmStatus = document.getElementById("confirm-try-status");
    if (confirmInput && confirmStatus) {
      var sawTypo = false;
      var sawAutoFix = false;
      confirmInput.addEventListener("input", function () {
        var val = confirmInput.value;
        if (!val.trim()) {
          sawTypo = false;
          sawAutoFix = false;
          confirmStatus.textContent = "This box has no browser scripts fixing your text, so any correction comes straight from your keyboard.";
          return;
        }
        if (val.toLowerCase().indexOf("teh") !== -1 && !sawAutoFix) {
          sawTypo = true;
        }
        if (sawTypo && val.toLowerCase().indexOf("the ") !== -1 && val.toLowerCase().indexOf("teh") === -1) {
          sawAutoFix = true;
          confirmStatus.textContent = "";
          var pill = document.createElement("span");
          pill.className = "try-pill fixed";
          pill.textContent = "Autocorrect confirmed! Now tap Backspace once to verify instant undo.";
          confirmStatus.appendChild(pill);
          return;
        }
        if (sawAutoFix && val.toLowerCase().indexOf("teh") !== -1) {
          confirmStatus.textContent = "";
          var undoPill = document.createElement("span");
          undoPill.className = "try-pill undone";
          undoPill.textContent = "1-tap Backspace undo confirmed! You are all set.";
          confirmStatus.appendChild(undoPill);
        }
      });
    }
  }

  document.addEventListener("DOMContentLoaded", initInstallPage);
})();
