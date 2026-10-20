// ShareSafe — campaign video player
// Reads the link from data-video on #campaign-video. Supports YouTube, Vimeo,
// Google Drive share links, or a video file such as /assets/campaign.mp4.
(() => {
  // Share button: native share sheet on phones, copy link elsewhere
  const btn = document.getElementById('share-btn');
  const msg = document.getElementById('share-msg');
  btn?.addEventListener('click', async () => {
    const data = { title: 'ShareSafe — Think before you post', text: 'Run the check before you share.', url: location.href };
    try {
      if (navigator.share) { await navigator.share(data); return; }
      await navigator.clipboard.writeText(location.href);
      msg.textContent = 'Link copied!';
    } catch { /* user cancelled */ }
  });

  const box = document.getElementById('campaign-video');
  if (!box) return;
  const link = (box.dataset.video || '').trim();
  if (!link) return; // keeps the "coming soon" message

  const inner = box.querySelector('.video-inner');
  const title = 'ShareSafe campaign video';
  let src = null;

  const yt = link.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/);
  const vimeo = link.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  const drive = link.match(/drive\.google\.com\/file\/d\/([\w-]+)/);

  if (yt) src = `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0`;
  else if (vimeo) src = `https://player.vimeo.com/video/${vimeo[1]}?dnt=1`;
  else if (drive) src = `https://drive.google.com/file/d/${drive[1]}/preview`;

  if (src) {
    const frame = document.createElement('iframe');
    frame.src = src;
    frame.title = title;
    frame.loading = 'lazy';
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    inner.replaceChildren(frame);
  } else if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(link)) {
    const video = document.createElement('video');
    // Optional second format (e.g. WebM) for browsers without H.264; the browser picks the first it can play
    const sources = [link, box.dataset.videoAlt].filter(Boolean);
    for (const file of sources) {
      const source = document.createElement('source');
      source.src = file;
      source.type = /\.webm/i.test(file) ? 'video/webm' : 'video/mp4';
      video.append(source);
    }
    video.controls = true;
    video.preload = 'metadata';
    video.playsInline = true;
    video.setAttribute('aria-label', title);
    if (box.dataset.poster) video.poster = box.dataset.poster;
    inner.replaceChildren(video);
  }

})();
