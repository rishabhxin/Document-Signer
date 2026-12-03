(function (root) {
  "use strict";

  const NS = (root.OpenSignWB = root.OpenSignWB || {});

  const STICKY_COLORS = ["#FEF08A", "#EAE8FA", "#D1FAE5", "#FCE7F3", "#FFEDD5", "#E0F2FE"];
  const IMAGE_CACHE = new Map();

  function uid(prefix = "obj") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function loadImageCached(dataUrl, onLoad) {
    if (!dataUrl) return null;
    if (IMAGE_CACHE.has(dataUrl)) return IMAGE_CACHE.get(dataUrl);
    const img = new Image();
    img.onload = () => onLoad?.();
    img.src = dataUrl;
    IMAGE_CACHE.set(dataUrl, img);
    return img;
  }

  /* =========================================================
     Safe SVG Sanitizer for Uploaded SVG Media
     ========================================================= */
  function sanitizeSvgText(svgRaw) {
    const doc = new DOMParser().parseFromString(String(svgRaw || ""), "image/svg+xml");
    doc.querySelectorAll("script, foreignObject, iframe, object, embed, animate, set").forEach((el) => el.remove());
    doc.querySelectorAll("*").forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        const n = attr.name.toLowerCase();
        const v = attr.value.trim().toLowerCase();
        if (n.startsWith("on") || v.startsWith("javascript:") || v.startsWith("data:text/html")) {
          el.removeAttribute(attr.name);
        }
      }
    });
    const svg = doc.documentElement;
    if (!svg || svg.tagName.toLowerCase() !== "svg") throw new Error("Invalid SVG file.");
    return new XMLSerializer().serializeToString(svg);
  }

  const MediaImporter = {
    async fileToDataUrl(file) {
      const MAX = 12 * 1024 * 1024;
      if (file.size > MAX) throw new Error("Image exceeds 12 MB limit.");
      const name = (file.name || "").toLowerCase();
      if (file.type === "image/svg+xml" || name.endsWith(".svg")) {
        const cleanSvg = sanitizeSvgText(await file.text());
        return {
          dataUrl: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(cleanSvg),
          w: 320,
          h: 220,
        };
      }
      if (!/^image\/(png|jpeg|jpg|webp|gif)$/.test(file.type) && !/\.(png|jpe?g|webp|gif)$/i.test(name)) {
        throw new Error("Unsupported image format. Use PNG, JPG, SVG, or WebP.");
      }
      return new Promise((resolve, reject) => {
        const u = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          const maxDim = 1400;
          const sc = Math.min(1, maxDim / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(img.width * sc));
          c.height = Math.max(1, Math.round(img.height * sc));
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(u);
          const dispScale = Math.min(1, 420 / Math.max(c.width, c.height));
          resolve({
            dataUrl: c.toDataURL("image/png"),
            w: Math.round(c.width * dispScale),
            h: Math.round(c.height * dispScale),
          });
        };
        img.onerror = () => { URL.revokeObjectURL(u); reject(new Error("Could not decode image.")); };
        img.src = u;
      });
    },
  };

  /* =========================================================
     PDFImporter (PDF.js Page Picker -> Canvas Objects)
     ========================================================= */
  const PDFImporter = {
    async loadPdf(file) {
      if (!window.pdfjsLib) throw new Error("PDF.js not loaded.");
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      const bytes = new Uint8Array(await file.arrayBuffer());
      return await window.pdfjsLib.getDocument({ data: bytes }).promise;
    },

    async renderPageToDataUrl(pdf, pageNum) {
      const page = await pdf.getPage(pageNum);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = Math.min(2.0, 1200 / Math.max(vp1.width, vp1.height));
      const vp = page.getViewport({ scale });
      const c = document.createElement("canvas");
      c.width = Math.ceil(vp.width);
      c.height = Math.ceil(vp.height);
      await page.render({ canvasContext: c.getContext("2d", { alpha: false }), viewport: vp }).promise;
      const dataUrl = c.toDataURL("image/jpeg", 0.9);
      const dispW = Math.min(540, Math.round(vp1.width * 0.85));
      const dispH = Math.round(dispW * (vp1.height / vp1.width));
      c.width = 0;
      page.cleanup?.();
      return { dataUrl, w: dispW, h: dispH };
    },
  };

  /* =========================================================
     Geometry & Bounding Helpers
     ========================================================= */
  function getObjectBounds(obj, allObjectsMap) {
    if (!obj) return { x: 0, y: 0, w: 0, h: 0 };
    if (obj.type === "path" && Array.isArray(obj.points) && obj.points.length) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const pt of obj.points) {
        if (pt.x < minX) minX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y > maxY) maxY = pt.y;
      }
      const pad = Math.max(6, (obj.strokeWidth || 2) * 2);
      return { x: minX - pad, y: minY - pad, w: Math.max(12, maxX - minX + pad * 2), h: Math.max(12, maxY - minY + pad * 2) };
    }
    if (obj.type === "connector" || obj.type === "line" || obj.type === "arrow" || obj.type === "double-arrow") {
      const pts = getConnectorEndpoints(obj, allObjectsMap);
      const minX = Math.min(pts.x1, pts.x2), minY = Math.min(pts.y1, pts.y2);
      const maxX = Math.max(pts.x1, pts.x2), maxY = Math.max(pts.y1, pts.y2);
      return { x: minX - 8, y: minY - 8, w: Math.max(16, maxX - minX + 16), h: Math.max(16, maxY - minY + 16) };
    }
    return { x: obj.x || 0, y: obj.y || 0, w: Math.max(20, obj.w || 120), h: Math.max(20, obj.h || 80) };
  }

  function getConnectorEndpoints(obj, objectsMap) {
    let x1 = obj.x || 0, y1 = obj.y || 0, x2 = obj.x2 ?? (x1 + 140), y2 = obj.y2 ?? y1;
    if (obj.fromId && objectsMap?.[obj.fromId]) {
      const b = getObjectBounds(objectsMap[obj.fromId], objectsMap);
      x1 = b.x + b.w / 2;
      y1 = b.y + b.h / 2;
    }
    if (obj.toId && objectsMap?.[obj.toId]) {
      const b = getObjectBounds(objectsMap[obj.toId], objectsMap);
      x2 = b.x + b.w / 2;
      y2 = b.y + b.h / 2;
    }
    return { x1, y1, x2, y2 };
  }

  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function hitTestObject(wx, wy, obj, objectsMap) {
    if (obj.type === "path" && Array.isArray(obj.points)) {
      const tol = Math.max(10, (obj.strokeWidth || 3) + 6);
      for (let i = 1; i < obj.points.length; i++) {
        if (pointToSegmentDist(wx, wy, obj.points[i - 1].x, obj.points[i - 1].y, obj.points[i].x, obj.points[i].y) <= tol) {
          return true;
        }
      }
      return false;
    }
    if (obj.type === "connector" || obj.type === "line" || obj.type === "arrow" || obj.type === "double-arrow") {
      const pts = getConnectorEndpoints(obj, objectsMap);
      return pointToSegmentDist(wx, wy, pts.x1, pts.y1, pts.x2, pts.y2) <= 12;
    }
    const b = getObjectBounds(obj, objectsMap);
    // Frames are hit on their title/border so objects inside remain selectable
    if (obj.type === "frame") {
      const inTitle = wx >= b.x && wx <= b.x + 220 && wy >= b.y - 30 && wy <= b.y + 8;
      const onBorder =
        wx >= b.x - 8 && wx <= b.x + b.w + 8 && wy >= b.y - 8 && wy <= b.y + b.h + 8 &&
        !(wx > b.x + 12 && wx < b.x + b.w - 12 && wy > b.y + 12 && wy < b.y + b.h - 12);
      return inTitle || onBorder;
    }
    return wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h;
  }

  /* =========================================================
     Canvas 2D Drawing Primitives
     ========================================================= */
  function wrapCanvasText(ctx, text, maxW) {
    const out = [];
    for (const para of String(text || "").split("\n")) {
      const words = para.split(" ");
      let cur = "";
      for (const w of words) {
        const test = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(test).width > maxW && cur) { out.push(cur); cur = w; }
        else cur = test;
      }
      out.push(cur);
    }
    return out;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawArrowHead(ctx, x1, y1, x2, y2, size = 11) {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - size * Math.cos(ang - Math.PI / 6), y2 - size * Math.sin(ang - Math.PI / 6));
    ctx.lineTo(x2 - size * Math.cos(ang + Math.PI / 6), y2 - size * Math.sin(ang + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }

  function drawSingleObject(ctx, obj, objectsMap, onImageReady) {
    ctx.save();
    ctx.globalAlpha = obj.opacity ?? 1;

    const strokeColor = obj.stroke || "#191925";
    const fillColor = obj.fill || "transparent";
    const strokeW = obj.strokeWidth ?? 2;

    if (obj.lineStyle === "dashed") ctx.setLineDash([8, 6]);
    else if (obj.lineStyle === "dotted") ctx.setLineDash([2, 5]);

    const b = getObjectBounds(obj, objectsMap);
    if (obj.rotation && obj.type !== "path" && obj.type !== "connector") {
      ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
      ctx.rotate((obj.rotation * Math.PI) / 180);
      ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
    }

    if (obj.type === "path") {
      const pts = obj.points || [];
      if (pts.length >= 2) {
        ctx.beginPath();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = strokeW;
        if (obj.brush === "highlighter") ctx.globalAlpha = Math.min(0.36, obj.opacity ?? 0.36);
        else if (obj.brush === "pencil") ctx.globalAlpha = Math.min(0.72, obj.opacity ?? 0.72);
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i].x + pts[i + 1].x) / 2;
          const my = (pts[i].y + pts[i + 1].y) / 2;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (obj.type === "connector" || obj.type === "line" || obj.type === "arrow" || obj.type === "double-arrow") {
      const { x1, y1, x2, y2 } = getConnectorEndpoints(obj, objectsMap);
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = strokeColor;
      ctx.lineWidth = strokeW;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (obj.type === "arrow" || obj.type === "double-arrow" || obj.type === "connector") {
        drawArrowHead(ctx, x1, y1, x2, y2, Math.max(9, strokeW * 4));
      }
      if (obj.type === "double-arrow") {
        drawArrowHead(ctx, x2, y2, x1, y1, Math.max(9, strokeW * 4));
      }
      if (obj.text) {
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        ctx.font = `600 12px Inter, sans-serif`;
        const tw = ctx.measureText(obj.text).width + 12;
        ctx.fillStyle = "#FFFFFF";
        drawRoundedRect(ctx, mx - tw / 2, my - 11, tw, 22, 6);
        ctx.fill();
        ctx.strokeStyle = "#E8E7EF";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "#191925";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(obj.text, mx, my);
      }
      ctx.restore();
      return;
    }

    if (obj.type === "frame") {
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#8176D9";
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, b.x, b.y, b.w, b.h, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#8176D9";
      ctx.font = "600 13px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText(obj.text || "Frame", b.x + 4, b.y - 8);
      ctx.restore();
      return;
    }

    if (obj.type === "sticky") {
      ctx.shadowColor = "rgba(25,25,37,0.12)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = obj.fill || "#FEF08A";
      drawRoundedRect(ctx, b.x, b.y, b.w, b.h, 10);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = "rgba(25,25,37,0.08)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#191925";
      const fs = obj.fontSize || 14;
      ctx.font = `500 ${fs}px ${obj.fontFamily || "Inter"}, sans-serif`;
      ctx.textAlign = obj.textAlign || "left";
      ctx.textBaseline = "top";
      const lines = wrapCanvasText(ctx, obj.text || "", b.w - 24);
      const tx = obj.textAlign === "center" ? b.x + b.w / 2 : obj.textAlign === "right" ? b.x + b.w - 12 : b.x + 12;
      lines.forEach((ln, i) => ctx.fillText(ln, tx, b.y + 14 + i * (fs * 1.38)));

      // Dot voting counter badge
      if (obj.votes && obj.votes > 0) {
        const vx = b.x + b.w - 34, vy = b.y + b.h - 24;
        ctx.fillStyle = "#8176D9";
        drawRoundedRect(ctx, vx, vy, 28, 18, 9);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "700 10.5px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`+${obj.votes}`, vx + 14, vy + 9);
      }
      ctx.restore();
      return;
    }

    if (obj.type === "text") {
      const fs = obj.fontSize || 18;
      ctx.fillStyle = obj.stroke || "#191925";
      ctx.font = `600 ${fs}px ${obj.fontFamily || "Inter"}, sans-serif`;
      ctx.textAlign = obj.textAlign || "left";
      ctx.textBaseline = "top";
      const lines = wrapCanvasText(ctx, obj.text || "Double-click to edit", Math.max(80, b.w));
      const tx = obj.textAlign === "center" ? b.x + b.w / 2 : obj.textAlign === "right" ? b.x + b.w : b.x;
      lines.forEach((ln, i) => ctx.fillText(ln, tx, b.y + i * (fs * 1.35)));
      ctx.restore();
      return;
    }

    if (obj.type === "image" || obj.type === "pdf-page") {
      const img = loadImageCached(obj.dataUrl, onImageReady);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, b.x, b.y, b.w, b.h);
      } else {
        ctx.fillStyle = "#F7F7FC";
        ctx.fillRect(b.x, b.y, b.w, b.h);
      }
      ctx.strokeStyle = "#E8E7EF";
      ctx.lineWidth = 1;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.restore();
      return;
    }

    if (obj.type === "comment-pin") {
      ctx.fillStyle = "#8176D9";
      ctx.beginPath();
      ctx.arc(b.x + 14, b.y + 14, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 12px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("C", b.x + 14, b.y + 14);
      ctx.restore();
      return;
    }

    // Standard & Flowchart Shapes
    ctx.fillStyle = fillColor === "transparent" ? "rgba(0,0,0,0)" : fillColor;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeW;

    if (obj.type === "rect" || obj.type === "flowchart-process") {
      ctx.beginPath();
      ctx.rect(b.x, b.y, b.w, b.h);
    } else if (obj.type === "roundrect" || obj.type === "flowchart-start") {
      drawRoundedRect(ctx, b.x, b.y, b.w, b.h, obj.type === "flowchart-start" ? b.h / 2 : 12);
    } else if (obj.type === "circle" || obj.type === "ellipse") {
      ctx.beginPath();
      ctx.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
    } else if (obj.type === "triangle") {
      ctx.beginPath();
      ctx.moveTo(b.x + b.w / 2, b.y);
      ctx.lineTo(b.x + b.w, b.y + b.h);
      ctx.lineTo(b.x, b.y + b.h);
      ctx.closePath();
    } else if (obj.type === "diamond" || obj.type === "flowchart-decision") {
      ctx.beginPath();
      ctx.moveTo(b.x + b.w / 2, b.y);
      ctx.lineTo(b.x + b.w, b.y + b.h / 2);
      ctx.lineTo(b.x + b.w / 2, b.y + b.h);
      ctx.lineTo(b.x, b.y + b.h / 2);
      ctx.closePath();
    } else if (obj.type === "polygon") {
      ctx.beginPath();
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i - Math.PI / 2;
        const px = cx + (b.w / 2) * Math.cos(ang), py = cy + (b.h / 2) * Math.sin(ang);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (obj.type === "flowchart-io") {
      const skew = Math.min(24, b.w * 0.18);
      ctx.beginPath();
      ctx.moveTo(b.x + skew, b.y);
      ctx.lineTo(b.x + b.w, b.y);
      ctx.lineTo(b.x + b.w - skew, b.y + b.h);
      ctx.lineTo(b.x, b.y + b.h);
      ctx.closePath();
    } else if (obj.type === "flowchart-db") {
      const ry = Math.min(14, b.h * 0.18);
      ctx.beginPath();
      ctx.ellipse(b.x + b.w / 2, b.y + ry, b.w / 2, ry, 0, Math.PI, Math.PI * 2);
      ctx.lineTo(b.x + b.w, b.y + b.h - ry);
      ctx.ellipse(b.x + b.w / 2, b.y + b.h - ry, b.w / 2, ry, 0, 0, Math.PI);
      ctx.closePath();
    } else if (obj.type === "flowchart-doc") {
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + b.w, b.y);
      ctx.lineTo(b.x + b.w, b.y + b.h - 14);
      ctx.quadraticCurveTo(b.x + b.w * 0.75, b.y + b.h - 26, b.x + b.w * 0.5, b.y + b.h - 12);
      ctx.quadraticCurveTo(b.x + b.w * 0.25, b.y + b.h + 2, b.x, b.y + b.h - 12);
      ctx.closePath();
    } else {
      drawRoundedRect(ctx, b.x, b.y, b.w, b.h, 8);
    }

    if (fillColor && fillColor !== "transparent") ctx.fill();
    ctx.stroke();

    if (obj.type === "flowchart-db") {
      const ry = Math.min(14, b.h * 0.18);
      ctx.beginPath();
      ctx.ellipse(b.x + b.w / 2, b.y + ry, b.w / 2, ry, 0, 0, Math.PI);
      ctx.stroke();
    }

    // Centered label inside shape
    if (obj.text) {
      ctx.setLineDash([]);
      const fs = obj.fontSize || 13;
      ctx.fillStyle = "#191925";
      ctx.font = `600 ${fs}px ${obj.fontFamily || "Inter"}, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const lines = wrapCanvasText(ctx, obj.text, b.w - 18);
      const startY = b.y + b.h / 2 - ((lines.length - 1) * fs * 1.25) / 2;
      lines.forEach((ln, i) => ctx.fillText(ln, b.x + b.w / 2, startY + i * fs * 1.25));
    }

    ctx.restore();
  }

  /* =========================================================
     ExportManager (PNG, JPG, Vector SVG, PDF via pdf-lib, JSON)
     ========================================================= */
  const ExportManager = {
    computeExportBox(objectsList) {
      if (!objectsList.length) return { x: 0, y: 0, w: 1200, h: 800 };
      const map = Object.fromEntries(objectsList.map((o) => [o.id, o]));
      let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
      for (const o of objectsList) {
        const b = getObjectBounds(o, map);
        x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y);
        x2 = Math.max(x2, b.x + b.w); y2 = Math.max(y2, b.y + b.h);
      }
      const pad = 40;
      return { x: x1 - pad, y: y1 - pad, w: Math.max(200, x2 - x1 + pad * 2), h: Math.max(200, y2 - y1 + pad * 2) };
    },

    renderToCanvas(objectsList, allObjectsMap, { bounds, scale = 2, transparent = false }) {
      const box = bounds || this.computeExportBox(objectsList);
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.min(6000, Math.round(box.w * scale)));
      c.height = Math.max(1, Math.min(6000, Math.round(box.h * scale)));
      const ctx = c.getContext("2d");
      if (!transparent) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, c.width, c.height);
      }
      ctx.scale(c.width / box.w, c.height / box.h);
      ctx.translate(-box.x, -box.y);
      const sorted = [...objectsList].sort((a, b) => (a.z || 0) - (b.z || 0));
      for (const obj of sorted) drawSingleObject(ctx, obj, allObjectsMap);
      return c;
    },

    buildSvg(objectsList, allObjectsMap, bounds) {
      const box = bounds || this.computeExportBox(objectsList);
      const escXml = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      const sorted = [...objectsList].sort((a, b) => (a.z || 0) - (b.z || 0));
      const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(box.w)}" height="${Math.round(box.h)}" viewBox="${Math.round(box.x)} ${Math.round(box.y)} ${Math.round(box.w)} ${Math.round(box.h)}">`, `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="#FFFFFF"/>`];

      for (const o of sorted) {
        const b = getObjectBounds(o, allObjectsMap);
        const op = o.opacity ?? 1;
        if (o.type === "path" && o.points?.length >= 2) {
          const d = o.points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
          parts.push(`<path d="${d}" fill="none" stroke="${escXml(o.stroke || "#191925")}" stroke-width="${o.strokeWidth || 2}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`);
        } else if (o.type === "connector" || o.type === "line" || o.type === "arrow" || o.type === "double-arrow") {
          const pts = getConnectorEndpoints(o, allObjectsMap);
          parts.push(`<line x1="${pts.x1}" y1="${pts.y1}" x2="${pts.x2}" y2="${pts.y2}" stroke="${escXml(o.stroke || "#191925")}" stroke-width="${o.strokeWidth || 2}" opacity="${op}"/>`);
        } else if (o.type === "circle" || o.type === "ellipse") {
          parts.push(`<ellipse cx="${b.x + b.w / 2}" cy="${b.y + b.h / 2}" rx="${b.w / 2}" ry="${b.h / 2}" fill="${escXml(o.fill || "none")}" stroke="${escXml(o.stroke || "#191925")}" stroke-width="${o.strokeWidth || 2}" opacity="${op}"/>`);
        } else if (o.type === "image" || o.type === "pdf-page") {
          parts.push(`<image href="${escXml(o.dataUrl)}" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>`);
        } else if (o.type === "text") {
          parts.push(`<text x="${b.x}" y="${b.y + (o.fontSize || 18)}" font-family="Inter, sans-serif" font-size="${o.fontSize || 18}" font-weight="600" fill="${escXml(o.stroke || "#191925")}">${escXml(o.text || "")}</text>`);
        } else {
          const fill = o.type === "sticky" ? (o.fill || "#FEF08A") : (o.fill && o.fill !== "transparent" ? o.fill : "none");
          parts.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${o.type === "sticky" || o.type === "roundrect" ? 10 : 0}" fill="${escXml(fill)}" stroke="${escXml(o.stroke || "#191925")}" stroke-width="${o.type === "sticky" ? 1 : (o.strokeWidth || 2)}" opacity="${op}"/>`);
          if (o.text) {
            parts.push(`<text x="${b.x + b.w / 2}" y="${b.y + b.h / 2 + 5}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${o.fontSize || 14}" fill="#191925">${escXml(o.text)}</text>`);
          }
        }
      }
      parts.push("</svg>");
      return parts.join("\n");
    },

    async buildPdfBytes(objectsList, allObjectsMap, { pageSize = "A4", orientation = "landscape", frames = null }) {
      const { PDFDocument } = window.PDFLib;
      const doc = await PDFDocument.create();
      const sizes = { A4: [595.28, 841.89], Letter: [612, 792] };
      const [sw, sh] = sizes[pageSize] || sizes.A4;
      const pw = orientation === "landscape" ? sh : sw;
      const ph = orientation === "landscape" ? sw : sh;

      const targets = frames && frames.length ? frames.map((f) => ({ x: f.x, y: f.y, w: f.w, h: f.h })) : [this.computeExportBox(objectsList)];

      for (const box of targets) {
        const canvas = this.renderToCanvas(objectsList, allObjectsMap, { bounds: box, scale: 2, transparent: false });
        const pngData = canvas.toDataURL("image/png").split(",")[1];
        const bin = atob(pngData);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const img = await doc.embedPng(bytes);
        const page = doc.addPage([pw, ph]);
        const m = 24;
        const sc = Math.min((pw - m * 2) / img.width, (ph - m * 2) / img.height);
        const dw = img.width * sc, dh = img.height * sc;
        page.drawImage(img, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
        canvas.width = 0;
      }

      return await doc.save();
    },
  };

  NS.uid = uid;
  NS.STICKY_COLORS = STICKY_COLORS;
  NS.MediaImporter = MediaImporter;
  NS.PDFImporter = PDFImporter;
  NS.ExportManager = ExportManager;
  NS.getObjectBounds = getObjectBounds;
  NS.getConnectorEndpoints = getConnectorEndpoints;
  NS.hitTestObject = hitTestObject;
  NS.drawSingleObject = drawSingleObject;
})(typeof window !== "undefined" ? window : globalThis);
