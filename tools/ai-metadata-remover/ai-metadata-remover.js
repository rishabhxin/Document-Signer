(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const MAX_IMAGE_BYTES = 50 * 1024 * 1024; // 50 MB safe browser memory guard

  // Known AI / generative software & provenance signatures for metadata-only inspection
  const AI_SOURCE_TYPES = [
    "trainedalgorithmicmedia",
    "compositewithtrainedalgorithmicmedia",
    "algorithmicallyenhanced",
    "trainedalgorithmicdata",
    "compositecapture",
    "virtualrecording",
  ];

  const AI_SOFTWARE_PATTERNS = [
    { re: /midjourney/i, label: "Midjourney" },
    { re: /dall[\s-]?e|openai|chatgpt/i, label: "OpenAI / DALL-E" },
    { re: /firefly|generative\s*fill|adobe\s*firefly/i, label: "Adobe Firefly / Generative Fill" },
    { re: /stable\s*diffusion|automatic1111|comfyui|invokeai|sdxl|diffusers/i, label: "Stable Diffusion / ComfyUI" },
    { re: /imagen|synthid|google\s*ai|gemini/i, label: "Google AI / Imagen" },
    { re: /leonardo\.ai|ideogram|flux|runway|bing\s*image\s*creator/i, label: "AI Image Generation Tool" },
    { re: /photoshop|lightroom|gimp|canva|figma|affinity/i, label: "Image Editing Software (Not Proof of AI)" },
  ];

  // Volatile in-memory state (never uploaded, never persisted to web storage)
  let state = {
    originalFile: null,
    originalBytes: null,
    originalUrl: null,
    originalFormat: "", // 'jpeg' | 'png' | 'webp' | 'tiff' | 'unknown'
    originalInspection: null,
    cleanedBytes: null,
    cleanedUrl: null,
    cleanedFormat: "",
    cleanedInspection: null,
    cleanedMethodNote: "",
    removalMode: "all", // 'all' | 'selective'
    compareMode: "side", // 'side' | 'before' | 'after'
    options: {
      gps: true,
      camera: true,
      datetime: true,
      software: true,
      creator: true,
      copyright: true,
      keywords: true,
      description: true,
      comments: true,
      thumbnail: true,
      provenance: false, // Off by default; requires explicit confirmation
      preserveIcc: true,
    },
    exportFormat: "same", // 'same' | 'jpeg' | 'png' | 'webp'
  };

  function revokeUrls() {
    if (state.originalUrl) { URL.revokeObjectURL(state.originalUrl); state.originalUrl = null; }
    if (state.cleanedUrl) { URL.revokeObjectURL(state.cleanedUrl); state.cleanedUrl = null; }
  }

  window.addEventListener("beforeunload", revokeUrls);

  /* ---------- Toast & Confirmation ---------- */
  let toastTimer = null;
  function toast(msg, kind) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.dataset.kind = kind || "";
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3500);
  }

  function confirmAction(title, msg) {
    const dlg = $("amConfirmDialog");
    if (!dlg) return Promise.resolve(window.confirm(msg));
    $("amConfirmTitle").textContent = title;
    $("amConfirmMsg").textContent = msg;
    return new Promise((resolve) => {
      const ok = $("amConfirmOk");
      const cancel = $("amConfirmCancel");
      const top = $("amConfirmCloseTop");
      const done = (ans) => {
        ok.removeEventListener("click", onOk);
        cancel.removeEventListener("click", onCancel);
        top.removeEventListener("click", onCancel);
        if (dlg.open) dlg.close();
        resolve(ans);
      };
      const onOk = () => done(true);
      const onCancel = () => done(false);
      ok.addEventListener("click", onOk);
      cancel.addEventListener("click", onCancel);
      top.addEventListener("click", onCancel);
      dlg.showModal();
    });
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\x22/g, "&quot;")
      .replace(/\x27/g, "&#39;");
  }

  function formatBytes(b) {
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function gcd(a, b) {
    return b ? gcd(b, a % b) : a;
  }

  function decodeLatin1(bytes, maxLen = 65536) {
    const slice = bytes.length > maxLen ? bytes.subarray(0, maxLen) : bytes;
    let out = "";
    for (let i = 0; i < slice.length; i++) out += String.fromCharCode(slice[i]);
    return out;
  }

  function readAscii(bytes, start, len) {
    let s = "";
    for (let i = start; i < start + len && i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return s;
  }

  /* =========================================================
     MODULE 1: BINARY FORMAT & CONTAINER STRUCTURE INSPECTOR
     ========================================================= */
  function detectImageFormat(bytes) {
    if (bytes.length < 12) return "unknown";
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
    // WebP: RIFF .... WEBP
    if (readAscii(bytes, 0, 4) === "RIFF" && readAscii(bytes, 8, 4) === "WEBP") return "webp";
    // TIFF: II*\0 or MM\0*
    if (
      (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
      (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a)
    ) {
      return "tiff";
    }
    return "unknown";
  }

  function inspectBinaryStructure(bytes, format) {
    const info = {
      bitDepth: null,
      transparency: null,
      animated: false,
      hasIcc: false,
      iccName: null,
      hasC2pa: false,
      c2paDetails: [],
      comments: [],
      pngTextChunks: [],
      hasEmbeddedThumbnail: false,
      appSegments: [],
    };

    if (format === "jpeg") {
      info.bitDepth = "8-bit per channel";
      info.transparency = "No (JPEG does not support alpha transparency)";
      let pos = 2;
      while (pos + 4 <= bytes.length) {
        if (bytes[pos] !== 0xff) break;
        const marker = bytes[pos + 1];
        if (marker === 0xda || marker === 0xd9) break; // SOS or EOI
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
          pos += 2;
          continue;
        }
        const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
        if (segLen < 2 || pos + 2 + segLen > bytes.length) break;
        const payload = bytes.subarray(pos + 4, pos + 2 + segLen);

        if (marker === 0xfe) {
          const cmt = new TextDecoder("utf-8", { fatal: false }).decode(payload).trim();
          if (cmt) info.comments.push(cmt);
        } else if (marker === 0xe2) {
          if (readAscii(payload, 0, 11) === "ICC_PROFILE") info.hasIcc = true;
          info.appSegments.push("APP2 (ICC Profile / Extended)");
        } else if (marker === 0xeb) {
          // APP11: JUMBF / C2PA Content Credentials
          const txt = decodeLatin1(payload, 16384);
          if (/c2pa|jumb|contentcredentials/i.test(txt)) {
            info.hasC2pa = true;
            info.c2paDetails.push(...extractC2paHintsFromAscii(txt));
          }
          info.appSegments.push("APP11 (JUMBF / C2PA)");
        } else if (marker === 0xed) {
          info.appSegments.push("APP13 (Photoshop / IPTC)");
        } else if (marker === 0xe1) {
          const hdr = readAscii(payload, 0, 29);
          if (hdr.startsWith("Exif")) info.appSegments.push("APP1 (EXIF)");
          else if (hdr.includes("ns.adobe.com/xap")) info.appSegments.push("APP1 (XMP)");
        }
        pos += 2 + segLen;
      }
    } else if (format === "png") {
      let pos = 8;
      let colorType = null;
      let hasTrns = false;
      while (pos + 12 <= bytes.length) {
        const len = ((bytes[pos] << 24) >>> 0) + (bytes[pos + 1] << 16) + (bytes[pos + 2] << 8) + bytes[pos + 3];
        const type = readAscii(bytes, pos + 4, 4);
        if (pos + 12 + len > bytes.length) break;
        const data = bytes.subarray(pos + 8, pos + 8 + len);

        if (type === "IHDR" && len >= 10) {
          info.bitDepth = `${data[8]}-bit`;
          colorType = data[9];
        } else if (type === "tRNS") {
          hasTrns = true;
        } else if (type === "acTL") {
          info.animated = true;
        } else if (type === "iCCP") {
          info.hasIcc = true;
          const nul = data.indexOf(0);
          info.iccName = nul > 0 ? readAscii(data, 0, nul) : "Embedded ICC Profile";
        } else if (type === "caBX") {
          info.hasC2pa = true;
          const txt = decodeLatin1(data, 16384);
          info.c2paDetails.push(...extractC2paHintsFromAscii(txt));
          info.appSegments.push("caBX (C2PA Content Credentials)");
        } else if (type === "tEXt" || type === "iTXt") {
          const nul = data.indexOf(0);
          if (nul > 0) {
            const key = readAscii(data, 0, nul);
            const val = new TextDecoder("utf-8", { fatal: false }).decode(data.subarray(nul + 1)).replace(/\0+/g, " ").trim();
            if (key && val) {
              info.pngTextChunks.push({ key, value: val.slice(0, 600) });
              if (/comment/i.test(key)) info.comments.push(`${key}: ${val.slice(0, 300)}`);
              if (/c2pa|contentcredentials/i.test(key + val)) {
                info.hasC2pa = true;
                info.c2paDetails.push(...extractC2paHintsFromAscii(val));
              }
            }
          }
        } else if (type === "eXIf") {
          info.appSegments.push("eXIf (PNG EXIF)");
        }
        pos += 12 + len;
        if (type === "IEND") break;
      }
      info.transparency =
        colorType === 4 || colorType === 6 || hasTrns
          ? "Yes (Alpha channel / transparency present)"
          : "No";
    } else if (format === "webp") {
      info.bitDepth = "8-bit";
      let pos = 12;
      let hasAlpha = false;
      while (pos + 8 <= bytes.length) {
        const fourcc = readAscii(bytes, pos, 4);
        const size = (bytes[pos + 4] | (bytes[pos + 5] << 8) | (bytes[pos + 6] << 16) | (bytes[pos + 7] << 24)) >>> 0;
        const padded = size + (size % 2);
        const data = bytes.subarray(pos + 8, Math.min(bytes.length, pos + 8 + size));

        if (fourcc === "VP8X" && data.length >= 1) {
          const flags = data[0];
          if (flags & 0x20) info.hasIcc = true;
          if (flags & 0x10) hasAlpha = true;
          if (flags & 0x02) info.animated = true;
        } else if (fourcc === "ALPH") {
          hasAlpha = true;
        } else if (fourcc === "ANIM") {
          info.animated = true;
        } else if (fourcc === "ICCP") {
          info.hasIcc = true;
        } else if (fourcc === "EXIF") {
          info.appSegments.push("EXIF (WebP RIFF chunk)");
        } else if (fourcc === "XMP ") {
          info.appSegments.push("XMP (WebP RIFF chunk)");
        } else if (fourcc === "C2PA" || fourcc === "JUMB") {
          info.hasC2pa = true;
          info.c2paDetails.push(...extractC2paHintsFromAscii(decodeLatin1(data, 16384)));
          info.appSegments.push(`${fourcc} (C2PA Content Credentials)`);
        }
        pos += 8 + padded;
      }
      info.transparency = hasAlpha ? "Yes (Alpha channel present)" : "No";
    }

    // Deduplicate C2PA detail notes
    info.c2paDetails = Array.from(new Set(info.c2paDetails));
    info.appSegments = Array.from(new Set(info.appSegments));
    return info;
  }

  function extractC2paHintsFromAscii(asciiStr) {
    const hints = [];
    const cgMatch = asciiStr.match(/claim_generator["']?\s*[:=]?\s*["']?([A-Za-z0-9 ._/-]{3,60})/i);
    if (cgMatch) hints.push(`Claim Generator: ${cgMatch[1].trim()}`);
    if (/c2pa\.actions/i.test(asciiStr)) hints.push("Assertion detected: c2pa.actions");
    if (/c2pa\.created/i.test(asciiStr)) hints.push("Assertion detected: c2pa.created");
    if (/trainedAlgorithmicMedia/i.test(asciiStr)) hints.push("AI Declaration: trainedAlgorithmicMedia");
    if (/compositeWithTrainedAlgorithmicMedia/i.test(asciiStr)) hints.push("AI Declaration: compositeWithTrainedAlgorithmicMedia");
    if (/algorithmicallyEnhanced/i.test(asciiStr)) hints.push("AI Declaration: algorithmicallyEnhanced");
    if (/c2pa\.signature|cose|x5chain/i.test(asciiStr)) {
      hints.push("Cryptographic signature box detected (modifying bytes invalidates signature integrity)");
    }
    return hints;
  }

  /* =========================================================
     MODULE 2 & 3: METADATA & AI PROVENANCE EXTRACTION
     ========================================================= */
  async function inspectImageBytes(bytes, fileName, mimeHint) {
    const format = detectImageFormat(bytes);
    const bin = inspectBinaryStructure(bytes, format);

    // Determine rendered image dimensions using browser Image decoder
    let width = 0;
    let height = 0;
    if (format !== "tiff") {
      const tmpUrl = URL.createObjectURL(new Blob([bytes], { type: mimeHint || `image/${format}` }));
      try {
        await new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            width = img.naturalWidth;
            height = img.naturalHeight;
            resolve();
          };
          img.onerror = () => resolve();
          img.src = tmpUrl;
        });
      } finally {
        URL.revokeObjectURL(tmpUrl);
      }
    }

    // Parse EXIF, GPS, IPTC, XMP, ICC using exifr
    let parsedAll = {};
    let parseFailed = false;
    let hasThumbnail = false;

    if (window.exifr) {
      try {
        parsedAll =
          (await window.exifr.parse(bytes, {
            tiff: true,
            exif: true,
            gps: true,
            iptc: true,
            xmp: true,
            icc: true,
            jfif: true,
            ihdr: true,
            mergeOutput: false,
          })) || {};
      } catch (_) {
        parseFailed = true;
      }

      if (format === "jpeg") {
        try {
          const thumb = await window.exifr.thumbnail(bytes);
          if (thumb && thumb.byteLength > 0) hasThumbnail = true;
        } catch (_) {}
      }
    }

    bin.hasEmbeddedThumbnail = hasThumbnail;

    const ifd0 = parsedAll.ifd0 || {};
    const exif = parsedAll.exif || {};
    const gps = parsedAll.gps || {};
    const iptc = parsedAll.iptc || {};
    const xmp = parsedAll.xmp || {};
    const icc = parsedAll.icc || {};
    const ihdr = parsedAll.ihdr || {};

    if (!width && (exif.ExifImageWidth || ihdr.ImageWidth || ifd0.ImageWidth)) {
      width = exif.ExifImageWidth || ihdr.ImageWidth || ifd0.ImageWidth || 0;
      height = exif.ExifImageHeight || ihdr.ImageHeight || ifd0.ImageHeight || 0;
    }

    const g = width && height ? gcd(width, height) : 1;
    const aspectRatio = width && height ? `${Math.round(width / g)}:${Math.round(height / g)} (${(width / height).toFixed(2)}:1)` : null;

    const basicFields = [];
    const pushIf = (arr, label, val) => {
      if (val !== undefined && val !== null && String(val).trim() !== "") {
        arr.push({ label, value: formatFieldVal(val) });
      }
    };

    pushIf(basicFields, "File Name", fileName);
    pushIf(basicFields, "File Format", format.toUpperCase());
    pushIf(basicFields, "File Size", formatBytes(bytes.length));
    if (width) pushIf(basicFields, "Image Width", `${width} px`);
    if (height) pushIf(basicFields, "Image Height", `${height} px`);
    pushIf(basicFields, "Aspect Ratio", aspectRatio);
    pushIf(basicFields, "Color Profile", icc.ProfileDescription || bin.iccName || (bin.hasIcc ? "Embedded ICC Profile" : null));
    pushIf(basicFields, "Bit Depth", bin.bitDepth);
    pushIf(basicFields, "Transparency", bin.transparency);
    if (bin.animated) pushIf(basicFields, "Animation", "Animated image detected");

    // EXIF Fields (strictly present values only)
    const exifFields = [];
    pushIf(exifFields, "Camera Manufacturer", ifd0.Make);
    pushIf(exifFields, "Camera Model", ifd0.Model);
    pushIf(exifFields, "Lens Information", exif.LensModel || exif.LensMake);
    pushIf(exifFields, "Date & Time Original", exif.DateTimeOriginal || ifd0.ModifyDate || exif.CreateDate);
    pushIf(exifFields, "Exposure Time", exif.ExposureTime ? (exif.ExposureTime < 1 ? `1/${Math.round(1 / exif.ExposureTime)} s` : `${exif.ExposureTime} s`) : null);
    pushIf(exifFields, "Aperture", exif.FNumber ? `f/${exif.FNumber}` : null);
    pushIf(exifFields, "ISO", exif.ISO);
    pushIf(exifFields, "Focal Length", exif.FocalLength ? `${exif.FocalLength} mm` : null);
    pushIf(exifFields, "Orientation", ifd0.Orientation);
    pushIf(exifFields, "Software", ifd0.Software || exif.Software);
    pushIf(exifFields, "Artist / Creator", ifd0.Artist);
    pushIf(exifFields, "Copyright", ifd0.Copyright);

    // GPS Coordinates
    let gpsData = null;
    if (typeof gps.latitude === "number" && typeof gps.longitude === "number") {
      gpsData = {
        latitude: gps.latitude,
        longitude: gps.longitude,
        altitude: gps.GPSAltitude !== undefined ? `${gps.GPSAltitude} m` : null,
      };
      pushIf(exifFields, "GPS Coordinates", `${gps.latitude.toFixed(6)}, ${gps.longitude.toFixed(6)}`);
      if (gpsData.altitude) pushIf(exifFields, "GPS Altitude", gpsData.altitude);
    }

    // IPTC Fields
    const iptcFields = [];
    pushIf(iptcFields, "Creator / By-line", iptc.Byline || iptc.Creator);
    pushIf(iptcFields, "Copyright Notice", iptc.CopyrightNotice);
    pushIf(iptcFields, "Description / Caption", iptc.Caption || iptc.Description);
    pushIf(iptcFields, "Keywords", Array.isArray(iptc.Keywords) ? iptc.Keywords.join(", ") : iptc.Keywords);
    pushIf(iptcFields, "Location", [iptc.Sublocation, iptc.City, iptc.State, iptc.Country].filter(Boolean).join(", "));
    pushIf(iptcFields, "Credit", iptc.Credit);
    pushIf(iptcFields, "Source", iptc.Source);
    pushIf(iptcFields, "Digital Source Type", iptc.DigitalSourceType);

    // XMP Fields
    const xmpFields = [];
    Object.entries(xmp).forEach(([k, v]) => {
      if (v === undefined || v === null || typeof v === "object") {
        if (Array.isArray(v) && v.length) xmpFields.push({ label: k, value: v.join(", ") });
        return;
      }
      const s = String(v).trim();
      if (s) xmpFields.push({ label: k, value: s.slice(0, 320) });
    });

    // Other Metadata Fields
    const otherFields = [];
    if (bin.hasIcc) pushIf(otherFields, "ICC Color Profile", icc.ProfileDescription || bin.iccName || "Present");
    if (bin.hasEmbeddedThumbnail) pushIf(otherFields, "Embedded Thumbnail", "Present in EXIF IFD1");
    bin.comments.forEach((c, idx) => pushIf(otherFields, `Comment #${idx + 1}`, c));
    bin.pngTextChunks.forEach((tc) => pushIf(otherFields, `PNG Text (${tc.key})`, tc.value));
    if (bin.appSegments.length) pushIf(otherFields, "Container Metadata Segments", bin.appSegments.join(", "));
    if (bin.hasC2pa) pushIf(otherFields, "C2PA Content Credentials", bin.c2paDetails.join(" | ") || "JUMBF/C2PA manifest present");

    // Module 3: AI & Content Provenance Findings
    const aiFindings = [];
    const addAiFinding = (field, value, source, note) => {
      aiFindings.push({ field, value: String(value).slice(0, 260), source, note });
    };

    if (bin.hasC2pa) {
      addAiFinding(
        "C2PA Content Credentials",
        bin.c2paDetails.join("; ") || "C2PA JUMBF manifest detected",
        format === "jpeg" ? "JPEG APP11 (JUMBF)" : format === "png" ? "PNG caBX" : "WebP C2PA",
        "Signed provenance record present. Contains origin/editing history declarations."
      );
    }

    // Check DigitalSourceType in XMP & IPTC
    const checkSourceType = (val, srcName) => {
      if (!val) return;
      const low = String(val).toLowerCase();
      if (AI_SOURCE_TYPES.some((t) => low.includes(t))) {
        addAiFinding("DigitalSourceType", val, srcName, "Recognized IPTC Digital Source Type indicating algorithmic/AI media.");
      }
    };
    checkSourceType(iptc.DigitalSourceType, "IPTC");
    checkSourceType(xmp.DigitalSourceType, "XMP");

    // Scan Software / CreatorTool / PNG parameters / XMP properties for AI indicators
    const scanCandidates = [
      { field: "EXIF Software", val: ifd0.Software || exif.Software, src: "EXIF" },
      { field: "XMP CreatorTool", val: xmp.CreatorTool, src: "XMP" },
      { field: "XMP Credit", val: xmp.Credit, src: "XMP" },
      ...bin.pngTextChunks.map((tc) => ({ field: `PNG ${tc.key}`, val: tc.value, src: "PNG Text Chunk" })),
      ...bin.comments.map((c, i) => ({ field: `Comment #${i + 1}`, val: c, src: "File Comment" })),
    ];

    scanCandidates.forEach((cand) => {
      if (!cand.val) return;
      const str = String(cand.val);
      if (/parameters|prompt|negative prompt|steps:\s*\d|sampler:|cfg scale:/i.test(str)) {
        addAiFinding(cand.field, str, cand.src, "Generation parameters metadata detected (commonly written by diffusion tools).");
        return;
      }
      for (const pat of AI_SOFTWARE_PATTERNS) {
        if (pat.re.test(str)) {
          addAiFinding(cand.field, str, cand.src, `Matched identifier: ${pat.label}`);
          break;
        }
      }
    });

    let aiStatus = "none";
    if (aiFindings.length > 0) aiStatus = "found";
    else if (parseFailed || format === "unknown") aiStatus = "unable";

    const removableMetadataCount =
      exifFields.length + iptcFields.length + xmpFields.length + otherFields.filter((f) => f.label !== "ICC Color Profile").length;

    return {
      format,
      width,
      height,
      fileSize: bytes.length,
      binary: bin,
      basicFields,
      exifFields,
      gpsData,
      iptcFields,
      xmpFields,
      otherFields,
      aiStatus,
      aiFindings,
      removableMetadataCount,
      parseFailed,
    };
  }

  function formatFieldVal(v) {
    if (v instanceof Date) return v.toISOString();
    if (Array.isArray(v)) return v.join(", ");
    return String(v);
  }

  /* =========================================================
     MODULE 4: LOSSLESS BINARY METADATA REMOVAL ENGINE
     ========================================================= */
  function getEffectiveOptions() {
    if (state.removalMode === "all") {
      return {
        gps: true,
        camera: true,
        datetime: true,
        software: true,
        creator: true,
        copyright: true,
        keywords: true,
        description: true,
        comments: true,
        thumbnail: true,
        provenance: state.options.provenance,
        preserveIcc: state.options.preserveIcc,
      };
    }
    return { ...state.options };
  }

  function bytesToBinaryString(bytes) {
    const chunk = 0x8000;
    const parts = [];
    for (let i = 0; i < bytes.length; i += chunk) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunk)));
    }
    return parts.join("");
  }

  function binaryStringToBytes(str) {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
    return out;
  }

  function cleanJpegLossless(bytes, opts) {
    const removeAllExif =
      opts.gps && opts.camera && opts.datetime && opts.software && opts.creator && opts.copyright && opts.description && opts.thumbnail;
    const removeAnyExif =
      opts.gps || opts.camera || opts.datetime || opts.software || opts.creator || opts.copyright || opts.description || opts.thumbnail;
    const removeIptc = opts.creator || opts.copyright || opts.keywords || opts.description || state.removalMode === "all";
    const removeXmp =
      opts.software || opts.creator || opts.copyright || opts.keywords || opts.description || opts.provenance || state.removalMode === "all";

    // Step A: Selective EXIF tag stripping via piexifjs if keeping some EXIF fields
    let workingBytes = bytes;
    if (removeAnyExif && !removeAllExif && window.piexif) {
      try {
        const binStr = bytesToBinaryString(bytes);
        const exifObj = window.piexif.load(binStr);
        const I0 = window.piexif.ImageIFD;
        const EX = window.piexif.ExifIFD;

        if (opts.gps) exifObj.GPS = {};
        if (opts.camera && exifObj["0th"]) {
          delete exifObj["0th"][I0.Make];
          delete exifObj["0th"][I0.Model];
          if (exifObj.Exif) {
            delete exifObj.Exif[EX.LensMake];
            delete exifObj.Exif[EX.LensModel];
            delete exifObj.Exif[EX.FocalLength];
            delete exifObj.Exif[EX.FNumber];
            delete exifObj.Exif[EX.ExposureTime];
            delete exifObj.Exif[EX.ISOSpeedRatings];
          }
        }
        if (opts.datetime) {
          if (exifObj["0th"]) delete exifObj["0th"][I0.DateTime];
          if (exifObj.Exif) {
            delete exifObj.Exif[EX.DateTimeOriginal];
            delete exifObj.Exif[EX.DateTimeDigitized];
          }
        }
        if (opts.software && exifObj["0th"]) delete exifObj["0th"][I0.Software];
        if (opts.creator && exifObj["0th"]) delete exifObj["0th"][I0.Artist];
        if (opts.copyright && exifObj["0th"]) delete exifObj["0th"][I0.Copyright];
        if (opts.description && exifObj["0th"]) delete exifObj["0th"][I0.ImageDescription];
        if (opts.thumbnail) {
          exifObj["1st"] = {};
          exifObj.thumbnail = null;
        }

        const newExifBytes = window.piexif.dump(exifObj);
        const updatedStr = window.piexif.insert(newExifBytes, binStr);
        workingBytes = binaryStringToBytes(updatedStr);
      } catch (_) {
        // Fallback: keep workingBytes for segment-level cleanup
      }
    }

    // Step B: Lossless JPEG segment filtering (keeps exact SOS..EOI compressed image data!)
    const chunks = [workingBytes.subarray(0, 2)]; // SOI
    let pos = 2;

    while (pos + 4 <= workingBytes.length) {
      if (workingBytes[pos] !== 0xff) break;
      const marker = workingBytes[pos + 1];
      if (marker === 0xda) {
        // Start of Scan: copy entire compressed image bitstream untouched!
        chunks.push(workingBytes.subarray(pos));
        break;
      }
      if (marker === 0xd9) {
        chunks.push(workingBytes.subarray(pos, pos + 2));
        break;
      }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        chunks.push(workingBytes.subarray(pos, pos + 2));
        pos += 2;
        continue;
      }

      const segLen = (workingBytes[pos + 2] << 8) | workingBytes[pos + 3];
      if (segLen < 2 || pos + 2 + segLen > workingBytes.length) {
        chunks.push(workingBytes.subarray(pos));
        break;
      }

      const seg = workingBytes.subarray(pos, pos + 2 + segLen);
      const payload = workingBytes.subarray(pos + 4, pos + 2 + segLen);
      let keep = true;

      if (marker === 0xfe && opts.comments) keep = false;
      else if (marker === 0xed && removeIptc) keep = false;
      else if (marker === 0xeb && opts.provenance) keep = false;
      else if (marker === 0xe2 && !opts.preserveIcc && readAscii(payload, 0, 11) === "ICC_PROFILE") keep = false;
      else if (marker === 0xe1) {
        const hdr = readAscii(payload, 0, 35);
        if (hdr.startsWith("Exif\0\0") && removeAllExif) keep = false;
        else if ((hdr.includes("ns.adobe.com/xap") || hdr.includes("ns.adobe.com/xmp")) && removeXmp) keep = false;
      }

      if (keep) chunks.push(seg);
      pos += 2 + segLen;
    }

    const totalLen = chunks.reduce((a, c) => a + c.length, 0);
    const out = new Uint8Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return {
      bytes: out,
      note: "Lossless JPEG segment processing: original compressed image pixels preserved with zero recompression.",
    };
  }

  function cleanPngLossless(bytes, opts) {
    const removeText =
      opts.comments || opts.software || opts.creator || opts.copyright || opts.keywords || opts.description || state.removalMode === "all";
    const removeExif =
      opts.gps || opts.camera || opts.datetime || opts.software || state.removalMode === "all";

    const outChunks = [bytes.subarray(0, 8)]; // PNG signature
    let pos = 8;

    while (pos + 12 <= bytes.length) {
      const len = ((bytes[pos] << 24) >>> 0) + (bytes[pos + 1] << 16) + (bytes[pos + 2] << 8) + bytes[pos + 3];
      const type = readAscii(bytes, pos + 4, 4);
      const totalChunk = 12 + len;
      if (pos + totalChunk > bytes.length) break;

      const chunk = bytes.subarray(pos, pos + totalChunk);
      let keep = true;

      if ((type === "tEXt" || type === "zTXt" || type === "iTXt") && removeText) keep = false;
      else if (type === "eXIf" && removeExif) keep = false;
      else if (type === "tIME" && opts.datetime) keep = false;
      else if (type === "caBX" && opts.provenance) keep = false;
      else if (type === "iCCP" && !opts.preserveIcc) keep = false;

      if (keep) outChunks.push(chunk);
      pos += totalChunk;
      if (type === "IEND") break;
    }

    const totalLen = outChunks.reduce((a, c) => a + c.length, 0);
    const out = new Uint8Array(totalLen);
    let offset = 0;
    for (const c of outChunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return {
      bytes: out,
      note: "Lossless PNG chunk processing: IDAT pixels, alpha transparency, and APNG animation chunks preserved untouched.",
    };
  }

  function cleanWebpLossless(bytes, opts) {
    const removeExif = opts.gps || opts.camera || opts.datetime || opts.software || state.removalMode === "all";
    const removeXmp = opts.creator || opts.copyright || opts.keywords || opts.description || opts.provenance || state.removalMode === "all";

    const keptChunks = [];
    let pos = 12;

    while (pos + 8 <= bytes.length) {
      const fourcc = readAscii(bytes, pos, 4);
      const size = (bytes[pos + 4] | (bytes[pos + 5] << 8) | (bytes[pos + 6] << 16) | (bytes[pos + 7] << 24)) >>> 0;
      const padded = size + (size % 2);
      const end = Math.min(bytes.length, pos + 8 + padded);
      const chunk = bytes.subarray(pos, end);

      let keep = true;
      if (fourcc === "EXIF" && removeExif) keep = false;
      else if (fourcc === "XMP " && removeXmp) keep = false;
      else if ((fourcc === "C2PA" || fourcc === "JUMB") && opts.provenance) keep = false;
      else if (fourcc === "ICCP" && !opts.preserveIcc) keep = false;

      if (keep) {
        // Clone VP8X so we can update EXIF/XMP/ICCP bit flags accurately
        if (fourcc === "VP8X" && chunk.length >= 12) {
          const copy = new Uint8Array(chunk);
          if (removeExif) copy[8] &= ~0x08; // Clear EXIF bit
          if (removeXmp) copy[8] &= ~0x04;  // Clear XMP bit
          if (!opts.preserveIcc) copy[8] &= ~0x20; // Clear ICCP bit
          keptChunks.push(copy);
        } else {
          keptChunks.push(chunk);
        }
      }

      pos = end;
    }

    const bodyLen = keptChunks.reduce((a, c) => a + c.length, 0);
    const out = new Uint8Array(12 + bodyLen);
    out.set(bytes.subarray(0, 12), 0);
    // Update RIFF file size (little-endian uint32 at offset 4 = 4 + bodyLen)
    const riffSize = 4 + bodyLen;
    out[4] = riffSize & 0xff;
    out[5] = (riffSize >> 8) & 0xff;
    out[6] = (riffSize >> 16) & 0xff;
    out[7] = (riffSize >> 24) & 0xff;

    let offset = 12;
    for (const c of keptChunks) {
      out.set(c, offset);
      offset += c.length;
    }

    return {
      bytes: out,
      note: "Lossless WebP RIFF chunk processing: original bitstream, alpha, and animation frames preserved with updated VP8X flags.",
    };
  }

  async function convertViaCanvas(bytes, srcFormat, targetFormat) {
    const blob = new Blob([bytes], { type: `image/${srcFormat}` });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Browser could not decode this image for format conversion."));
        el.src = url;
      });
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext("2d");
      if (targetFormat === "jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, c.width, c.height);
      }
      ctx.drawImage(img, 0, 0);
      const mime = targetFormat === "png" ? "image/png" : targetFormat === "webp" ? "image/webp" : "image/jpeg";
      const outBlob = await new Promise((res) => c.toBlob(res, mime, 0.94));
      return {
        bytes: new Uint8Array(await outBlob.arrayBuffer()),
        note: `Format converted to ${targetFormat.toUpperCase()} via browser canvas re-encoding. Note: re-encoding strips all metadata but may alter compression, ICC color profiles, or animation.`,
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /* =========================================================
     MODULE 5: UI RENDERING, COMPARISON & REPORT EXPORT
     ========================================================= */
  function renderKvList(containerId, fields, emptyMsg) {
    const el = $(containerId);
    if (!el) return;
    if (!fields.length) {
      el.innerHTML = `<p style="margin:0;font-size:13px;color:var(--muted)">${esc(emptyMsg)}</p>`;
      return;
    }
    el.innerHTML = `<div class="am-kv-grid">${fields
      .map((f) => `<div class="am-kv-item"><span>${esc(f.label)}</span><strong>${esc(f.value)}</strong></div>`)
      .join("")}</div>`;
  }

  function renderInspectionPanel() {
    const ins = state.originalInspection;
    if (!ins) return;

    // File Summary Strip
    $("amFileSummary").hidden = false;
    $("amFileThumb").src = state.originalUrl || "";
    $("amFileName").textContent = state.originalFile.name;
    $("amFileSpecs").textContent = `${ins.format.toUpperCase()} · ${formatBytes(ins.fileSize)}${ins.width ? ` · ${ins.width} × ${ins.height} px` : ""}${ins.binary.animated ? " · Animated" : ""}`;

    // GPS Privacy Card
    const gpsCard = $("amGpsCard");
    const hasGps = Boolean(ins.gpsData);
    gpsCard.classList.toggle("has-gps", hasGps);
    $("amGpsBadge").dataset.state = hasGps ? "danger" : "none";
    $("amGpsBadge").textContent = hasGps ? "GPS Location Found" : "No GPS Metadata";
    $("amRemoveGpsNowBtn").hidden = !hasGps;

    if (hasGps) {
      $("amGpsDetail").innerHTML = `<strong>Coordinates detected:</strong> Latitude ${ins.gpsData.latitude.toFixed(6)}, Longitude ${ins.gpsData.longitude.toFixed(6)}${ins.gpsData.altitude ? ` · Altitude: ${esc(ins.gpsData.altitude)}` : ""}. No map is loaded and coordinates are never transmitted.`;
    } else {
      $("amGpsDetail").textContent = "No embedded GPS latitude/longitude coordinates were found in EXIF metadata.";
    }

    // AI & Content Provenance Check
    const aiBadge = $("amAiBadge");
    aiBadge.dataset.state = ins.aiStatus;
    aiBadge.textContent =
      ins.aiStatus === "found"
        ? `AI-Related Information Found (${ins.aiFindings.length})`
        : ins.aiStatus === "unable"
          ? "Unable to Verify"
          : "No Recognized AI Metadata Found";

    const aiBody = $("amAiBody");
    if (ins.aiStatus === "found") {
      aiBody.innerHTML = `
        <div class="am-table-wrap">
          <table class="am-table" aria-label="AI and provenance metadata findings">
            <thead><tr><th>Field</th><th>Value</th><th>Source</th><th>Context</th></tr></thead>
            <tbody>
              ${ins.aiFindings
                .map(
                  (f) =>
                    `<tr><td><strong>${esc(f.field)}</strong></td><td>${esc(f.value)}</td><td>${esc(f.source)}</td><td>${esc(f.note)}</td></tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      `;
    } else if (ins.aiStatus === "unable") {
      aiBody.innerHTML = `<div class="am-alert">This image format or embedded metadata block could not be reliably inspected by the browser parser.</div>`;
    } else {
      aiBody.innerHTML = `<div class="am-alert is-ok"><strong>No recognized AI-related metadata or C2PA provenance records were detected.</strong> Note: Absence of AI metadata does <em>not</em> prove an image is human-created, as AI-generated images frequently lack metadata.</div>`;
    }

    // Metadata Accordions
    $("amCntBasic").textContent = `${ins.basicFields.length} fields`;
    $("amCntExif").textContent = `${ins.exifFields.length} fields`;
    $("amCntIptc").textContent = `${ins.iptcFields.length} fields`;
    $("amCntXmp").textContent = `${ins.xmpFields.length} fields`;
    $("amCntOther").textContent = `${ins.otherFields.length} fields`;

    renderKvList("amKvBasic", ins.basicFields, "No basic metadata detected.");
    renderKvList("amKvExif", ins.exifFields, "No EXIF metadata found in this image.");
    renderKvList("amKvIptc", ins.iptcFields, "No IPTC metadata found in this image.");
    renderKvList("amKvXmp", ins.xmpFields, "No XMP metadata found in this image.");
    renderKvList("amKvOther", ins.otherFields, "No additional comments, ICC, thumbnail, or provenance chunks found.");

    // Show TIFF / Animated warnings transparently
    const fmtNotice = $("amFormatNotice");
    if (ins.format === "tiff") {
      fmtNotice.hidden = false;
      fmtNotice.textContent = "TIFF metadata inspection is supported locally. Because browsers cannot natively encode TIFF files, cleaning a TIFF will convert it to your selected PNG, JPG, or WebP format.";
    } else if (ins.binary.animated) {
      fmtNotice.hidden = false;
      fmtNotice.textContent = `Animated ${ins.format.toUpperCase()} detected: Keep Export Format set to "Same as Original" to strip metadata losslessly while preserving all animation frames.`;
    } else {
      fmtNotice.hidden = true;
    }

    updateRemovalPreviewText();
    updateStepper();
  }

  function updateRemovalPreviewText() {
    const opts = getEffectiveOptions();
    const list = [];
    if (opts.gps) list.push("GPS Location");
    if (opts.camera) list.push("Camera & Lens");
    if (opts.datetime) list.push("Date & Time");
    if (opts.software) list.push("Software");
    if (opts.creator) list.push("Creator / Artist");
    if (opts.copyright) list.push("Copyright");
    if (opts.keywords) list.push("Keywords");
    if (opts.description) list.push("Descriptions");
    if (opts.comments) list.push("Comments");
    if (opts.thumbnail) list.push("Embedded Thumbnail");
    if (opts.provenance) list.push("C2PA / Provenance");

    $("amRemovalPlanText").textContent = list.length
      ? `Selected for removal: ${list.join(", ")}. ${opts.preserveIcc ? "ICC color profile will be preserved where supported." : "ICC color profile will also be stripped."}`
      : "No metadata categories selected for removal.";
  }

  async function runCleanImage(overrideOpts = null) {
    if (!state.originalBytes || !state.originalInspection) {
      toast("Upload an image first.", "error");
      return;
    }

    const opts = overrideOpts || getEffectiveOptions();

    // Explicit warning before removing C2PA / provenance metadata
    if (opts.provenance && state.originalInspection.binary.hasC2pa) {
      const ok = await confirmAction(
        "Remove C2PA / Provenance Metadata?",
        "Removing C2PA Content Credentials strips verifiable origin and editing history and invalidates cryptographic integrity. Removal does not establish human authorship. Proceed?"
      );
      if (!ok) return;
    }

    const targetFmt =
      state.exportFormat === "same"
        ? state.originalFormat === "tiff"
          ? "png"
          : state.originalFormat
        : state.exportFormat;

    if (state.originalInspection.binary.animated && targetFmt !== state.originalFormat) {
      toast("Converting an animated image to another format via canvas would keep only the first frame. Set Export Format to 'Same as Original' to preserve animation.", "error");
      return;
    }

    let result = null;
    try {
      if (targetFmt === state.originalFormat && state.originalFormat === "jpeg") {
        result = cleanJpegLossless(state.originalBytes, opts);
      } else if (targetFmt === state.originalFormat && state.originalFormat === "png") {
        result = cleanPngLossless(state.originalBytes, opts);
      } else if (targetFmt === state.originalFormat && state.originalFormat === "webp") {
        result = cleanWebpLossless(state.originalBytes, opts);
      } else {
        result = await convertViaCanvas(state.originalBytes, state.originalFormat, targetFmt);
      }

      if (state.cleanedUrl) URL.revokeObjectURL(state.cleanedUrl);
      const mime = targetFmt === "png" ? "image/png" : targetFmt === "webp" ? "image/webp" : "image/jpeg";
      state.cleanedBytes = result.bytes;
      state.cleanedFormat = targetFmt;
      state.cleanedMethodNote = result.note;
      state.cleanedUrl = URL.createObjectURL(new Blob([result.bytes], { type: mime }));

      // Re-inspect cleaned output to verify actual remaining metadata!
      const cleanName = buildCleanFilename(state.originalFile.name, targetFmt);
      state.cleanedInspection = await inspectImageBytes(result.bytes, cleanName, mime);

      renderComparisonPanel();
      $("step4").hidden = false;
      $("step5").hidden = false;
      updateStepper();
      $("step4").scrollIntoView({ behavior: "smooth", block: "start" });
      toast("Image cleaned and re-inspected locally.");
    } catch (err) {
      toast(err?.message || "Failed to clean image.", "error");
    }
  }

  function buildCleanFilename(origName, ext) {
    const base = String(origName || "image").replace(/\.[^.]+$/, "");
    const safeExt = ext === "jpeg" ? "jpg" : ext;
    return `${base}-cleaned.${safeExt}`;
  }

  function renderComparisonPanel() {
    const orig = state.originalInspection;
    const clean = state.cleanedInspection;
    if (!orig || !clean) return;

    $("amCleanMethodNote").textContent = state.cleanedMethodNote;

    $("amCompOrigImg").src = state.originalUrl;
    $("amCompOrigSize").textContent = formatBytes(orig.fileSize);
    $("amCompOrigFmt").textContent = orig.format.toUpperCase();
    $("amCompOrigCnt").textContent = String(orig.removableMetadataCount);
    $("amCompOrigAi").textContent = orig.aiStatus === "found" ? `${orig.aiFindings.length} finding(s)` : "None detected";

    $("amCompCleanImg").src = state.cleanedUrl;
    $("amCompCleanSize").textContent = formatBytes(clean.fileSize);
    $("amCompCleanFmt").textContent = clean.format.toUpperCase();
    $("amCompCleanCnt").textContent = String(clean.removableMetadataCount);
    $("amCompCleanAi").textContent = clean.aiStatus === "found" ? `${clean.aiFindings.length} remaining` : "None detected";

    // Verified remaining metadata list
    const remFields = [...clean.exifFields, ...clean.iptcFields, ...clean.xmpFields, ...clean.otherFields];
    renderKvList("amCleanedRemainingKv", remFields, "Zero supported EXIF, IPTC, XMP, GPS, comment, or provenance fields detected in the cleaned output.");

    const dlOrig = $("amDlOrigBtn");
    dlOrig.href = state.originalUrl;
    dlOrig.download = state.originalFile.name;

    const dlClean = $("amDlCleanBtn");
    dlClean.href = state.cleanedUrl;
    dlClean.download = buildCleanFilename(state.originalFile.name, state.cleanedFormat);
  }

  /* ---------- Metadata Report Export (JSON, TXT, PDF) ---------- */
  function buildReportObject() {
    const orig = state.originalInspection;
    const clean = state.cleanedInspection;
    const opts = getEffectiveOptions();
    return {
      disclaimer: "Technical metadata inspection report generated locally by Open Sign. This report is NOT a certificate of human authorship or image authenticity.",
      generatedAt: new Date().toISOString(),
      original: {
        filename: state.originalFile?.name || "",
        format: orig?.format?.toUpperCase() || "",
        dimensions: orig ? `${orig.width} x ${orig.height} px` : "",
        fileSizeBytes: orig?.fileSize || 0,
        metadataCounts: {
          exif: orig?.exifFields.length || 0,
          iptc: orig?.iptcFields.length || 0,
          xmp: orig?.xmpFields.length || 0,
          other: orig?.otherFields.length || 0,
          hasGps: Boolean(orig?.gpsData),
          hasC2pa: Boolean(orig?.binary.hasC2pa),
        },
        aiRelatedFindings: orig?.aiFindings || [],
      },
      removalSettings: opts,
      cleaned: clean
        ? {
            filename: buildCleanFilename(state.originalFile?.name, state.cleanedFormat),
            format: clean.format.toUpperCase(),
            fileSizeBytes: clean.fileSize,
            processingMethod: state.cleanedMethodNote,
            remainingMetadataCount: clean.removableMetadataCount,
            remainingAiFindings: clean.aiFindings,
          }
        : null,
    };
  }

  function downloadBlob(blob, filename) {
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }

  function exportReportJson() {
    const rep = buildReportObject();
    downloadBlob(new Blob([JSON.stringify(rep, null, 2)], { type: "application/json;charset=utf-8" }), "opensign-metadata-report.json");
    toast("Downloaded opensign-metadata-report.json");
  }

  function exportReportTxt() {
    const r = buildReportObject();
    const lines = [
      "OPEN SIGN — IMAGE METADATA & PROVENANCE REPORT",
      "==============================================",
      r.disclaimer,
      `Generated: ${r.generatedAt}`,
      "",
      `Original File: ${r.original.filename}`,
      `Format: ${r.original.format} | Dimensions: ${r.original.dimensions} | Size: ${formatBytes(r.original.fileSizeBytes)}`,
      `Original Metadata Counts: EXIF=${r.original.metadataCounts.exif}, IPTC=${r.original.metadataCounts.iptc}, XMP=${r.original.metadataCounts.xmp}, Other=${r.original.metadataCounts.other}, GPS=${r.original.metadataCounts.hasGps ? "Yes" : "No"}, C2PA=${r.original.metadataCounts.hasC2pa ? "Yes" : "No"}`,
      "",
      "AI-Related & Provenance Findings:",
      ...(r.original.aiRelatedFindings.length
        ? r.original.aiRelatedFindings.map((f) => `  - [${f.source}] ${f.field}: ${f.value}`)
        : ["  - No recognized AI-related metadata found (does not prove human authorship)."]),
      "",
      ...(r.cleaned
        ? [
            `Cleaned File: ${r.cleaned.filename}`,
            `Cleaned Size: ${formatBytes(r.cleaned.fileSizeBytes)} | Format: ${r.cleaned.format}`,
            `Method: ${r.cleaned.processingMethod}`,
            `Verified Remaining Metadata Fields: ${r.cleaned.remainingMetadataCount}`,
          ]
        : ["Cleaned Output: Not generated yet."]),
    ];
    downloadBlob(new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }), "opensign-metadata-report.txt");
    toast("Downloaded opensign-metadata-report.txt");
  }

  function exportReportPdf() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      toast("PDF report library (jsPDF) failed to load.", "error");
      return;
    }
    const r = buildReportObject();
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
    const M = 40;
    let y = 44;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor(11, 19, 43);
    doc.text("Open Sign — Image Metadata Inspection Report", M, y);
    y += 18;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(74, 85, 104);
    const discLines = doc.splitTextToSize(r.disclaimer, 515);
    doc.text(discLines, M, y);
    y += discLines.length * 12 + 12;

    const writeBlock = (heading, items) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(5, 108, 184);
      doc.text(heading, M, y);
      y += 15;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(11, 19, 43);
      items.forEach((line) => {
        const wLines = doc.splitTextToSize(line, 515);
        doc.text(wLines, M, y);
        y += wLines.length * 12 + 3;
      });
      y += 10;
    };

    writeBlock("Original Image", [
      `Filename: ${r.original.filename}`,
      `Format: ${r.original.format}  |  Dimensions: ${r.original.dimensions}  |  Size: ${formatBytes(r.original.fileSizeBytes)}`,
      `Metadata Found: EXIF (${r.original.metadataCounts.exif}), IPTC (${r.original.metadataCounts.iptc}), XMP (${r.original.metadataCounts.xmp}), Other (${r.original.metadataCounts.other})`,
      `GPS Present: ${r.original.metadataCounts.hasGps ? "Yes" : "No"}  |  C2PA Present: ${r.original.metadataCounts.hasC2pa ? "Yes" : "No"}`,
    ]);

    writeBlock(
      "AI-Related & Content Provenance Findings",
      r.original.aiRelatedFindings.length
        ? r.original.aiRelatedFindings.map((f) => `[${f.source}] ${f.field}: ${f.value}`)
        : ["No recognized AI-related metadata detected (absence of metadata does not prove human authorship)."]
    );

    if (r.cleaned) {
      writeBlock("Cleaned Image Verification", [
        `Cleaned Filename: ${r.cleaned.filename}`,
        `Format: ${r.cleaned.format}  |  New Size: ${formatBytes(r.cleaned.fileSizeBytes)}`,
        `Processing: ${r.cleaned.processingMethod}`,
        `Remaining Metadata Count: ${r.cleaned.remainingMetadataCount}`,
      ]);
    }

    doc.save("opensign-metadata-report.pdf");
    toast("Downloaded opensign-metadata-report.pdf");
  }

  /* ---------- Upload Handling & Workspace Reset ---------- */
  async function handleImageFile(file) {
    if (!file) return;
    if (file.size === 0) {
      toast("Uploaded image file is empty.", "error");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast("File exceeds the 50 MB browser memory limit.", "error");
      return;
    }

    try {
      const ab = await file.arrayBuffer();
      const bytes = new Uint8Array(ab);
      const fmt = detectImageFormat(bytes);
      if (fmt === "unknown") {
        toast("Unsupported or corrupted image format. Upload JPG, JPEG, PNG, WebP, or TIFF.", "error");
        return;
      }

      revokeUrls();
      state.originalFile = file;
      state.originalBytes = bytes;
      state.originalFormat = fmt;
      state.originalUrl = URL.createObjectURL(new Blob([bytes], { type: file.type || `image/${fmt}` }));
      state.cleanedBytes = null;
      state.cleanedInspection = null;

      state.originalInspection = await inspectImageBytes(bytes, file.name || `image.${fmt}`, file.type);

      $("step2").hidden = false;
      $("step3").hidden = false;
      $("step4").hidden = true;
      $("step5").hidden = true;

      renderInspectionPanel();
      $("step2").scrollIntoView({ behavior: "smooth", block: "start" });
      toast(`Inspected "${file.name || "pasted image"}" locally.`);
    } catch (err) {
      toast(err?.message || "Could not inspect image file.", "error");
    }
  }

  function resetWorkspace() {
    revokeUrls();
    state.originalFile = null;
    state.originalBytes = null;
    state.originalFormat = "";
    state.originalInspection = null;
    state.cleanedBytes = null;
    state.cleanedInspection = null;
    $("amFileSummary").hidden = true;
    $("step2").hidden = true;
    $("step3").hidden = true;
    $("step4").hidden = true;
    $("step5").hidden = true;
    updateStepper();
    toast("Workspace cleared from browser memory.");
  }

  function updateStepper() {
    $("amStep1")?.classList.toggle("is-done", Boolean(state.originalFile));
    $("amStep2")?.classList.toggle("is-done", Boolean(state.originalInspection));
    $("amStep3")?.classList.toggle("is-done", Boolean(state.originalInspection));
    $("amStep4")?.classList.toggle("is-done", Boolean(state.cleanedInspection));
    $("amStep5")?.classList.toggle("is-done", Boolean(state.cleanedInspection));
  }

  /* ---------- Event Wiring ---------- */
  function init() {
    const fileInput = $("amFileInput");
    const dz = $("amDropzone");

    fileInput.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (f) handleImageFile(f);
    });

    dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("is-over"); });
    dz.addEventListener("dragleave", () => dz.classList.remove("is-over"));
    dz.addEventListener("drop", (e) => {
      e.preventDefault();
      dz.classList.remove("is-over");
      const f = e.dataTransfer?.files?.[0];
      if (f) handleImageFile(f);
    });

    // Paste image from clipboard
    document.addEventListener("paste", (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) {
            handleImageFile(f);
            break;
          }
        }
      }
    });

    $("amReplaceBtn").addEventListener("click", () => fileInput.click());
    $("amResetBtn").addEventListener("click", resetWorkspace);

    // One-Click Remove GPS Privacy Action
    $("amRemoveGpsNowBtn").addEventListener("click", () => {
      runCleanImage({
        gps: true,
        camera: false,
        datetime: false,
        software: false,
        creator: false,
        copyright: false,
        keywords: false,
        description: false,
        comments: false,
        thumbnail: false,
        provenance: false,
        preserveIcc: true,
      });
    });

    // Removal Mode Tabs (Remove All Supported vs Selective)
    document.querySelectorAll("[data-rem-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.removalMode = btn.dataset.remMode;
        document.querySelectorAll("[data-rem-mode]").forEach((b) => b.classList.toggle("active", b === btn));
        $("amSelectiveBox").hidden = state.removalMode !== "selective";
        updateRemovalPreviewText();
      });
    });

    // Bind Checkboxes
    document.querySelectorAll("[data-opt]").forEach((cb) => {
      cb.addEventListener("change", () => {
        state.options[cb.dataset.opt] = cb.checked;
        updateRemovalPreviewText();
      });
    });

    $("amExportFormat").addEventListener("change", (e) => {
      state.exportFormat = e.target.value;
    });

    $("amCleanBtn").addEventListener("click", () => runCleanImage(null));

    // Comparison View Switcher (Side-by-Side / Before / After)
    document.querySelectorAll("[data-comp-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const m = btn.dataset.compMode;
        document.querySelectorAll("[data-comp-mode]").forEach((b) => b.classList.toggle("active", b === btn));
        const grid = $("amCompareGrid");
        grid.classList.toggle("is-toggle-before", m === "before");
        grid.classList.toggle("is-toggle-after", m === "after");
      });
    });

    // Report Exports
    $("amRepPdfBtn").addEventListener("click", exportReportPdf);
    $("amRepTxtBtn").addEventListener("click", exportReportTxt);
    $("amRepJsonBtn").addEventListener("click", exportReportJson);

    updateRemovalPreviewText();
  }

  init();
})();
