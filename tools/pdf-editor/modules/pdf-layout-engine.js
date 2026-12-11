(function (root) {
  'use strict';

  const NS = (root.OpenSignPdfEditor = root.OpenSignPdfEditor || {});

  let measureCanvas = null;
  function getMeasureCtx() {
    if (!measureCanvas) {
      measureCanvas = document.createElement('canvas');
      measureCanvas.width = 10;
      measureCanvas.height = 10;
    }
    return measureCanvas.getContext('2d');
  }

  class PDFLayoutEngine {
    static measureTextFit(obj) {
      const ctx = getMeasureCtx();
      const text = String(obj.text || '');
      const fontSize = Math.max(6, Number(obj.fontSize) || 12);
      const lineHeight = Number(obj.lineHeight) || 1.3;
      const letterSpacing = Number(obj.letterSpacing) || 0;
      const pad = Number(obj.padding) || 2;
      const weight = obj.bold ? '700' : '400';
      const style = obj.italic ? 'italic' : 'normal';
      const family = obj.fontFamily || 'Helvetica, Arial, sans-serif';

      ctx.font = `${style} ${weight} ${fontSize}px ${family}`;

      const rawLines = text.split('\n');
      let maxLineW = 0;
      for (const ln of rawLines) {
        const w = ctx.measureText(ln).width + Math.max(0, ln.length - 1) * letterSpacing;
        if (w > maxLineW) maxLineW = w;
      }

      const requiredW = maxLineW + pad * 2 + 4;
      const requiredH = Math.max(fontSize * lineHeight, rawLines.length * fontSize * lineHeight) + pad * 2;
      const boxW = Math.max(16, Number(obj.w) || requiredW);
      const boxH = Math.max(14, Number(obj.h) || requiredH);

      const overflowsWidth = requiredW > boxW + 2;
      const overflowsHeight = requiredH > boxH + 3;

      return {
        requiredW,
        requiredH,
        overflows: overflowsWidth || overflowsHeight,
        overflowsWidth,
        overflowsHeight,
      };
    }

    static autoFitTextToBox(obj) {
      const minSize = 7;
      let size = Math.max(minSize, Number(obj.fontSize) || 12);
      while (size > minSize) {
        const check = this.measureTextFit({ ...obj, fontSize: size });
        if (!check.overflows) break;
        size = Math.max(minSize, +(size - 0.5).toFixed(1));
      }
      obj.fontSize = size;
      return this.measureTextFit(obj);
    }

    static wrapTextLines(text, obj, maxWidthPt) {
      const ctx = getMeasureCtx();
      const fontSize = Math.max(6, Number(obj.fontSize) || 12);
      const weight = obj.bold ? '700' : '400';
      const style = obj.italic ? 'italic' : 'normal';
      const family = obj.fontFamily || 'Helvetica, Arial, sans-serif';
      ctx.font = `${style} ${weight} ${fontSize}px ${family}`;

      const outLines = [];
      for (const para of String(text || '').split('\n')) {
        if (!para.trim()) {
          outLines.push('');
          continue;
        }
        const words = para.split(/\s+/);
        let cur = '';
        for (const w of words) {
          const test = cur ? `${cur} ${w}` : w;
          if (ctx.measureText(test).width <= maxWidthPt || !cur) {
            cur = test;
          } else {
            outLines.push(cur);
            cur = w;
          }
        }
        if (cur) outLines.push(cur);
      }
      return outLines;
    }

    static computeSnapGuides(movingRect, pg, baseW, baseH, excludeId) {
      const SNAP_TOL = 4;
      const guides = [];
      let snappedX = movingRect.x;
      let snappedY = movingRect.y;

      const xTargets = [{ val: 24 }, { val: baseW / 2 }, { val: baseW - 24 }];
      const yTargets = [{ val: 24 }, { val: baseH / 2 }, { val: baseH - 24 }];

      for (const other of pg.objects || []) {
        if (other.id === excludeId) continue;
        xTargets.push({ val: other.x }, { val: other.x + (other.w || 0) / 2 }, { val: other.x + (other.w || 0) });
        yTargets.push({ val: other.y }, { val: other.y + (other.h || 0) / 2 }, { val: other.y + (other.h || 0) });
      }

      const xEdges = [
        { offset: 0, pos: movingRect.x },
        { offset: movingRect.w / 2, pos: movingRect.x + movingRect.w / 2 },
        { offset: movingRect.w, pos: movingRect.x + movingRect.w },
      ];
      for (const edge of xEdges) {
        const hit = xTargets.find((t) => Math.abs(t.val - edge.pos) <= SNAP_TOL);
        if (hit) {
          snappedX = hit.val - edge.offset;
          guides.push({ axis: 'x', pos: hit.val });
          break;
        }
      }

      const yEdges = [
        { offset: 0, pos: movingRect.y },
        { offset: movingRect.h / 2, pos: movingRect.y + movingRect.h / 2 },
        { offset: movingRect.h, pos: movingRect.y + movingRect.h },
      ];
      for (const edge of yEdges) {
        const hit = yTargets.find((t) => Math.abs(t.val - edge.pos) <= SNAP_TOL);
        if (hit) {
          snappedY = hit.val - edge.offset;
          guides.push({ axis: 'y', pos: hit.val });
          break;
        }
      }

      return { x: snappedX, y: snappedY, guides };
    }
  }

  class PDFCollisionDetector {
    static rectsOverlap(a, b, pad = 1) {
      return !(
        a.x + a.w - pad <= b.x ||
        b.x + b.w - pad <= a.x ||
        a.y + a.h - pad <= b.y ||
        b.y + b.h - pad <= a.y
      );
    }

    static detectConflicts(targetObj, pg) {
      if (!targetObj || !pg) return [];
      const conflicts = [];

      for (const other of pg.objects || []) {
        if (other.id === targetObj.id) continue;
        if (['highlight', 'underline', 'strike', 'whiteout'].includes(other.type)) continue;
        if (['highlight', 'underline', 'strike', 'whiteout'].includes(targetObj.type)) continue;
        if (this.rectsOverlap(targetObj, other, 2)) {
          conflicts.push({
            kind: 'object',
            id: other.id,
            label: other.type === 'text' ? `"${(other.text || '').slice(0, 24)}"` : other.type,
            rect: { x: other.x, y: other.y, w: other.w, h: other.h },
          });
        }
      }

      const replacedLineIds = new Set(
        (pg.objects || []).map((o) => o.sourceLineId).filter(Boolean)
      );
      for (const ln of pg.textLines || []) {
        if (replacedLineIds.has(ln.id) || ln.id === targetObj.sourceLineId) continue;
        if (this.rectsOverlap(targetObj, ln, 2)) {
          conflicts.push({
            kind: 'pdf_text',
            id: ln.id,
            label: `"${(ln.text || '').slice(0, 26)}"`,
            rect: { x: ln.x, y: ln.y, w: ln.w, h: ln.h },
          });
        }
      }

      return conflicts;
    }
  }

  NS.PDFLayoutEngine = PDFLayoutEngine;
  NS.PDFCollisionDetector = PDFCollisionDetector;
})(typeof window !== 'undefined' ? window : globalThis);
