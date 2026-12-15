// Pre-checkout WebHID Keychron board checker + searchable model dropdown + $8 Gumroad buy gate.
(function () {
  "use strict";

  var KEYCHRON_VID = 0x3434;

  function normHex(val) {
    if (val === null || typeof val === "undefined") return null;
    if (typeof val === "number") {
      return "0x" + val.toString(16).toLowerCase().padStart(4, "0");
    }
    var s = String(val).trim().toLowerCase();
    if (!s.startsWith("0x")) {
      var n = parseInt(s, 16);
      if (isNaN(n)) return null;
      return "0x" + n.toString(16).padStart(4, "0");
    }
    return "0x" + s.slice(2).padStart(4, "0");
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatEmailHtml(email) {
    if (!email || email.indexOf("PASTE_") === 0) {
      return "<code>[PASTE SUPPORT EMAIL]</code>";
    }
    var safe = escapeHtml(email);
    return '<a href="mailto:' + safe + '">' + safe + "</a>";
  }

  async function initBoardChecker() {
    var cfg = window.SITE_CONFIG || {};
    var detectBtn = document.getElementById("webhid-check-btn");
    var selectEl = document.getElementById("board-select");
    var resultEl = document.getElementById("checker-result");
    var buyBtn = document.getElementById("gumroad-buy-btn");
    var buyHintEl = document.getElementById("buy-gate-hint");
    var directoryEl = document.getElementById("board-directory");
    var unsupportedListEl = document.getElementById("unsupported-list");
    var browserNoteEl = document.getElementById("webhid-browser-note");
    var countBadgeEl = document.getElementById("supported-count-text");
    var installLinks = document.querySelectorAll('a[href^="install.html"]');

    if (!selectEl || !resultEl) return;

    var data;
    try {
      var res = await fetch("data/boards.json");
      data = await res.json();
    } catch (_err) {
      resultEl.className = "result-box unsupported";
      resultEl.innerHTML = "<p style='margin:0;'>Could not load the Keychron board list. Run a local web server (<code>python3 -m http.server 8000</code>) to preview locally.</p>";
      return;
    }

    if (countBadgeEl) {
      countBadgeEl.textContent = data.supported_count + " wired Keychron boards (" + data.verified_count + " tested on hardware, " + data.beta_count + " in beta)";
    }

    var allBoards = [];
    data.supported.forEach(function (b) { allBoards.push(b); });
    data.unsupported.forEach(function (b) { allBoards.push(b); });

    var optSupported = document.createElement("optgroup");
    optSupported.label = "Supported wired Keychron boards (" + data.supported.length + ")";
    data.supported.forEach(function (b) {
      var opt = document.createElement("option");
      opt.value = b.slug;
      opt.textContent = b.name + " (" + b.status_label + ")";
      optSupported.appendChild(opt);
    });
    selectEl.appendChild(optSupported);

    var optUnsupported = document.createElement("optgroup");
    optUnsupported.label = "Not supported yet";
    data.unsupported.forEach(function (b) {
      var opt = document.createElement("option");
      opt.value = b.slug;
      opt.textContent = b.name + " (Not supported yet)";
      optUnsupported.appendChild(opt);
    });

    var optWireless = document.createElement("option");
    optWireless.value = "__wireless_pro_max__";
    optWireless.textContent = "Wireless Keychron Pro / Max (Bluetooth / 2.4 GHz: Q1 Pro, Q1 Max, V1 Max, K2 Pro, etc.)";
    optUnsupported.appendChild(optWireless);

    var optOther = document.createElement("option");
    optOther.value = "__other_keychron__";
    optOther.textContent = "Another Keychron model not listed here";
    optUnsupported.appendChild(optOther);

    selectEl.appendChild(optUnsupported);

    if (directoryEl) {
      var groups = { "Q": [], "V": [], "C Pro": [] };
      data.supported.forEach(function (b) {
        if (!groups[b.series]) groups[b.series] = [];
        groups[b.series].push(b);
      });
      var order = ["Q", "V", "C Pro"];
      directoryEl.innerHTML = "";
      order.forEach(function (series) {
        var items = groups[series] || [];
        if (!items.length) return;
        var card = document.createElement("div");
        card.className = "series-card";
        var h3 = document.createElement("h3");
        h3.textContent = "Keychron " + series + " Series (" + items.length + ")";
        card.appendChild(h3);

        var ul = document.createElement("ul");
        ul.className = "board-list";
        items.forEach(function (b) {
          var li = document.createElement("li");
          var nameSpan = document.createElement("span");
          nameSpan.textContent = b.name.replace(/^Keychron\s+/, "");
          var badge = document.createElement("span");
          badge.className = "badge " + (b.status === "verified" ? "badge-verified" : "badge-beta");
          badge.textContent = b.status_label;
          li.appendChild(nameSpan);
          li.appendChild(badge);
          ul.appendChild(li);
        });
        card.appendChild(ul);
        directoryEl.appendChild(card);
      });
    }

    if (unsupportedListEl) {
      var names = data.unsupported.map(function (u) { return u.name; }).join(", ");
      unsupportedListEl.textContent = "Not supported yet: " + names + ". Wired C1/C2/C3 Pro entries cover RGB models only. " + data.wireless_note;
    }

    function rememberSelectedBoard(slug) {
      try {
        if (slug) {
          sessionStorage.setItem("selectedKeychronSlug", slug);
        } else {
          sessionStorage.removeItem("selectedKeychronSlug");
        }
      } catch (_ignore) {}
      installLinks.forEach(function (a) {
        var base = a.getAttribute("href").split("?")[0].split("#")[0];
        var hash = a.getAttribute("href").indexOf("#") !== -1 ? "#" + a.getAttribute("href").split("#")[1] : "";
        a.setAttribute("href", slug ? base + "?board=" + encodeURIComponent(slug) + hash : base + hash);
      });
    }

    function setBuyUnlocked(unlocked, boardName) {
      if (!buyBtn) return;
      var hasRealGumroad = cfg.gumroadUrl && cfg.gumroadUrl.indexOf("PASTE_") !== 0;
      if (unlocked) {
        buyBtn.classList.remove("is-disabled");
        buyBtn.removeAttribute("aria-disabled");
        if (hasRealGumroad) {
          buyBtn.href = cfg.gumroadUrl;
          buyBtn.target = "_blank";
          buyBtn.rel = "noopener noreferrer";
          buyBtn.textContent = "Buy for " + (cfg.priceDisplay || "$8") + " on Gumroad";
        } else {
          buyBtn.href = "#gumroad-checkout";
          buyBtn.removeAttribute("target");
          buyBtn.textContent = "Buy for " + (cfg.priceDisplay || "$8") + " on Gumroad";
        }
        if (buyHintEl) {
          buyHintEl.innerHTML = hasRealGumroad
            ? "Confirmed for <strong>" + escapeHtml(boardName) + "</strong>. Includes both the autocorrect firmware and the official stock Keychron restore file."
            : "Confirmed for <strong>" + escapeHtml(boardName) + "</strong>. Gumroad checkout link will be active here as soon as the listing goes live.";
        }
      } else {
        buyBtn.classList.add("is-disabled");
        buyBtn.setAttribute("aria-disabled", "true");
        buyBtn.href = "#check-board";
        buyBtn.removeAttribute("target");
        buyBtn.textContent = "Check your Keychron first to unlock (" + (cfg.priceDisplay || "$8") + ")";
        if (buyHintEl) {
          buyHintEl.textContent = "Checkout stays locked until your Keychron model is confirmed supported so nobody pays for an unsupported board.";
        }
      }
    }

    function renderBoardResult(board, detectedVia) {
      if (!board) {
        resultEl.className = "result-box";
        resultEl.innerHTML = "<p style='margin:0;'>Plug in your wired Keychron and click <strong>Check My Keyboard</strong>, or pick your model from the menu above.</p>";
        rememberSelectedBoard("");
        setBuyUnlocked(false, "");
        return;
      }

      var viaTag = detectedVia ? ' <span style="font-size:0.84rem;color:var(--ink-soft);">(' + escapeHtml(detectedVia) + ")</span>" : "";
      var safeName = escapeHtml(board.name);

      if (board.status === "verified") {
        resultEl.className = "result-box verified";
        resultEl.innerHTML =
          '<p style="margin:0 0 8px;"><span class="badge badge-verified">Supported: Tested on hardware</span>' + viaTag + "</p>" +
          '<p style="margin:0 0 8px;"><strong>' + safeName + "</strong> is supported and tested on a real keyboard.</p>" +
          '<p style="margin:0;font-size:0.92rem;">Your ' + escapeHtml(cfg.priceDisplay || "$8") + " bundle includes both the autocorrect firmware and the official stock Keychron restore file, plus the browser install and restore page. VIA and Keychron Launcher keep working for keymaps, macros, and lighting (the Launcher Debounce panel is not included).</p>";
        rememberSelectedBoard(board.slug);
        setBuyUnlocked(true, board.name);
        return;
      }

      if (board.status === "beta") {
        resultEl.className = "result-box beta";
        resultEl.innerHTML =
          '<p style="margin:0 0 8px;"><span class="badge badge-beta">Supported: Beta</span>' + viaTag + "</p>" +
          '<p style="margin:0 0 8px;"><strong>' + safeName + "</strong> is supported in Beta.</p>" +
          '<p style="margin:0;font-size:0.92rem;">Prepared specifically for this model, keeps VIA and Keychron Launcher working (without the Debounce panel), and bundles the official stock Keychron restore file so you can switch back anytime. If you spot any quirk, email ' + formatEmailHtml(cfg.supportEmail) + " for a quick fix or refund.</p>";
        rememberSelectedBoard(board.slug);
        setBuyUnlocked(true, board.name);
        return;
      }

      resultEl.className = "result-box unsupported";
      resultEl.innerHTML =
        '<p style="margin:0 0 8px;"><span class="badge badge-unsupported">Not supported yet</span>' + viaTag + "</p>" +
        '<p style="margin:0 0 8px;"><strong>' + safeName + "</strong> is not supported yet, so checkout stays locked.</p>" +
        '<p style="margin:0;font-size:0.92rem;">' + escapeHtml(board.reason || data.wireless_note) + " Want this Keychron model added next? Email " + formatEmailHtml(cfg.supportEmail) + " with your exact Keychron model name.</p>";
      rememberSelectedBoard("");
      setBuyUnlocked(false, "");
    }

    selectEl.addEventListener("change", function () {
      var val = selectEl.value;
      if (!val) {
        renderBoardResult(null, "");
        return;
      }
      if (val === "__wireless_pro_max__") {
        renderBoardResult({
          name: "Wireless Keychron Pro / Max model",
          status: "unsupported",
          reason: data.wireless_note
        }, "selected from list");
        return;
      }
      if (val === "__other_keychron__") {
        renderBoardResult({
          name: "Unlisted Keychron model",
          status: "unsupported",
          reason: "This Keychron model is not in the current 22-board wired bundle yet."
        }, "selected from list");
        return;
      }
      var match = allBoards.find(function (b) { return b.slug === val; });
      renderBoardResult(match, "selected from list");
    });

    var hasWebHID = typeof navigator !== "undefined" && "hid" in navigator;
    if (!hasWebHID && browserNoteEl) {
      browserNoteEl.classList.remove("hidden");
    }
    if (detectBtn) {
      if (!hasWebHID) {
        detectBtn.disabled = true;
        detectBtn.title = "Automatic detection requires Google Chrome or Microsoft Edge on desktop.";
      } else {
        detectBtn.addEventListener("click", async function () {
          try {
            var devices = await navigator.hid.requestDevice({
              filters: [{ vendorId: KEYCHRON_VID }]
            });
            if (!devices || !devices.length) return;
            var dev = devices[0];
            var vid = normHex(dev.vendorId);
            var pid = normHex(dev.productId);
            var matched = allBoards.find(function (b) {
              return normHex(b.vid) === vid && normHex(b.pid) === pid;
            });
            if (matched) {
              selectEl.value = matched.slug;
              renderBoardResult(matched, "detected via USB");
            } else {
              selectEl.value = "__other_keychron__";
              renderBoardResult({
                name: (dev.productName || "Keychron keyboard") + " (" + vid + ":" + pid + ")",
                status: "unsupported",
                reason: "Your plugged-in Keychron model is not in the current 22-board wired bundle yet. " + data.wireless_note
              }, "detected via USB");
            }
          } catch (err) {
            if (err && err.name === "NotAllowedError") return;
            resultEl.className = "result-box";
            resultEl.innerHTML = "<p style='margin:0;'>Could not read USB device in this browser window. Make sure your Keychron is switched to wired Cable mode, or select your model from the dropdown above.</p>";
          }
        });
      }
    }

    if (buyBtn) {
      buyBtn.addEventListener("click", function (e) {
        if (buyBtn.classList.contains("is-disabled")) {
          e.preventDefault();
          selectEl.focus();
          return;
        }
        if (!cfg.gumroadUrl || cfg.gumroadUrl.indexOf("PASTE_") === 0) {
          e.preventDefault();
          if (buyHintEl) {
            buyHintEl.textContent = "Checkout link is not live in this local preview yet. Paste your Gumroad link into js/site-config.js before publishing.";
          }
        }
      });
    }

    renderBoardResult(null, "");
  }

  document.addEventListener("DOMContentLoaded", initBoardChecker);
})();
