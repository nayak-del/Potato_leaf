 const API_URL = 'http://127.0.0.1:5000/predict';

    // DOM refs
    const dropZone      = document.getElementById('dropZone');
    const browseBtn     = document.getElementById('browseBtn');
    const fileInput     = document.getElementById('fileInput');
    const uploadSection = document.getElementById('uploadSection');
    const analysisGrid  = document.getElementById('analysisGrid');
    const previewImg    = document.getElementById('previewImg');
    const previewFilename = document.getElementById('previewFilename');
    const clearBtn      = document.getElementById('clearBtn');
    const analyzeBtn    = document.getElementById('analyzeBtn');
    const analyzeBtnText = document.getElementById('analyzeBtnText');

    const placeholder   = document.getElementById('placeholder');
    const loadingState  = document.getElementById('loadingState');
    const resultContent = document.getElementById('resultContent');

    const resultIcon    = document.getElementById('resultIcon');
    const resultLabel   = document.getElementById('resultLabel');
    const resultStatus  = document.getElementById('resultStatus');
    const confRingFill  = document.getElementById('confRingFill');
    const confRingPct   = document.getElementById('confRingPct');
    const confRingDesc  = document.getElementById('confRingDesc');
    const confBars      = document.getElementById('confBars');
    const pathogenBadge = document.getElementById('pathogenBadge');
    const pathogenText  = document.getElementById('pathogenText');
    const symptomsList  = document.getElementById('symptomsList');
    const treatmentList = document.getElementById('treatmentList');
    const preventionList= document.getElementById('preventionList');

    const toast    = document.getElementById('toast');
    const toastMsg = document.getElementById('toastMsg');

    let selectedFile = null;

    /* ── File handling ─────────────────────────────────── */
    browseBtn.addEventListener('click', () => fileInput.click());
    dropZone.addEventListener('click', e => { if (e.target === browseBtn) return; fileInput.click(); });
    dropZone.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') fileInput.click(); });

    fileInput.addEventListener('change', () => {
      if (fileInput.files[0]) loadFile(fileInput.files[0]);
    });

    dropZone.addEventListener('dragover',  e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
    dropZone.addEventListener('drop', e => {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
      if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
    });

    function loadFile(file) {
      if (!file.type.match(/image\/(jpeg|png|webp)/)) {
        showToast('Please upload a JPG, PNG, or WEBP image.');
        return;
      }
      if (file.size > 16 * 1024 * 1024) {
        showToast('Image too large. Please use a file under 16 MB.');
        return;
      }
      selectedFile = file;
      const url = URL.createObjectURL(file);
      previewImg.src = url;
      previewFilename.textContent = file.name;

      // Show analysis grid, hide upload widget
      uploadSection.classList.add('hidden');
      analysisGrid.classList.remove('hidden');

      // Reset result panel
      showPlaceholder();
    }

    clearBtn.addEventListener('click', () => {
      selectedFile = null;
      fileInput.value = '';
      uploadSection.classList.remove('hidden');
      analysisGrid.classList.add('hidden');
      showPlaceholder();
    });

    /* ── Analyse ───────────────────────────────────────── */
    analyzeBtn.addEventListener('click', async () => {
      if (!selectedFile) return;
      setAnalyzing(true);

      const form = new FormData();
      form.append('image', selectedFile);

      try {
        const res = await fetch(API_URL, { method: 'POST', body: form });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Server error ${res.status}`);
        }
        const data = await res.json();
        renderResult(data);
      } catch (err) {
        setAnalyzing(false);
        showPlaceholder();
        const msg = err.message.includes('fetch')
          ? 'Cannot reach the server. Is app.py running on port 5000?'
          : err.message;
        showToast(msg);
      }
    });

    /* ── Render results ────────────────────────────────── */
    function renderResult(d) {
      setAnalyzing(false);
      placeholder.classList.add('hidden');
      loadingState.classList.add('hidden');
      resultContent.classList.remove('hidden');

      // Header
      resultIcon.textContent  = d.icon || '🌿';
      resultLabel.textContent = d.label;

      const severityMap = {
        'Healthy':  ['status-healthy',  '✅ Healthy'],
        'Moderate': ['status-moderate', '⚠️ Moderate Severity'],
        'Severe':   ['status-severe',   '🚨 Severe'],
        'None':     ['status-healthy',  '✅ No Disease'],
      };
      const [cls, text] = severityMap[d.severity] || ['status-moderate', d.status];
      resultStatus.textContent = text;
      resultStatus.className   = `result-status ${cls}`;

      // Confidence ring
      const pct = Math.round(d.confidence);
      const circumference = 2 * Math.PI * 35; // r=35
      const offset = circumference - (pct / 100) * circumference;
      confRingFill.style.strokeDasharray  = circumference;
      confRingFill.style.strokeDashoffset = circumference; // start from 0
      confRingFill.style.stroke = d.color || '#22c55e';
      confRingPct.textContent = pct + '%';
      confRingPct.style.color = d.color || '#22c55e';

      setTimeout(() => {
        confRingFill.style.strokeDashoffset = offset;
      }, 60);

      const severityDesc = {
        'None':     'The leaf appears completely healthy. No signs of disease were detected.',
        'Moderate': 'Moderate confidence in detection. Consider consulting an agronomist.',
        'Severe':   'High confidence — take immediate action to contain the spread.',
      };
      confRingDesc.textContent = severityDesc[d.severity] || `Model is ${pct}% confident in this prediction.`;

      // Per-class bars
      confBars.innerHTML = '';
      const classMap = {
        'Potato___healthy':      { name: 'Healthy',      fillClass: 'fill-green'  },
        'Potato___Early_blight': { name: 'Early Blight', fillClass: 'fill-yellow' },
        'Potato___Late_blight':  { name: 'Late Blight',  fillClass: 'fill-red'    },
      };
      Object.entries(d.class_confidences)
        .sort((a, b) => b[1] - a[1])
        .forEach(([cls, pct]) => {
          const info = classMap[cls] || { name: cls, fillClass: 'fill-green' };
          const wrap = document.createElement('div');
          wrap.className = 'conf-bar-wrap';
          wrap.innerHTML = `
            <div class="conf-bar-top">
              <span class="conf-bar-name">${info.name}</span>
              <span class="conf-bar-pct">${pct.toFixed(1)}%</span>
            </div>
            <div class="conf-track">
              <div class="conf-fill ${info.fillClass}" style="width:0%" data-target="${pct}"></div>
            </div>`;
          confBars.appendChild(wrap);
        });

      // Animate bars after paint
      requestAnimationFrame(() => {
        document.querySelectorAll('.conf-fill').forEach(el => {
          el.style.width = el.dataset.target + '%';
        });
      });

      // Pathogen
      if (d.pathogen && d.pathogen !== 'None detected') {
        pathogenText.textContent = d.pathogen;
        pathogenBadge.classList.remove('hidden');
      } else {
        pathogenBadge.classList.add('hidden');
      }

      // Lists
      const bulletColor = {
        symptoms:   'li-bullet-yellow',
        treatment:  'li-bullet-blue',
        prevention: 'li-bullet-green',
      };
      const bulletIcon = { symptoms:'!', treatment:'→', prevention:'✓' };

      function renderList(ul, items, type) {
        ul.innerHTML = '';
        (items || []).forEach(item => {
          const li = document.createElement('li');
          li.innerHTML = `
            <div class="li-bullet ${bulletColor[type]}">${bulletIcon[type]}</div>
            <span>${item}</span>`;
          ul.appendChild(li);
        });
      }
      renderList(symptomsList,   d.symptoms,   'symptoms');
      renderList(treatmentList,  d.treatment,  'treatment');
      renderList(preventionList, d.prevention, 'prevention');

      // Reset tabs to first
      document.querySelectorAll('.tab-btn').forEach((b, i) => b.classList.toggle('active', i === 0));
      document.querySelectorAll('.tab-content').forEach((c, i) => c.classList.toggle('active', i === 0));
    }

    /* ── Tab switching ─────────────────────────────────── */
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      });
    });

    /* ── Helpers ───────────────────────────────────────── */
    function showPlaceholder() {
      placeholder.classList.remove('hidden');
      loadingState.classList.add('hidden');
      resultContent.classList.add('hidden');
    }

    function setAnalyzing(loading) {
      analyzeBtn.disabled = loading;
      if (loading) {
        analyzeBtnText.innerHTML = '<div class="spinner"></div> Analysing…';
        placeholder.classList.add('hidden');
        loadingState.classList.remove('hidden');
        resultContent.classList.add('hidden');
      } else {
        analyzeBtnText.innerHTML = '🔬 Analyse Leaf';
      }
    }

    let toastTimer;
    function showToast(msg) {
      toastMsg.textContent = msg;
      toast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('show'), 4500);
    }
    const glow = document.querySelector(".cursor-glow");

document.addEventListener("mousemove", (e) => {
  glow.style.left = e.clientX + "px";
  glow.style.top = e.clientY + "px";
});