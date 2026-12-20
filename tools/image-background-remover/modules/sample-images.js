(function (root) {
  'use strict';

  const BGR = (root.OpenSignBGR = root.OpenSignBGR || {});

  function renderSampleToCanvas(kind, w = 640, h = 640) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');

    if (kind === 'product') {
      // Studio ceramic & glass serum bottle on a soft sunlit backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#DCE7F3');
      bg.addColorStop(0.66, '#E8EEF5');
      bg.addColorStop(0.661, '#CBD5E1');
      bg.addColorStop(1, '#B8C4D4');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Soft cast shadow on table
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.82, w * 0.19, h * 0.032, 0, 0, Math.PI * 2); ctx.fill();

      // Dropper cap
      ctx.fillStyle = '#1E293B';
      ctx.beginPath(); ctx.roundRect(w * 0.445, h * 0.13, w * 0.11, h * 0.12, 16); ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.fillRect(w * 0.415, h * 0.24, w * 0.17, h * 0.055);
      // Amber bottle body
      const bGrad = ctx.createLinearGradient(w * 0.32, 0, w * 0.68, 0);
      bGrad.addColorStop(0, '#6B3410');
      bGrad.addColorStop(0.3, '#B45309');
      bGrad.addColorStop(0.55, '#92400E');
      bGrad.addColorStop(1, '#451A03');
      ctx.fillStyle = bGrad;
      ctx.beginPath(); ctx.roundRect(w * 0.32, h * 0.295, w * 0.36, h * 0.52, [44, 44, 24, 24]); ctx.fill();
      // Specular glass highlight
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.roundRect(w * 0.355, h * 0.33, w * 0.035, h * 0.44, 12); ctx.fill();
      // Minimalist white label
      ctx.fillStyle = '#FAFAFA';
      ctx.beginPath(); ctx.roundRect(w * 0.355, h * 0.43, w * 0.29, h * 0.27, 8); ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${Math.round(w * 0.042)}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('BOTANICA', w * 0.5, h * 0.54);
      ctx.fillStyle = '#64748B';
      ctx.font = `500 ${Math.round(w * 0.024)}px Inter, sans-serif`;
      ctx.fillText('VITAMIN C SERUM', w * 0.5, h * 0.59);
      ctx.fillText('30 mL · PURE', w * 0.5, h * 0.64);
    } else if (kind === 'plant') {
      // Potted plant on warm cream wall
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#F6EFE6');
      bg.addColorStop(1, '#E6D8C8');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Terracotta pot
      ctx.fillStyle = '#C26D4A';
      ctx.beginPath();
      ctx.moveTo(w * 0.34, h * 0.60);
      ctx.lineTo(w * 0.66, h * 0.60);
      ctx.lineTo(w * 0.61, h * 0.87);
      ctx.lineTo(w * 0.39, h * 0.87);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#D4805C';
      ctx.beginPath(); ctx.roundRect(w * 0.32, h * 0.56, w * 0.36, h * 0.06, 8); ctx.fill();

      // Leaves
      const drawLeaf = (cx, cy, rx, ry, rot, col) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, ry * 0.85); ctx.lineTo(0, -ry * 0.85); ctx.stroke();
        ctx.restore();
      };
      ctx.strokeStyle = '#166534'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.58); ctx.lineTo(w * 0.36, h * 0.36); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.58); ctx.lineTo(w * 0.65, h * 0.34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.58); ctx.lineTo(w * 0.5, h * 0.24); ctx.stroke();
      drawLeaf(w * 0.34, h * 0.34, w * 0.095, h * 0.16, -0.55, '#15803D');
      drawLeaf(w * 0.66, h * 0.34, w * 0.095, h * 0.16, 0.55, '#166534');
      drawLeaf(w * 0.50, h * 0.25, w * 0.105, h * 0.175, 0.02, '#1E8E4E');
    } else {
      // Studio Headphones product on bright blue-grey gradient
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#DBEAFE');
      bg.addColorStop(1, '#BFDBFE');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Headband arc
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = w * 0.065;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.52, w * 0.26, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();

      // Inner silver band
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = w * 0.014;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.52, w * 0.23, Math.PI * 1.06, Math.PI * 1.94);
      ctx.stroke();

      // Left & Right ear cups
      const drawCup = (x) => {
        ctx.fillStyle = '#0F172A';
        ctx.beginPath(); ctx.roundRect(x - w * 0.075, h * 0.48, w * 0.15, h * 0.28, 36); ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.beginPath(); ctx.roundRect(x - w * 0.048, h * 0.52, w * 0.096, h * 0.20, 24); ctx.fill();
      };
      drawCup(w * 0.26);
      drawCup(w * 0.74);
    }

    return c;
  }

  const SAMPLES = [
    { id: 'product', label: 'Serum Bottle', fileName: 'sample-serum-bottle.png' },
    { id: 'plant', label: 'Potted Plant', fileName: 'sample-potted-plant.png' },
    { id: 'headphones', label: 'Headphones', fileName: 'sample-headphones.png' },
  ];

  function getSampleThumbDataUrl(kind) {
    return renderSampleToCanvas(kind, 160, 160).toDataURL('image/png');
  }

  async function getSampleFile(kind) {
    const spec = SAMPLES.find((s) => s.id === kind) || SAMPLES[0];
    const c = renderSampleToCanvas(spec.id, 768, 768);
    return new Promise((resolve) => {
      c.toBlob((blob) => {
        resolve(new File([blob], spec.fileName, { type: 'image/png' }));
      }, 'image/png');
    });
  }

  BGR.Samples = {
    SAMPLES,
    getSampleThumbDataUrl,
    getSampleFile,
  };
})(typeof window !== 'undefined' ? window : globalThis);
