// Scripted browser typing preview for NuPhy Halo65 HE autocorrect.
// Demonstrates full-speed typo fixes, context-aware fixes, code/name protection, and 1-tap Backspace undo.
(function () {
  "use strict";

  var WORD_FIXES = {
    "lsot": "lost",
    "puiblished": "published",
    "parkng": "parking",
    "spacs": "spaces",
    "wokr": "work",
    "pradtive": "predictive",
    "communcation": "communication",
    "bulkding": "building",
    "wil": "will",
    "teh": "the",
    "hte": "the",
    "taht": "that",
    "thta": "that",
    "adn": "and",
    "nad": "and",
    "thsi": "this",
    "waht": "what",
    "helo": "hello",
    "brwon": "brown",
    "quikc": "quick",
    "qwuick": "quick",
    "visully": "visually",
    "recieve": "receive",
    "recieved": "received",
    "suiddently": "suddenly",
    "sposting": "posting",
    "biug": "big",
    "arelady": "already",
    "grammaticaly": "grammatically",
    "famours": "famous",
    "ahndicapped": "handicapped",
    "occured": "occurred",
    "becuase": "because",
    "beacuse": "because",
    "thier": "their",
    "wiht": "with",
    "wtih": "with",
    "woudl": "would",
    "coudl": "could",
    "shoudl": "should",
    "abotu": "about",
    "baout": "about",
    "jsut": "just",
    "knwo": "know",
    "konw": "know",
    "tyop": "typo",
    "tpyo": "typo",
    "keybaord": "keyboard",
    "keyborad": "keyboard",
    "acutally": "actually",
    "probalby": "probably",
    "probaby": "probably",
    "tommorow": "tomorrow",
    "tomorow": "tomorrow",
    "untill": "until",
    "freind": "friend",
    "beleive": "believe",
    "goverment": "government",
    "enviroment": "environment",
    "sucess": "success",
    "sucessful": "successful",
    "diffrent": "different",
    "immediatly": "immediately",
    "messge": "message",
    "mesage": "message",
    "realy": "really",
    "relly": "really",
    "wrok": "work",
    "wroking": "working",
    "typnig": "typing",
    "tpying": "typing",
    "langauge": "language",
    "calender": "calendar",
    "adress": "address",
    "acommodate": "accommodate",
    "acheive": "achieve",
    "arguement": "argument",
    "begining": "beginning",
    "busines": "business",
    "commited": "committed",
    "concensus": "consensus",
    "embarass": "embarrass",
    "existance": "existence",
    "foriegn": "foreign",
    "guarentee": "guarantee",
    "happend": "happened",
    "independant": "independent",
    "knowlege": "knowledge",
    "maintainance": "maintenance",
    "neccessary": "necessary",
    "occassion": "occasion",
    "persistant": "persistent",
    "priviledge": "privilege",
    "publically": "publicly",
    "recomend": "recommend",
    "refered": "referred",
    "relevent": "relevant",
    "rythm": "rhythm",
    "scheduleing": "scheduling",
    "similiar": "similar",
    "speach": "speech",
    "supercede": "supersede",
    "truely": "truly",
    "wierd": "weird"
  };

  var BIGRAM_RIGHT_CONTEXT = [
    { prev: "different", wrong: "form", next: "the", right: "from" },
    { prev: "industry", wrong: "sand", next: "i", right: "and" },
    { prev: "you", wrong: "sand", next: "i", right: "and" },
    { prev: "me", wrong: "sand", next: "you", right: "and" },
    { prev: "want", wrong: "ot", next: "go", right: "to" },
    { prev: "going", wrong: "ot", next: "the", right: "to" },
    { prev: "in", wrong: "hte", next: "morning", right: "the" }
  ];

  var PROTECTED = {
    "kubectl": true,
    "mkdir": true,
    "chmod": true,
    "grep": true,
    "rsync": true,
    "tmux": true,
    "nvim": true,
    "pnpm": true,
    "vite": true,
    "async": true,
    "const": true,
    "struct": true,
    "usize": true,
    "bhai": true,
    "yaar": true,
    "theek": true,
    "chalo": true,
    "accha": true,
    "kal": true,
    "utkarsh": true,
    "utkarsha": true,
    "keychron": true
  };

  var DELIMS = " \n.,!?;";

  function preserveCase(original, replacement) {
    if (original === original.toUpperCase() && original.length > 1) {
      return replacement.toUpperCase();
    }
    if (original[0] === original[0].toUpperCase()) {
      return replacement[0].toUpperCase() + replacement.slice(1);
    }
    return replacement;
  }

  function looksLikeCodeOrName(token) {
    if (!token) return true;
    if (token.indexOf("_") !== -1 || token.indexOf("-") !== -1 || token.indexOf("/") !== -1 || token.indexOf(".") !== -1) {
      return true;
    }
    if (/[0-9]/.test(token)) return true;
    if (/[a-z][A-Z]/.test(token)) return true;
    if (PROTECTED[token.toLowerCase()]) return true;
    return false;
  }

  function attachTryItBox(inputEl, statusEl, options) {
    if (!inputEl) return null;
    options = options || {};

    var lastFix = null;
    var defaultHint = options.defaultHint ||
      "Press Space. teh becomes the. Backspace undoes a fix.";
    var onEvent = typeof options.onEvent === "function" ? options.onEvent : null;

    function setStatus(kind, text) {
      if (!statusEl) return;
      statusEl.textContent = "";
      if (!kind) {
        var hint = document.createElement("span");
        hint.textContent = defaultHint;
        statusEl.appendChild(hint);
        return;
      }
      var pill = document.createElement("span");
      pill.className = "try-pill " + kind;
      pill.textContent = text;
      statusEl.appendChild(pill);
    }

    function undoLastFix() {
      if (!lastFix || inputEl.selectionStart !== lastFix.fixedCaret || inputEl.selectionEnd !== lastFix.fixedCaret) {
        return false;
      }
      var undoneFrom = lastFix.to;
      var undoneTo = lastFix.from;
      inputEl.value = lastFix.undoVal;
      inputEl.setSelectionRange(lastFix.undoCaret, lastFix.undoCaret);
      lastFix = null;
      var msg = 'Undone with 1 tap of Backspace: back to "' + undoneTo + '" (reverted "' + undoneFrom + '")';
      setStatus("undone", msg);
      if (onEvent) onEvent({ kind: "undone", from: undoneFrom, to: undoneTo, text: msg });
      return true;
    }

    function applyFixAtCursor(delimChar) {
      var pos = inputEl.selectionStart;
      if (pos !== inputEl.selectionEnd) return;
      var val = inputEl.value;
      var beforeDelim = val.slice(0, pos - 1);
      var after = val.slice(pos);

      var match = beforeDelim.match(/([^\s]+)$/);
      if (!match) return;
      var rawToken = match[1];
      var tokenStart = beforeDelim.length - rawToken.length;

      var leadMatch = rawToken.match(/^([("'\[{]*)(.*?)([)"'\]}]*)$/);
      if (!leadMatch) return;
      var lead = leadMatch[1];
      var core = leadMatch[2];
      var trail = leadMatch[3];

      if (looksLikeCodeOrName(core)) {
        if (PROTECTED[core.toLowerCase()] || core.indexOf("_") !== -1 || /[a-z][A-Z]/.test(core)) {
          var keptMsg = 'Left alone: "' + core + '" (code, command, or name)';
          setStatus("kept", keptMsg);
          if (onEvent) onEvent({ kind: "kept", token: core, text: keptMsg });
          lastFix = null;
        }
        return false;
      }

      var lower = core.toLowerCase();

      // 1. Right-context real-word fix
      var tokensBefore = beforeDelim.slice(0, tokenStart).trim().split(/\s+/).filter(Boolean);
      if (tokensBefore.length >= 2) {
        var wPrev2 = tokensBefore[tokensBefore.length - 2].replace(/[^a-zA-Z]/g, "").toLowerCase();
        var wPrev1Raw = tokensBefore[tokensBefore.length - 1];
        var wPrev1 = wPrev1Raw.replace(/[^a-zA-Z]/g, "").toLowerCase();
        for (var i = 0; i < BIGRAM_RIGHT_CONTEXT.length; i++) {
          var r = BIGRAM_RIGHT_CONTEXT[i];
          if (wPrev2 === r.prev && wPrev1 === r.wrong && lower === r.next) {
            var searchFrom = Math.max(0, tokenStart - 1);
            var idx = beforeDelim.lastIndexOf(wPrev1Raw, searchFrom);
            if (idx !== -1 && idx + wPrev1Raw.length <= tokenStart) {
              var replaced = preserveCase(wPrev1Raw, r.right);
              var newBefore = beforeDelim.slice(0, idx) + replaced + beforeDelim.slice(idx + wPrev1Raw.length);
              var nextVal = newBefore + delimChar + after;
              var newCaret = newBefore.length + 1;
              inputEl.value = nextVal;
              inputEl.setSelectionRange(newCaret, newCaret);
              lastFix = {
                undoVal: val,
                undoCaret: pos,
                fixedCaret: newCaret,
                from: wPrev1Raw,
                to: replaced
              };
              var ctxMsg = 'Context fix: "' + wPrev1Raw + '" -> "' + replaced + '" (tap Backspace now to undo)';
              setStatus("fixed", ctxMsg);
              if (onEvent) onEvent({ kind: "fixed", from: wPrev1Raw, to: replaced, text: ctxMsg });
              return true;
            }
          }
        }
      }

      // 2. Direct typo fix
      if (WORD_FIXES[lower] && WORD_FIXES[lower] !== lower) {
        var fixedCore = preserveCase(core, WORD_FIXES[lower]);
        var fixedToken = lead + fixedCore + trail;
        var updated = beforeDelim.slice(0, tokenStart) + fixedToken + delimChar + after;
        var caret = tokenStart + fixedToken.length + 1;
        inputEl.value = updated;
        inputEl.setSelectionRange(caret, caret);
        lastFix = {
          undoVal: val,
          undoCaret: pos,
          fixedCaret: caret,
          from: core,
          to: fixedCore
        };
        var fixMsg = 'Fixed: "' + core + '" -> "' + fixedCore + '" (tap Backspace now to undo)';
        setStatus("fixed", fixMsg);
        if (onEvent) onEvent({ kind: "fixed", from: core, to: fixedCore, text: fixMsg });
        return true;
      }

      lastFix = null;
      return false;
    }

    var timerId = null;
    var playing = false;
    var programmaticFocus = false;

    function stopPlayback(fromUser) {
      var wasPlaying = playing;
      if (timerId) {
        clearTimeout(timerId);
        timerId = null;
      }
      playing = false;
      if (fromUser && wasPlaying && typeof options.onUserInterrupt === "function") {
        options.onUserInterrupt();
      }
    }

    inputEl.addEventListener("mousedown", function () {
      if (playing) stopPlayback(true);
    });

    inputEl.addEventListener("focus", function () {
      if (playing && !programmaticFocus) stopPlayback(true);
    });

    inputEl.addEventListener("paste", function () {
      if (playing) stopPlayback(true);
    });

    inputEl.addEventListener("beforeinput", function (e) {
      if (playing) stopPlayback(true);
      if (e && e.inputType === "deleteContentBackward" && undoLastFix()) {
        e.preventDefault();
      }
    });

    inputEl.addEventListener("keydown", function (e) {
      if (playing) stopPlayback(true);
      if (e.key === "Backspace" && undoLastFix()) {
        e.preventDefault();
        return;
      }
      if (e.key !== "Shift" && e.key !== "Control" && e.key !== "Alt" && e.key !== "Meta" && e.key !== "Backspace") {
        lastFix = null;
      }
    });

    inputEl.addEventListener("input", function (e) {
      if (playing) stopPlayback(true);
      if (e && e.inputType && e.inputType.indexOf("delete") === 0) return;
      var pos = inputEl.selectionStart;
      if (!pos || pos !== inputEl.selectionEnd) return;
      var ch = inputEl.value.charAt(pos - 1);
      if (DELIMS.indexOf(ch) !== -1) {
        applyFixAtCursor(ch);
      }
    });

    function playSequence(steps, seqOpts) {
      seqOpts = seqOpts || {};
      stopPlayback();
      playing = true;
      inputEl.value = "";
      if (seqOpts.focusInput) {
        programmaticFocus = true;
        inputEl.focus();
        programmaticFocus = false;
      }
      lastFix = null;
      setStatus(null, "");

      var charDelay = typeof seqOpts.charDelayMs === "number" ? seqOpts.charDelayMs : 55;
      var stepIdx = 0;
      var charIdx = 0;

      function nextTick() {
        if (!playing) return;
        if (stepIdx >= steps.length) {
          playing = false;
          timerId = null;
          if (typeof seqOpts.onComplete === "function") seqOpts.onComplete();
          return;
        }
        var cur = steps[stepIdx];
        if (cur.type === "label") {
          if (typeof seqOpts.onStepLabel === "function") seqOpts.onStepLabel(cur.text);
          stepIdx += 1;
          timerId = setTimeout(nextTick, 120);
          return;
        }
        if (cur.type === "pause") {
          stepIdx += 1;
          timerId = setTimeout(nextTick, cur.ms || 500);
          return;
        }
        if (cur.type === "backspace") {
          undoLastFix();
          stepIdx += 1;
          timerId = setTimeout(nextTick, cur.afterMs || 550);
          return;
        }
        if (cur.type === "text") {
          var str = cur.value || "";
          if (charIdx >= str.length) {
            charIdx = 0;
            stepIdx += 1;
            timerId = setTimeout(nextTick, 100);
            return;
          }
          var ch = str.charAt(charIdx);
          charIdx += 1;
          inputEl.value = inputEl.value + ch;
          var p = inputEl.value.length;
          inputEl.setSelectionRange(p, p);
          var didFix = false;
          if (DELIMS.indexOf(ch) !== -1) {
            didFix = !!applyFixAtCursor(ch);
          }
          timerId = setTimeout(nextTick, didFix ? Math.max(charDelay * 4, 240) : charDelay);
          return;
        }
        stepIdx += 1;
        timerId = setTimeout(nextTick, 40);
      }

      nextTick();
    }

    function typePreset(text) {
      playSequence([{ type: "text", value: text }], { charDelayMs: 55, focusInput: true });
    }

    setStatus(null, "");
    return {
      typePreset: typePreset,
      playSequence: playSequence,
      stop: stopPlayback,
      isPlaying: function () { return playing; },
      clear: function () {
        stopPlayback();
        inputEl.value = "";
        lastFix = null;
        setStatus(null, "");
        inputEl.focus();
      }
    };
  }

  window.TryItDemo = {
    attach: attachTryItBox
  };
})();
