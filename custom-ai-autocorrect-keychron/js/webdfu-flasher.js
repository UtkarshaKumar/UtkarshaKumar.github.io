// Browser WebUSB DFU flasher for wired Keychron STM32 keyboards (Chrome / Edge).
// Strictly user-initiated: never flashes automatically on load or device connect.
// Implements ST AN3156 DfuSe protocol with ARM vector-table validation, real USB wTransferSize
// detection, STM32L432 128 KB physical flash cap (protecting against the 256 KB die-descriptor lie),
// and bootloader sector-geometry verification against the selected board.
(function () {
  "use strict";

  var ST_DFU_VID = 0x0483;
  var ST_DFU_PID = 0xdf11;

  var USB_GET_DESCRIPTOR = 6;
  var USB_DESC_CONFIGURATION = 2;
  var USB_DESC_DFU_FUNCTIONAL = 0x21;

  var DFU_DNLOAD = 1;
  var DFU_GETSTATUS = 3;
  var DFU_CLRSTATUS = 4;
  var DFU_ABORT = 6;

  var STATE_DFU_IDLE = 2;
  var STATE_DFU_DNLOAD_SYNC = 3;
  var STATE_DFU_DNLOAD_BUSY = 4;
  var STATE_DFU_DNLOAD_IDLE = 5;
  var STATE_DFU_MANIFEST = 7;
  var STATE_DFU_ERROR = 10;

  var DFUSE_SET_ADDRESS = 0x21;
  var DFUSE_ERASE_SECTOR = 0x41;

  var L432_SAFE_MAX_BYTES = 126976; // STM32L432KB physical 128 KB minus 4 KB emulated EEPROM
  var DEFAULT_XFER_SIZE = 1024;
  var MAX_XFER_SIZE = 2048;

  var externalAdapter = null;

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function parseDfuSeDescriptor(desc) {
    if (!desc || !desc.startsWith("@")) return null;
    var slashIdx = desc.indexOf("/");
    if (slashIdx === -1) return null;
    var name = desc.substring(1, slashIdx).trim();
    var rest = desc.substring(slashIdx);
    var mult = { " ": 1, "B": 1, "K": 1024, "M": 1048576 };
    var segments = [];
    var blockRe = /\/\s*(0x[0-9a-fA-F]{1,8})\s*\/(\s*[0-9]+\s*\*\s*[0-9]+\s?[ BKM]\s*[abcdefg]\s*,?\s*)+/g;
    var bm;
    while ((bm = blockRe.exec(rest)) !== null) {
      var addr = parseInt(bm[1], 16);
      var segRe = /([0-9]+)\s*\*\s*([0-9]+)\s?([ BKM])\s*([abcdefg])\s*,?\s*/g;
      var sm;
      while ((sm = segRe.exec(bm[0])) !== null) {
        var count = parseInt(sm[1], 10);
        var size = parseInt(sm[2], 10) * mult[sm[3]];
        var prop = sm[4].charCodeAt(0) - 97 + 1;
        segments.push({
          start: addr,
          end: addr + count * size,
          sectorSize: size,
          readable: (prop & 1) !== 0,
          erasable: (prop & 2) !== 0,
          writable: (prop & 4) !== 0
        });
        addr += count * size;
      }
    }
    return segments.length ? { name: name, segments: segments } : null;
  }

  function findSegment(memoryInfo, addr) {
    for (var i = 0; i < memoryInfo.segments.length; i++) {
      var seg = memoryInfo.segments[i];
      if (seg.start <= addr && addr < seg.end) return seg;
    }
    return null;
  }

  // Verify the binary begins with a valid STM32 Cortex-M4 ARM vector table before erasing flash.
  function validateArmBinary(arrayBuffer) {
    if (!arrayBuffer || arrayBuffer.byteLength < 1024) {
      return {
        ok: false,
        msg: "Selected file looks empty or too small. Choose a .bin firmware file from your unzipped bundle."
      };
    }
    var view = new DataView(arrayBuffer);
    var initialSp = view.getUint32(0, true);
    var resetHandler = view.getUint32(4, true);
    var spOk = initialSp >= 0x20000000 && initialSp <= 0x20040000;
    var resetOk = resetHandler >= 0x08000000 && resetHandler <= 0x08040000 && ((resetHandler & 1) === 1);
    if (!spOk || !resetOk) {
      return {
        ok: false,
        msg: "This file does not look like valid Keychron keyboard firmware. Make sure you unzipped your download and picked a .bin file for your board."
      };
    }
    return { ok: true, msg: "" };
  }

  // Cross-check the file size and connected bootloader sector geometry against the selected board.
  function checkBoardCompatibility(memoryInfo, totalLen, opts) {
    opts = opts || {};
    var seg0 = memoryInfo && memoryInfo.segments && memoryInfo.segments[0];
    if (!seg0 || seg0.start !== 0x08000000) {
      return {
        ok: false,
        msg: "Connected bootloader reported an unexpected flash start address. Use the QMK Toolbox fallback below so nothing is guessed."
      };
    }

    // Cross-check uniform 2 KB pages (STM32L432) vs 16 KB first sector (STM32F401).
    if (opts.expectedFirstSector && seg0.sectorSize !== opts.expectedFirstSector) {
      return {
        ok: false,
        msg: "Connected keyboard hardware does not match " + (opts.boardName || "the board you selected in Step 4") + ". Double-check Step 4 and pick the matching .bin file before flashing."
      };
    }

    // Protect STM32L432KB boards whose USB bootloader reports 256 KB (128 * 2 KB) on a physical 128 KB chip.
    var isL432Signature = memoryInfo.segments.length === 1 && seg0.sectorSize === 2048;
    var effectiveMax = opts.maxFlashBytes || (isL432Signature ? L432_SAFE_MAX_BYTES : null);
    if (effectiveMax && totalLen > effectiveMax) {
      return {
        ok: false,
        msg: "Selected .bin file is too large for this keyboard. Check that you picked the exact matching Keychron model from your unzipped bundle."
      };
    }

    var lastSeg = findSegment(memoryInfo, seg0.start + totalLen - 1);
    if (!lastSeg || !lastSeg.writable) {
      return {
        ok: false,
        msg: "Selected .bin file does not fit your connected keyboard's memory. Check that you picked the right Keychron model's file."
      };
    }
    return { ok: true, msg: "" };
  }

  function parseDfuTransferSize(configBytes) {
    if (!configBytes || configBytes.byteLength < 9) return DEFAULT_XFER_SIZE;
    var view = new DataView(configBytes.buffer, configBytes.byteOffset, configBytes.byteLength);
    var offset = 0;
    while (offset + 2 <= view.byteLength) {
      var bLength = view.getUint8(offset);
      var bType = view.getUint8(offset + 1);
      if (bLength < 2 || offset + bLength > view.byteLength) break;
      if (bType === USB_DESC_DFU_FUNCTIONAL && bLength >= 7) {
        var wTransferSize = view.getUint16(offset + 5, true);
        if (wTransferSize >= 64 && wTransferSize <= MAX_XFER_SIZE) {
          return wTransferSize;
        }
      }
      offset += bLength;
    }
    return DEFAULT_XFER_SIZE;
  }

  async function readTransferSize(device) {
    try {
      var hdr = await device.controlTransferIn({
        requestType: "standard",
        recipient: "device",
        request: USB_GET_DESCRIPTOR,
        value: (USB_DESC_CONFIGURATION << 8) | 0,
        index: 0
      }, 9);
      if (hdr.status !== "ok" || !hdr.data || hdr.data.byteLength < 4) return DEFAULT_XFER_SIZE;
      var totalLen = hdr.data.getUint16(2, true);
      if (totalLen < 9 || totalLen > 1024) return DEFAULT_XFER_SIZE;
      var full = await device.controlTransferIn({
        requestType: "standard",
        recipient: "device",
        request: USB_GET_DESCRIPTOR,
        value: (USB_DESC_CONFIGURATION << 8) | 0,
        index: 0
      }, totalLen);
      if (full.status !== "ok" || !full.data) return DEFAULT_XFER_SIZE;
      return parseDfuTransferSize(full.data);
    } catch (_err) {
      return DEFAULT_XFER_SIZE;
    }
  }

  function findDfuInterface(device) {
    if (!device.configuration) return null;
    var ifaces = device.configuration.interfaces;
    var fallback = null;
    for (var i = 0; i < ifaces.length; i++) {
      var iface = ifaces[i];
      for (var j = 0; j < iface.alternates.length; j++) {
        var alt = iface.alternates[j];
        if (alt.interfaceClass === 0xfe && alt.interfaceSubclass === 0x01) {
          var cand = {
            interfaceNumber: iface.interfaceNumber,
            alternateSetting: alt.alternateSetting,
            name: alt.interfaceName || ""
          };
          if (alt.interfaceName && alt.interfaceName.indexOf("Internal Flash") !== -1) {
            return cand;
          }
          if (alt.alternateSetting === 0 && !fallback) {
            fallback = cand;
          }
        }
      }
    }
    return fallback;
  }

  async function controlIn(device, ifaceNum, request, value, length) {
    var result = await device.controlTransferIn({
      requestType: "class",
      recipient: "interface",
      request: request,
      value: value,
      index: ifaceNum
    }, length);
    if (result.status !== "ok") {
      throw new Error("USB read failed (" + result.status + ").");
    }
    return result.data;
  }

  async function controlOut(device, ifaceNum, request, value, data) {
    var result = await device.controlTransferOut({
      requestType: "class",
      recipient: "interface",
      request: request,
      value: value,
      index: ifaceNum
    }, data || new ArrayBuffer(0));
    if (result.status !== "ok") {
      throw new Error("USB write failed (" + result.status + ").");
    }
    return result.bytesWritten;
  }

  async function getStatus(device, ifaceNum) {
    var view = await controlIn(device, ifaceNum, DFU_GETSTATUS, 0, 6);
    var status = view.getUint8(0);
    var pollTimeout = view.getUint8(1) | (view.getUint8(2) << 8) | (view.getUint8(3) << 16);
    var state = view.getUint8(4);
    return { status: status, pollTimeout: pollTimeout, state: state };
  }

  async function clearAndAbortToIdle(device, ifaceNum) {
    var st = await getStatus(device, ifaceNum);
    if (st.state === STATE_DFU_ERROR) {
      await controlOut(device, ifaceNum, DFU_CLRSTATUS, 0);
      st = await getStatus(device, ifaceNum);
    }
    if (st.state !== STATE_DFU_IDLE) {
      await controlOut(device, ifaceNum, DFU_ABORT, 0);
      st = await getStatus(device, ifaceNum);
    }
    return st;
  }

  async function pollUntil(device, ifaceNum, predicate) {
    var st = await getStatus(device, ifaceNum);
    var tries = 0;
    while (!predicate(st.state) && st.state !== STATE_DFU_ERROR) {
      if (tries++ > 250) {
        throw new Error("Timed out waiting for keyboard bootloader.");
      }
      await sleep(Math.max(st.pollTimeout, 5));
      st = await getStatus(device, ifaceNum);
    }
    if (st.state === STATE_DFU_ERROR || st.status !== 0) {
      throw new Error("Bootloader reported error status " + st.status + " (state " + st.state + ").");
    }
    return st;
  }

  // Per ST AN3156, DfuSe Set Address (0x21) and Erase (0x41) transition DNLOAD_SYNC -> DNLOAD_BUSY -> DNLOAD_IDLE.
  async function dfuseCommand(device, ifaceNum, cmd, address) {
    var payload = new ArrayBuffer(5);
    var view = new DataView(payload);
    view.setUint8(0, cmd);
    view.setUint32(1, address, true);
    await controlOut(device, ifaceNum, DFU_DNLOAD, 0, payload);
    await pollUntil(device, ifaceNum, function (s) {
      return s === STATE_DFU_DNLOAD_IDLE;
    });
  }

  function createSession() {
    var usbDevice = null;
    var dfuIface = null;
    var memoryInfo = null;
    var xferSize = DEFAULT_XFER_SIZE;

    async function disconnect() {
      if (usbDevice) {
        try {
          if (dfuIface) await usbDevice.releaseInterface(dfuIface.interfaceNumber);
        } catch (_ignoreRelease) {}
        try {
          await usbDevice.close();
        } catch (_ignoreClose) {}
      }
      usbDevice = null;
      dfuIface = null;
      memoryInfo = null;
      xferSize = DEFAULT_XFER_SIZE;
    }

    async function connect() {
      if (externalAdapter && typeof externalAdapter.connect === "function") {
        return externalAdapter.connect();
      }
      if (!navigator.usb) {
        throw new Error("WebUSB is not available in this browser. Open this page in Google Chrome or Microsoft Edge.");
      }
      await disconnect();
      usbDevice = await navigator.usb.requestDevice({
        filters: [{ vendorId: ST_DFU_VID, productId: ST_DFU_PID }]
      });
      try {
        await usbDevice.open();
        if (!usbDevice.configuration) {
          await usbDevice.selectConfiguration(1);
        }
        dfuIface = findDfuInterface(usbDevice);
        if (!dfuIface) {
          throw new Error("Connected USB device did not expose a keyboard bootloader interface.");
        }
        await usbDevice.claimInterface(dfuIface.interfaceNumber);
        await usbDevice.selectAlternateInterface(dfuIface.interfaceNumber, dfuIface.alternateSetting);
        memoryInfo = parseDfuSeDescriptor(dfuIface.name);
        if (!memoryInfo) {
          throw new Error("Could not read your keyboard's flash layout from the browser. Please use the QMK Toolbox fallback below so nothing is guessed.");
        }
        xferSize = await readTransferSize(usbDevice);
        await clearAndAbortToIdle(usbDevice, dfuIface.interfaceNumber);
        return {
          productName: usbDevice.productName || "Keychron Bootloader",
          descriptorName: dfuIface.name,
          transferSize: xferSize,
          firstSectorSize: memoryInfo.segments[0].sectorSize
        };
      } catch (err) {
        await disconnect();
        throw err;
      }
    }

    async function flashBinary(arrayBuffer, onProgress, opts) {
      if (externalAdapter && typeof externalAdapter.flashBinary === "function") {
        return externalAdapter.flashBinary(arrayBuffer, onProgress, opts);
      }
      if (!usbDevice || !usbDevice.opened || !dfuIface || !memoryInfo) {
        throw new Error("Connect your keyboard in Bootloader Mode first.");
      }

      var report = typeof onProgress === "function" ? onProgress : function () {};

      try {
        var binCheck = validateArmBinary(arrayBuffer);
        if (!binCheck.ok) {
          throw new Error(binCheck.msg);
        }

        var totalLen = arrayBuffer.byteLength;
        var compatCheck = checkBoardCompatibility(memoryInfo, totalLen, opts);
        if (!compatCheck.ok) {
          throw new Error(compatCheck.msg);
        }

        var startAddress = memoryInfo.segments[0].start;
        await clearAndAbortToIdle(usbDevice, dfuIface.interfaceNumber);

        // 1. Erase only required sectors using parsed DfuSe memory map
        report(5, "Erasing old firmware...");
        var addr = startAddress;
        var endAddr = startAddress + totalLen;
        while (addr < endAddr) {
          var seg = findSegment(memoryInfo, addr);
          if (!seg) {
            throw new Error("Memory layout ended unexpectedly during erase. Use QMK Toolbox fallback.");
          }
          var sectorIdx = Math.floor((addr - seg.start) / seg.sectorSize);
          var sectorStart = seg.start + sectorIdx * seg.sectorSize;
          if (seg.erasable) {
            await dfuseCommand(usbDevice, dfuIface.interfaceNumber, DFUSE_ERASE_SECTOR, sectorStart);
          }
          addr = sectorStart + seg.sectorSize;
          var erasePct = 5 + Math.min(35, Math.round(((addr - startAddress) / totalLen) * 35));
          report(erasePct, "Erasing keyboard memory...");
        }

        // 2. Write firmware chunks using negotiated wTransferSize
        report(40, "Writing firmware to keyboard...");
        var offset = 0;
        var writeAddr = startAddress;
        while (offset < totalLen) {
          var chunkLen = Math.min(xferSize, totalLen - offset);
          var chunk = arrayBuffer.slice(offset, offset + chunkLen);
          await dfuseCommand(usbDevice, dfuIface.interfaceNumber, DFUSE_SET_ADDRESS, writeAddr);
          await controlOut(usbDevice, dfuIface.interfaceNumber, DFU_DNLOAD, 2, chunk);
          await pollUntil(usbDevice, dfuIface.interfaceNumber, function (s) {
            return s === STATE_DFU_DNLOAD_IDLE;
          });
          offset += chunkLen;
          writeAddr += chunkLen;
          var pct = 40 + Math.round((offset / totalLen) * 55);
          report(pct, "Writing firmware (" + Math.round((offset / totalLen) * 100) + "%)...");
        }

        // 3. Manifest (leave bootloader and reboot back to keyboard mode)
        report(96, "Restarting keyboard...");
        await dfuseCommand(usbDevice, dfuIface.interfaceNumber, DFUSE_SET_ADDRESS, startAddress);
        await controlOut(usbDevice, dfuIface.interfaceNumber, DFU_DNLOAD, 0, new ArrayBuffer(0));
        try {
          await pollUntil(usbDevice, dfuIface.interfaceNumber, function (s) {
            return s === STATE_DFU_MANIFEST;
          });
        } catch (manifestErr) {
          // Expected only when STM32 resets out of bootloader mode immediately, dropping the USB link.
          var msg = manifestErr && manifestErr.message ? manifestErr.message : "";
          var isExpectedDisconnect = manifestErr && (
            manifestErr.name === "NetworkError" ||
            manifestErr.name === "NotFoundError" ||
            /USB (read|write) failed|transfer|disconnect|gone/i.test(msg)
          );
          if (!isExpectedDisconnect) {
            throw manifestErr;
          }
        }
        await disconnect();
        report(100, "Done! Your keyboard should light back up and reconnect in about 5 seconds.");
      } catch (err) {
        await disconnect();
        throw err;
      }
    }

    return {
      isSupported: function () {
        return typeof navigator !== "undefined" && "usb" in navigator;
      },
      isConnected: function () {
        return !!(usbDevice && usbDevice.opened);
      },
      connect: connect,
      disconnect: disconnect,
      flashBinary: flashBinary
    };
  }

  var api = {
    createSession: createSession,
    registerExternalAdapter: function (adapter) {
      externalAdapter = adapter;
    },
    _internal: {
      parseDfuSeDescriptor: parseDfuSeDescriptor,
      validateArmBinary: validateArmBinary,
      checkBoardCompatibility: checkBoardCompatibility,
      parseDfuTransferSize: parseDfuTransferSize,
      STATE_DFU_IDLE: STATE_DFU_IDLE,
      STATE_DFU_DNLOAD_SYNC: STATE_DFU_DNLOAD_SYNC,
      STATE_DFU_DNLOAD_BUSY: STATE_DFU_DNLOAD_BUSY,
      STATE_DFU_DNLOAD_IDLE: STATE_DFU_DNLOAD_IDLE,
      STATE_DFU_MANIFEST: STATE_DFU_MANIFEST
    }
  };

  if (typeof window !== "undefined") {
    window.KeychronFlasher = api;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})();
