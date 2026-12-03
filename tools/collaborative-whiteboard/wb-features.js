(function (root) {
  "use strict";

  const NS = (root.OpenSignWB = root.OpenSignWB || {});
  const TESSERACT_CDN = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";

  function makeObj(base) {
    return {
      id: NS.uid(base.type || "obj"),
      stroke: "#191925",
      fill: "#FFFFFF",
      strokeWidth: 2,
      opacity: 1,
      fontSize: 14,
      fontFamily: "Inter",
      textAlign: "left",
      lineStyle: "solid",
      rotation: 0,
      locked: false,
      z: Date.now(),
      updatedAt: Date.now(),
      ...base,
    };
  }

  /* =========================================================
     TemplatesEngine (11 Editable Canvas Templates)
     ========================================================= */
  const TemplatesEngine = {
    catalog: [
      { id: "swot", name: "SWOT Analysis", cat: "Brainstorming", desc: "Strengths, Weaknesses, Opportunities, Threats" },
      { id: "bmc", name: "Business Model Canvas", cat: "Strategy", desc: "9-block business strategy framework" },
      { id: "retro", name: "Team Retrospective", cat: "Agile", desc: "What went well, Improve, Action items" },
      { id: "project", name: "Project Planning", cat: "Planning", desc: "Backlog, In Progress, Review, Done" },
      { id: "meeting", name: "Meeting Notes", cat: "Collaboration", desc: "Agenda, Key Decisions, Owners" },
      { id: "mindmap", name: "Mind Map", cat: "Brainstorming", desc: "Central topic with connected branches" },
      { id: "flowchart", name: "Business Flowchart", cat: "Diagram", desc: "Start, process, decision, and end flow" },
      { id: "journey", name: "User Journey", cat: "Product", desc: "Awareness, Onboarding, Activation, Retention" },
      { id: "workflow", name: "Workflow Diagram", cat: "Operations", desc: "Input, review, approval, and delivery" },
      { id: "orgchart", name: "Organisational Chart", cat: "HR & Team", desc: "Leadership and department hierarchy" },
      { id: "decision", name: "Decision Tree", cat: "Diagram", desc: "Root question with Yes/No outcome branches" },
      { id: "arch", name: "System Architecture", cat: "Tech", desc: "Client, API Gateway, Services, Database" },
    ],

    generate(id, ox = 120, oy = 100) {
      const objs = [];
      const add = (o) => { const m = makeObj(o); objs.push(m); return m; };

      if (id === "swot") {
        add({ type: "frame", x: ox - 20, y: oy - 20, w: 680, h: 480, text: "SWOT Analysis" });
        const quads = [
          { t: "Strengths", x: ox, y: oy, c: "#D1FAE5" },
          { t: "Weaknesses", x: ox + 330, y: oy, c: "#FCE7F3" },
          { t: "Opportunities", x: ox, y: oy + 230, c: "#EAE8FA" },
          { t: "Threats", x: ox + 330, y: oy + 230, c: "#FEF08A" },
        ];
        quads.forEach((q) => {
          add({ type: "roundrect", x: q.x, y: q.y, w: 310, h: 210, fill: "#F7F7FC", stroke: "#D9D7E6", text: "" });
          add({ type: "text", x: q.x + 14, y: q.y + 12, w: 200, h: 28, text: q.t, fontSize: 15, stroke: "#8176D9" });
          add({ type: "sticky", x: q.x + 16, y: q.y + 50, w: 135, h: 120, fill: q.c, text: `Add ${q.t.toLowerCase()}...` });
        });
      } else if (id === "bmc") {
        add({ type: "frame", x: ox - 20, y: oy - 20, w: 940, h: 520, text: "Business Model Canvas" });
        const cols = [
          { t: "Key Partners", x: ox, y: oy, w: 175, h: 330, c: "#EAE8FA" },
          { t: "Key Activities", x: ox + 185, y: oy, w: 175, h: 160, c: "#E0F2FE" },
          { t: "Key Resources", x: ox + 185, y: oy + 170, w: 175, h: 160, c: "#E0F2FE" },
          { t: "Value Propositions", x: ox + 370, y: oy, w: 175, h: 330, c: "#FEF08A" },
          { t: "Relationships", x: ox + 555, y: oy, w: 175, h: 160, c: "#D1FAE5" },
          { t: "Channels", x: ox + 555, y: oy + 170, w: 175, h: 160, c: "#D1FAE5" },
          { t: "Customer Segments", x: ox + 740, y: oy, w: 165, h: 330, c: "#FCE7F3" },
          { t: "Cost Structure", x: ox, y: oy + 340, w: 450, h: 140, c: "#FFEDD5" },
          { t: "Revenue Streams", x: ox + 460, y: oy + 340, w: 445, h: 140, c: "#D1FAE5" },
        ];
        cols.forEach((b) => {
          add({ type: "roundrect", x: b.x, y: b.y, w: b.w, h: b.h, fill: b.c, stroke: "#D9D7E6", text: b.t, fontSize: 13 });
        });
      } else if (id === "retro" || id === "project" || id === "journey") {
        const map = {
          retro: { title: "Team Retrospective", cols: ["Went Well", "To Improve", "Action Items"], colors: ["#D1FAE5", "#FCE7F3", "#EAE8FA"] },
          project: { title: "Project Plan", cols: ["Backlog", "In Progress", "Review", "Done"], colors: ["#E0F2FE", "#FEF08A", "#EAE8FA", "#D1FAE5"] },
          journey: { title: "User Journey", cols: ["Awareness", "Onboarding", "Activation", "Retention"], colors: ["#EAE8FA", "#E0F2FE", "#FEF08A", "#D1FAE5"] },
        }[id];
        add({ type: "frame", x: ox - 20, y: oy - 20, w: map.cols.length * 225 + 25, h: 420, text: map.title });
        map.cols.forEach((col, i) => {
          const cx = ox + i * 220;
          add({ type: "roundrect", x: cx, y: oy, w: 205, h: 380, fill: "#F7F7FC", stroke: "#D9D7E6", text: "" });
          add({ type: "text", x: cx + 12, y: oy + 12, w: 180, h: 28, text: col, fontSize: 14, stroke: "#8176D9" });
          add({ type: "sticky", x: cx + 14, y: oy + 52, w: 176, h: 115, fill: map.colors[i % map.colors.length], text: "Add idea..." });
        });
      } else if (id === "meeting") {
        add({ type: "frame", x: ox - 20, y: oy - 20, w: 660, h: 440, text: "Meeting Notes" });
        add({ type: "roundrect", x: ox, y: oy, w: 620, h: 100, fill: "#EAE8FA", stroke: "#8176D9", text: "Agenda & Objectives" });
        add({ type: "sticky", x: ox, y: oy + 120, w: 195, h: 150, fill: "#FEF08A", text: "Key Discussion Points" });
        add({ type: "sticky", x: ox + 212, y: oy + 120, w: 195, h: 150, fill: "#D1FAE5", text: "Decisions Agreed" });
        add({ type: "sticky", x: ox + 424, y: oy + 120, w: 195, h: 150, fill: "#E0F2FE", text: "Next Steps & Owners" });
      } else if (id === "mindmap") {
        const rootNode = add({ type: "roundrect", x: ox + 240, y: oy + 140, w: 180, h: 64, fill: "#EAE8FA", stroke: "#8176D9", text: "Central Topic" });
        const branches = [
          { t: "Branch 1", x: ox, y: oy + 20, c: "#D1FAE5" },
          { t: "Branch 2", x: ox + 480, y: oy + 20, c: "#FEF08A" },
          { t: "Branch 3", x: ox, y: oy + 260, c: "#E0F2FE" },
          { t: "Branch 4", x: ox + 480, y: oy + 260, c: "#FCE7F3" },
        ];
        branches.forEach((b) => {
          const n = add({ type: "roundrect", x: b.x, y: b.y, w: 150, h: 52, fill: b.c, stroke: "#77788A", text: b.t });
          add({ type: "connector", fromId: rootNode.id, toId: n.id, stroke: "#8176D9" });
        });
      } else if (id === "flowchart" || id === "workflow") {
        const s1 = add({ type: "flowchart-start", x: ox + 180, y: oy, w: 160, h: 54, fill: "#EAF7F3", stroke: "#31B995", text: "Start" });
        const s2 = add({ type: "flowchart-process", x: ox + 170, y: oy + 96, w: 180, h: 64, fill: "#FFFFFF", stroke: "#8176D9", text: id === "workflow" ? "Draft & Review" : "Process Step" });
        const s3 = add({ type: "flowchart-decision", x: ox + 185, y: oy + 204, w: 150, h: 96, fill: "#FDF6E4", stroke: "#EAC36C", text: "Approved?" });
        const s4 = add({ type: "flowchart-start", x: ox + 180, y: oy + 346, w: 160, h: 54, fill: "#EAE8FA", stroke: "#8176D9", text: "Complete" });
        add({ type: "connector", fromId: s1.id, toId: s2.id, stroke: "#191925" });
        add({ type: "connector", fromId: s2.id, toId: s3.id, stroke: "#191925" });
        add({ type: "connector", fromId: s3.id, toId: s4.id, stroke: "#31B995", text: "Yes" });
      } else if (id === "orgchart" || id === "decision") {
        const top = add({ type: "roundrect", x: ox + 210, y: oy, w: 180, h: 58, fill: "#EAE8FA", stroke: "#8176D9", text: id === "orgchart" ? "CEO / Director" : "Primary Question?" });
        const left = add({ type: "roundrect", x: ox + 40, y: oy + 120, w: 160, h: 56, fill: "#D1FAE5", stroke: "#31B995", text: id === "orgchart" ? "Engineering" : "Option A (Yes)" });
        const right = add({ type: "roundrect", x: ox + 390, y: oy + 120, w: 160, h: 56, fill: "#E0F2FE", stroke: "#8176D9", text: id === "orgchart" ? "Operations" : "Option B (No)" });
        add({ type: "connector", fromId: top.id, toId: left.id, stroke: "#77788A" });
        add({ type: "connector", fromId: top.id, toId: right.id, stroke: "#77788A" });
      } else if (id === "arch") {
        const c1 = add({ type: "roundrect", x: ox, y: oy + 80, w: 150, h: 64, fill: "#EAE8FA", stroke: "#8176D9", text: "Web Client" });
        const c2 = add({ type: "flowchart-process", x: ox + 210, y: oy + 80, w: 160, h: 64, fill: "#E0F2FE", stroke: "#056CB8", text: "API / WebRTC" });
        const c3 = add({ type: "flowchart-db", x: ox + 430, y: oy + 70, w: 140, h: 84, fill: "#EAF7F3", stroke: "#31B995", text: "Storage / KV" });
        add({ type: "connector", fromId: c1.id, toId: c2.id, stroke: "#191925", text: "HTTPS" });
        add({ type: "connector", fromId: c2.id, toId: c3.id, stroke: "#191925", text: "Sync" });
      }

      return objs;
    },
  };

  /* =========================================================
     AITools (Optional Local Smart Productivity Helpers)
     ========================================================= */
  const AITools = {
    /**
     * Sketch-to-Shape: Classifies a freehand path into Line/Arrow, Circle/Ellipse, Triangle, or Rectangle.
     */
    sketchToShape(pathObj) {
      const pts = pathObj?.points || [];
      if (pts.length < 4) return null;
      const b = NS.getObjectBounds(pathObj);
      const start = pts[0], end = pts[pts.length - 1];
      const endDist = Math.hypot(end.x - start.x, end.y - start.y);
      const diag = Math.hypot(b.w, b.h) || 1;

      // Open straight line check
      let totalLen = 0;
      for (let i = 1; i < pts.length; i++) totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      if (endDist / Math.max(1, totalLen) > 0.86) {
        return makeObj({ type: "arrow", x: start.x, y: start.y, x2: end.x, y2: end.y, stroke: pathObj.stroke, strokeWidth: pathObj.strokeWidth });
      }

      // Closed shape check: estimate circularity vs rectangularity
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const rx = Math.max(1, b.w / 2), ry = Math.max(1, b.h / 2);
      let ellipseErr = 0;
      for (const p of pts) {
        const normR = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry);
        ellipseErr += Math.abs(normR - 1);
      }
      ellipseErr /= pts.length;

      const shapeType = ellipseErr < 0.22 ? "ellipse" : diag > 40 ? "roundrect" : "rect";
      return makeObj({
        type: shapeType,
        x: b.x + 6, y: b.y + 6, w: Math.max(40, b.w - 12), h: Math.max(40, b.h - 12),
        stroke: pathObj.stroke, fill: "#FFFFFF", strokeWidth: pathObj.strokeWidth,
      });
    },

    /**
     * Text-to-Flowchart: Turns step lines or arrow-separated prose into editable connected flowchart shapes.
     */
    textToFlowchart(promptText, ox = 160, oy = 100) {
      const rawSteps = String(promptText || "")
        .split(/\n|->|→|;/)
        .map((s) => s.replace(/^\d+[.)]\s*/, "").trim())
        .filter(Boolean);
      const steps = rawSteps.length ? rawSteps : ["Start", "Review Request", "Approve?", "Complete"];
      const created = [];
      let prev = null;

      steps.slice(0, 12).forEach((step, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === steps.length - 1;
        const isDecision = /\?$|\b(if|approve|valid|check|decision)\b/i.test(step) && !isFirst && !isLast;
        const type = isFirst || isLast ? "flowchart-start" : isDecision ? "flowchart-decision" : "flowchart-process";
        const fill = isFirst ? "#EAF7F3" : isLast ? "#EAE8FA" : isDecision ? "#FDF6E4" : "#FFFFFF";
        const stroke = isFirst ? "#31B995" : isDecision ? "#EAC36C" : "#8176D9";
        const node = makeObj({ type, x: ox, y: oy + idx * 108, w: 200, h: isDecision ? 82 : 58, fill, stroke, text: step });
        created.push(node);
        if (prev) created.push(makeObj({ type: "connector", fromId: prev.id, toId: node.id, stroke: "#191925" }));
        prev = node;
      });
      return created;
    },

    /**
     * Text-to-Mind Map: Turns topic + comma/newline branches into a radial editable mind map.
     */
    textToMindMap(promptText, cx = 460, cy = 280) {
      const lines = String(promptText || "").split(/\n|,/).map((s) => s.trim()).filter(Boolean);
      const centerTitle = lines[0] || "Main Topic";
      const branches = lines.length > 1 ? lines.slice(1, 11) : ["Goals", "Research", "Ideas", "Risks", "Timeline"];
      const created = [];
      const rootNode = makeObj({ type: "roundrect", x: cx - 95, y: cy - 32, w: 190, h: 64, fill: "#EAE8FA", stroke: "#8176D9", text: centerTitle });
      created.push(rootNode);

      const radiusX = 270, radiusY = 190;
      branches.forEach((bTxt, i) => {
        const ang = (Math.PI * 2 * i) / branches.length - Math.PI / 2;
        const bx = cx + radiusX * Math.cos(ang) - 75;
        const by = cy + radiusY * Math.sin(ang) - 26;
        const node = makeObj({
          type: "roundrect",
          x: Math.round(bx), y: Math.round(by), w: 150, h: 52,
          fill: NS.STICKY_COLORS[i % NS.STICKY_COLORS.length], stroke: "#77788A", text: bTxt,
        });
        created.push(node);
        created.push(makeObj({ type: "connector", fromId: rootNode.id, toId: node.id, stroke: "#8176D9" }));
      });
      return created;
    },

    /**
     * Board Summary & Idea Grouping / Duplicate Detection
     */
    summarizeBoard(objectsList, commentsList = []) {
      const stickies = objectsList.filter((o) => o.type === "sticky" && (o.text || "").trim());
      const texts = objectsList.filter((o) => (o.type === "text" || o.type.startsWith("flowchart") || o.type === "roundrect") && (o.text || "").trim());

      // Keyword frequency for recurring topics
      const stop = new Set(["the", "and", "for", "with", "that", "this", "from", "have", "your", "add", "idea"]);
      const freq = new Map();
      const allTexts = [...stickies, ...texts].map((o) => o.text.trim());
      for (const t of allTexts) {
        for (const w of t.toLowerCase().match(/[a-z]{4,}/g) || []) {
          if (!stop.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
        }
      }
      const topTopics = Array.from(freq.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([w, c]) => `${w} (${c})`);

      // Duplicate sticky detection
      const seen = new Map();
      const duplicates = [];
      for (const s of stickies) {
        const k = s.text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (seen.has(k)) duplicates.push(s.text.trim());
        else seen.set(k, s.id);
      }

      return {
        totalObjects: objectsList.length,
        stickyCount: stickies.length,
        commentCount: commentsList.length,
        topTopics,
        duplicates,
        bullets: allTexts.slice(0, 10),
      };
    },

    /**
     * Group similar sticky notes neatly into color/topic columns on canvas.
     */
    clusterStickyNotes(objectsList) {
      const stickies = objectsList.filter((o) => o.type === "sticky");
      if (stickies.length < 2) return [];
      const groups = new Map();
      for (const s of stickies) {
        const key = s.fill || "#FEF08A";
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(s);
      }
      const updates = [];
      let col = 0;
      const startX = Math.min(...stickies.map((s) => s.x));
      const startY = Math.min(...stickies.map((s) => s.y));
      for (const [, list] of groups.entries()) {
        list.forEach((s, row) => {
          updates.push({ ...s, x: Math.round(startX + col * 210), y: Math.round(startY + row * 170), updatedAt: Date.now() });
        });
        col++;
      }
      return updates;
    },

    /**
     * Handwriting Recognition via local browser Tesseract.js on selected drawing paths.
     */
    async recognizeHandwriting(selectedPaths, allObjectsMap) {
      if (!selectedPaths.length) throw new Error("Select drawn handwriting paths first.");
      if (!window.Tesseract) {
        await new Promise((resolve, reject) => {
          const s = document.createElement("script");
          s.src = TESSERACT_CDN;
          s.async = true;
          s.onload = resolve;
          s.onerror = () => reject(new Error("Could not load Tesseract OCR."));
          document.head.appendChild(s);
        });
      }
      const box = NS.ExportManager.computeExportBox(selectedPaths);
      const canvas = NS.ExportManager.renderToCanvas(selectedPaths, allObjectsMap, { bounds: box, scale: 2, transparent: false });
      const worker = await window.Tesseract.createWorker("eng");
      try {
        const { data } = await worker.recognize(canvas);
        const text = (data?.text || "").replace(/\s+/g, " ").trim();
        if (!text) throw new Error("No readable text recognized. Write larger strokes and try again.");
        return makeObj({ type: "text", x: box.x + 20, y: box.y + 20, w: Math.max(160, box.w), h: 48, text, fontSize: 18, stroke: "#191925" });
      } finally {
        canvas.width = 0;
        await worker.terminate();
      }
    },
  };

  NS.TemplatesEngine = TemplatesEngine;
  NS.AITools = AITools;
  NS.makeObj = makeObj;
})(typeof window !== "undefined" ? window : globalThis);
