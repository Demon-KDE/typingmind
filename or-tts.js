/* TypingMind Extension: OpenAI TTS -> OpenRouter /api/v1/audio/speech */
(() => {
  const CFG = {
    model: 'fish-audio/s3-pro:free', // TTS-модель OpenRouter
    voice: 'Polina',                  // голос модели (null = брать голос из TypingMind)
    format: 'mp3',                   // 'pcm' (Gemini, HeyGen) или 'mp3' (MiniMax, др.)
    sampleRate: 24000,               // для pcm (Gemini: 24 kHz, 16-bit, mono)
    instructions: '',                // напр. 'Говори естественно, спокойно'
    passSpeed: true,                 // передавать speed из TypingMind (не все модели поддерживают)
    timestamp_granularities: 'word'
  };
  const KEY_LS = 'orTtsKey';
  const ENDPOINT = 'https://openrouter.ai/api/v1/audio/speech';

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

      const body = {
        model: CFG.model,
        input: orig.input,
        response_format: CFG.format
      };
      if (CFG.voice) body.voice = CFG.voice;
      if (CFG.instructions) body.instructions = CFG.instructions;
      if (CFG.passSpeed && orig.speed) body.speed = orig.speed;
      if (CFG.timestamp_granularities) body.timestamp_granularities = CFG.timestamp_granularities;
      
      console.log('[OR-TTS] request:', body);
      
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
      console.error('[OR-TTS] error', e);
      throw e;
    }
  };
  console.log('[OR-TTS] loaded:', CFG.model);
})();
