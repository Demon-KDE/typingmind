/* TypingMind Extension: OpenAI TTS -> OpenRouter /api/v1/audio/speech */
(() => {
  const CFG = {
    model: 'fish-audio/s3-pro:free',             // TTS-модель OpenRouter
    voice: 'b871e425b6c0442baa5cf73f6c336bbe',   // '' = голос по умолчанию; или 32-символьный reference_id из Fish Audio
    format: 'mp3',                               // для MediaSource в TypingMind нужен 'mp3'
    sampleRate: 44100,                           // для pcm: Fish Audio = 44100, Gemini = 24000
    instructions: '',                            // для Fish Audio добавляется в начало текста как [инструкция]
    passSpeed: true,                             // s3-pro:free поддерживает speed от 0.5 до 2
    charsPerSec: 10                              // оценка скорости речи (симв/сек) для стабилизации ползунка при стриминге
  };
  const KEY_LS = 'orTtsKey';
  const ENDPOINT = 'https://openrouter.ai/api/v1/audio/speech';

  let pendingEst = null;
  if (window.MediaSource && !MediaSource.prototype.__orTtsPatched) {
    const origAdd = MediaSource.prototype.addSourceBuffer;
    MediaSource.prototype.addSourceBuffer = function () {
      const sb = origAdd.apply(this, arguments);
      if (pendingEst && Date.now() - pendingEst.ts < 30000) {
        const est = pendingEst.sec;
        pendingEst = null;
        try {
          if (this.readyState === 'open' && !Number.isFinite(this.duration)) {
            this.duration = est;
          }
        } catch (_) {}
      }
      return sb;
    };
    MediaSource.prototype.__orTtsPatched = true;
  }

  function getKey(origAuth) {
    let k = localStorage.getItem(KEY_LS);
    if (!k && origAuth && /sk-or-/.test(origAuth)) k = origAuth.replace(/^Bearer\s+/i, '').trim();
    if (!k) {
      k = (prompt('OpenRouter API key для озвучки (sk-or-...)') || '').trim();
      if (k) localStorage.setItem(KEY_LS, k);
    }
    return k;
  }

  function pcmToWav(pcm, sr) {
    const len = pcm.byteLength, buf = new ArrayBuffer(44 + len), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + len, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true);
    v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, len, true);
    new Uint8Array(buf, 44).set(new Uint8Array(pcm));
    return buf;
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    init = init || {};
    const url = typeof input === 'string' ? input : (input instanceof URL ? input.href : (input && input.url) || '');
    if (!/\/audio\/speech(\?|$)/.test(url)) return origFetch(input, init);

    try {
      const isReq = typeof Request !== 'undefined' && input instanceof Request;
      const hdrs = new Headers(init.headers || (isReq ? input.headers : undefined));
      let bodyText = init.body;
      if (bodyText == null && isReq) bodyText = await input.clone().text();
      const orig = typeof bodyText === 'string' ? JSON.parse(bodyText) : {};

      const key = getKey(hdrs.get('Authorization'));
      if (!key) return origFetch(input, init);

      const speed = (CFG.passSpeed && orig.speed) ? Number(orig.speed) : 1;
      const textLen = typeof orig.input === 'string' ? orig.input.length : 0;
      if (CFG.format === 'mp3' && textLen > 0) {
        pendingEst = {
          sec: Math.max(3, Math.ceil(textLen / (CFG.charsPerSec * speed))),
          ts: Date.now()
        };
      }

      const body = {
        model: CFG.model,
        input: orig.input,
        response_format: CFG.format
      };
      if (CFG.voice) body.voice = CFG.voice;
      if (CFG.instructions) body.instructions = CFG.instructions;
      if (CFG.passSpeed && orig.speed) body.speed = orig.speed;

      const res = await origFetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + key,
          'Content-Type': 'application/json',
          'HTTP-Referer': location.origin,
          'X-Title': 'TypingMind TTS'
        },
        body: JSON.stringify(body),
        signal: init.signal
      });
      if (!res.ok) {
        pendingEst = null;
        const t = await res.text();
        console.error('[OR-TTS]', res.status, t);
        if (res.status === 401) localStorage.removeItem(KEY_LS);
        return new Response(t, { status: res.status, headers: { 'Content-Type': 'application/json' } });
      }

      const ct = (res.headers.get('Content-Type') || '').toLowerCase();
      if (CFG.format === 'pcm' && !/mpeg|mp3|wav|ogg/.test(ct)) {
        const wav = pcmToWav(await res.arrayBuffer(), CFG.sampleRate);
        return new Response(new Blob([wav], { type: 'audio/wav' }), { status: 200, headers: { 'Content-Type': 'audio/wav' } });
      }
      return res;
    } catch (e) {
      pendingEst = null;
      console.error('[OR-TTS] error', e);
      throw e;
    }
  };
  // console.log('[OR-TTS v4] loaded:', CFG.model, 'voice:', CFG.voice || '(default)');
})();
