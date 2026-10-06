// ShareSafe — AI post checker + quick quiz
(() => {
  const MAX_IMAGE_SIDE = 1024;      // px — images are shrunk on-device before upload
  const JPEG_QUALITY = 0.8;

  const $ = (id) => document.getElementById(id);
  const form = $('check-form');
  const textEl = $('post-text');
  const platformEl = $('platform');
  const dropzone = $('dropzone');
  const fileInput = $('file-input');
  const preview = $('preview');
  const previewImg = $('preview-img');
  const submitBtn = $('submit-btn');
  const quotaEl = $('quota');
  const notice = $('notice');
  const result = $('ai-result');

  let imageDataUrl = null;

  // ---------- helpers ----------
  function showNotice(msg, type = 'error') {
    notice.textContent = msg;
    notice.className = `notice ${type} show`;
  }
  function clearNotice() { notice.className = 'notice'; notice.textContent = ''; }

  function setQuota(remaining, limit) {
    if (typeof remaining !== 'number') return;
    quotaEl.textContent = `${remaining} of ${limit} AI checks left today`;
    try { localStorage.setItem('ss-quota', JSON.stringify({ remaining, limit, day: new Date().toDateString() })); } catch {}
    if (remaining <= 0) submitBtn.disabled = true;
  }
  // Restore the last known quota for today (display only — the server enforces it)
  try {
    const saved = JSON.parse(localStorage.getItem('ss-quota') || 'null');
    if (saved && saved.day === new Date().toDateString()) setQuota(saved.remaining, saved.limit);
  } catch {}

  textEl.addEventListener('input', () => { $('char-count').textContent = textEl.value.length; });

  // ---------- image upload ----------
  function resizeImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read that file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('That file does not look like an image.'));
        img.onload = () => {
          const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          // Re-encoding as JPEG also strips EXIF data such as GPS location.
          resolve(canvas.toDataURL('image/jpeg', JPEG_QUALITY));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleFile(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      showNotice('Please upload a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showNotice('That image is too big (max 15 MB).');
      return;
    }
    try {
      imageDataUrl = await resizeImage(file);
      previewImg.src = imageDataUrl;
      preview.classList.add('show');
      clearNotice();
    } catch (err) {
      showNotice(err.message);
    }
  }

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
  fileInput.addEventListener('change', () => handleFile(fileInput.files[0]));
  ['dragenter', 'dragover'].forEach((ev) => dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach((ev) => dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove('drag'); }));
  dropzone.addEventListener('drop', (e) => handleFile(e.dataTransfer.files[0]));
  $('remove-img').addEventListener('click', () => {
    imageDataUrl = null; fileInput.value = ''; preview.classList.remove('show');
  });

  // ---------- render AI result ----------
  const RISK = {
    low:    { cls: 'verdict-safe', label: '● LOW RISK',   title: 'Looks fairly safe — quick double-check' },
    medium: { cls: 'verdict-mid',  label: '● SLOW DOWN',  title: 'Worth a second look before posting' },
    high:   { cls: 'verdict-warn', label: '● HIGH RISK',  title: 'Hold off — think this one through' },
  };

  function renderResult(data) {
    const risk = RISK[data.risk] || RISK.medium;
    const badge = $('ai-badge');
    badge.className = `verdict-badge ${risk.cls}`;
    badge.textContent = risk.label;
    $('ai-title').textContent = risk.title;
    $('ai-summary').textContent = data.summary || '';

    const qList = $('ai-questions');
    qList.replaceChildren();
    (data.questions || []).forEach((q, i) => {
      const li = document.createElement('li');
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.id = `q-${i}`;
      const body = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = q.question;
      const why = document.createElement('span');
      why.textContent = q.why || '';
      body.append(strong, why);
      label.append(box, body);
      li.append(label);
      qList.append(li);
    });

    const tips = $('ai-tips');
    tips.replaceChildren();
    (data.tips || []).forEach((t) => {
      const li = document.createElement('li');
      li.textContent = t;
      tips.append(li);
    });

    const ready = $('ai-ready');
    const boxes = [...qList.querySelectorAll('input')];
    const update = () => {
      const done = boxes.length && boxes.every((b) => b.checked);
      ready.style.display = done ? 'block' : 'none';
      ready.textContent = data.risk === 'high'
        ? "You've thought it through. If you're still unsure, don't post it — or ask a trusted friend or adult first."
        : "Nice work — you've thought it through. Now it's your call.";
    };
    boxes.forEach((b) => b.addEventListener('change', update));
    update();

    result.classList.add('show');
    result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------- submit ----------
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearNotice();
    const text = textEl.value.trim();
    if (!text && !imageDataUrl) {
      showNotice('Add some text or an image to check first.');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner"></span> Thinking…';
    result.classList.remove('show');

    try {
      const res = await fetch('/api/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, platform: platformEl.value, image: imageDataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      const remaining = Number(res.headers.get('X-Quota-Remaining'));
      const limit = Number(res.headers.get('X-Quota-Limit'));
      if (res.headers.has('X-Quota-Remaining')) setQuota(remaining, limit);

      if (!res.ok) {
        showNotice(data.error || 'Something went wrong. Please try again in a moment.');
        return;
      }
      renderResult(data);
    } catch {
      showNotice("Couldn't reach ShareSafe. Check your internet connection and try again.");
    } finally {
      submitBtn.textContent = 'Check my post';
      const saved = (() => { try { return JSON.parse(localStorage.getItem('ss-quota') || 'null'); } catch { return null; } })();
      submitBtn.disabled = !!(saved && saved.day === new Date().toDateString() && saved.remaining <= 0);
    }
  });

  // ---------- quick 4-question quiz (no AI) ----------
  const questions = [
    { text: 'Do you actually know where this came from — a named source you could point to?',
      options: [['Yes, a source I recognise and trust', 2], ["Sort of — it's a screenshot or repost", 0], ['No idea, it just showed up on my feed', -1]] },
    { text: 'How does it make you feel — angry, scared, or desperate to tell someone right now?',
      options: [["Not really, it's fairly neutral", 2], ["A bit — there's some strong language in it", 0], ['Yes, I want to share it immediately', -1]] },
    { text: 'Have you checked if any other independent source is reporting the same thing?',
      options: [["Yes, I've seen it confirmed elsewhere", 2], ["I haven't looked yet", 0], ['It only exists on this one post', -1]] },
    { text: "Would sharing this reveal someone's identity, location or personal details without their say-so?",
      options: [['No, nothing personal is involved', 2], ['Not sure, there might be identifying details', 0], ['Yes, it names or shows someone directly', -1]] },
  ];
  let current = 0;
  let total = 0;

  function renderQuestion() {
    const q = questions[current];
    const body = $('quiz-body');
    body.replaceChildren();
    const label = document.createElement('div');
    label.className = 'q-label';
    label.textContent = `Question ${current + 1} of ${questions.length}`;
    const text = document.createElement('div');
    text.className = 'q-text';
    text.textContent = q.text;
    const opts = document.createElement('div');
    opts.className = 'q-options';
    q.options.forEach(([t, score]) => {
      const b = document.createElement('button');
      b.className = 'q-option';
      b.textContent = t;
      b.addEventListener('click', () => answer(score));
      opts.append(b);
    });
    body.append(label, text, opts);
    body.style.display = 'block';
    for (let i = 0; i < 4; i++) $('fill-' + i).style.width = i < current ? '100%' : '0%';
    $('tool-result').classList.remove('show');
  }

  function answer(score) {
    total += score;
    current++;
    if (current < questions.length) renderQuestion(); else showQuizResult();
  }

  function showQuizResult() {
    $('quiz-body').style.display = 'none';
    for (let i = 0; i < 4; i++) $('fill-' + i).style.width = '100%';
    let r;
    if (total >= 6) {
      r = { cls: 'verdict-safe', badge: '● LOW RISK', title: 'Reasonably safe to share',
        desc: "You've traced the source, checked your reaction and confirmed it independently. That's most of the work done.",
        tips: ['Still credit the original source if you share it', 'Keep an eye out in case the story is corrected later'] };
    } else if (total >= 1) {
      r = { cls: 'verdict-mid', badge: '● SLOW DOWN', title: 'Worth five more minutes before sharing',
        desc: "There are a couple of gaps here — an unclear source, a strong emotional pull, or nothing confirming it elsewhere.",
        tips: ["Search the claim in a few words plus 'fact check'", 'Look up the original account or outlet before reposting', 'If it names someone, consider whether they would want it shared'] };
    } else {
      r = { cls: 'verdict-warn', badge: '● HIGH RISK', title: 'Hold off on sharing this one',
        desc: 'No clear source, a strong emotional hook, nothing confirming it, and it may involve personal details. That is exactly the kind of content that causes harm when it spreads.',
        tips: ["Don't share, even privately, until the source is clear", 'If it targets a real person, report it instead of reposting it', "Use the eSafety Commissioner's reporting tool if it looks like abuse or a scam"] };
    }
    const badge = $('verdict-badge');
    badge.className = 'verdict-badge ' + r.cls;
    badge.textContent = r.badge;
    $('result-title').textContent = r.title;
    $('result-desc').textContent = r.desc;
    const tips = $('result-tips');
    tips.replaceChildren(...r.tips.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $('tool-result').classList.add('show');
  }

  $('restart-btn').addEventListener('click', () => { current = 0; total = 0; renderQuestion(); });
  renderQuestion();
})();
