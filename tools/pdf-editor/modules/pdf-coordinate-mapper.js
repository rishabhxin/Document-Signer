(function (root) {
  'use strict';

  const NS = (root.OpenSignPdfEditor = root.OpenSignPdfEditor || {});

  class PDFCoordinateMapper {
    static getDisplayDimensions(pg) {
      if (!pg) return { baseW: 595.28, baseH: 841.89, swapped: false, normRot: 0 };
      const normRot = (((pg.rotation || 0) % 360) + 360) % 360;
      const swapped = normRot === 90 || normRot === 270;
      return {
        baseW: swapped ? pg.height : pg.width,
        baseH: swapped ? pg.width : pg.height,
        swapped,
        normRot,
      };
    }

    static editorRectToPdfRect(rect, pageHeightPt) {
      return {
        x: Number(rect.x) || 0,
        y: pageHeightPt - (Number(rect.y) || 0) - (Number(rect.h) || 0),
        w: Math.max(1, Number(rect.w) || 1),
        h: Math.max(1, Number(rect.h) || 1),
      };
    }

    static pdfRectToEditorRect(pdfRect, pageHeightPt) {
      return {
        x: Number(pdfRect.x) || 0,
        y: pageHeightPt - (Number(pdfRect.y) || 0) - (Number(pdfRect.h) || 0),
        w: Math.max(1, Number(pdfRect.w) || 1),
        h: Math.max(1, Number(pdfRect.h) || 1),
      };
    }

    static editorToCssPx(rect, zoom) {
      const z = Number(zoom) || 1;
      return {
        left: rect.x * z,
        top: rect.y * z,
        width: rect.w * z,
        height: rect.h * z,
      };
    }

    static clientToEditorPoint(clientX, clientY, stageEl, zoom) {
      if (!stageEl) return { x: 0, y: 0 };
      const box = stageEl.getBoundingClientRect();
      const z = Number(zoom) || 1;
      return {
        x: (clientX - box.left) / z,
        y: (clientY - box.top) / z,
      };
    }

    static applyMatrix(m, x, y) {
      return {
        x: m[0] * x + m[2] * y + m[4],
        y: m[1] * x + m[3] * y + m[5],
      };
    }

    static multiplyMatrix(m1, m2) {
      return [
        m1[0] * m2[0] + m1[2] * m2[1],
        m1[1] * m2[0] + m1[3] * m2[1],
        m1[0] * m2[2] + m1[2] * m2[3],
        m1[1] * m2[2] + m1[3] * m2[3],
        m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
        m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
      ];
    }

    static transformUnitBoxToViewport(ctm, vpTransform) {
      const m = this.multiplyMatrix(vpTransform, ctm);
      const pts = [
        this.applyMatrix(m, 0, 0),
        this.applyMatrix(m, 1, 0),
        this.applyMatrix(m, 0, 1),
        this.applyMatrix(m, 1, 1),
      ];
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const angleRad = Math.atan2(m[1], m[0]);
      return {
        x: minX,
        y: minY,
        w: Math.max(4, maxX - minX),
        h: Math.max(4, maxY - minY),
        rotation: Math.round((angleRad * 180) / Math.PI),
      };
    }
  }

  NS.PDFCoordinateMapper = PDFCoordinateMapper;
})(typeof window !== 'undefined' ? window : globalThis);
