// ไมโครโฟน: ขอสิทธิ์ เลือกตัว และคืนคลื่นเสียงล่าสุด เสียงอยู่ในหน่วยความจำชั่วคราวเท่านั้น
(() => {
  const MHD = (globalThis.MHD ??= {});

  // AudioContext ตัวเดียวใช้ทั้งไมค์และเสียงเอฟเฟกต์ ต้องเรียกครั้งแรกจากการกดปุ่ม
  let context = null;
  MHD.audio = () => {
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!context && Context) context = new Context({ latencyHint: 'interactive' });
    if (context && context.state !== 'running') context.resume().catch(() => {});
    return context;
  };

  const REASONS = {
    NotAllowedError: 'denied',
    SecurityError: 'denied',
    NotFoundError: 'missing',
    OverconstrainedError: 'missing',
    NotReadableError: 'busy',
    AbortError: 'busy',
  };

  MHD.createMic = ({ onUnplugged } = {}) => {
    let stream = null;
    let nodes = [];
    let analyser = null;
    let raw = null;
    let out = null;
    let step = 1;
    let rate = 48000;
    let ticket = 0;

    const close = () => {
      for (const node of nodes) node.disconnect();
      nodes = [];
      analyser = null;
      stream?.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      stream = null;
    };

    return {
      get ready() {
        return !!analyser && stream.getAudioTracks()[0]?.readyState === 'live';
      },
      get sampleRate() {
        return rate;
      },
      get deviceId() {
        return stream?.getAudioTracks()[0]?.getSettings?.().deviceId ?? null;
      },

      // คืนเมื่อพร้อมใช้ ถ้าไม่ได้จะ throw Error ที่มี .reason: insecure | denied | missing | busy | unknown
      async open(deviceId) {
        const fail = (reason) => Object.assign(new Error(`microphone: ${reason}`), { reason });
        const audio = MHD.audio();
        if (!navigator.mediaDevices?.getUserMedia || !audio) throw fail('insecure');
        close();
        const mine = ++ticket;
        let granted;
        try {
          // ปิดตัวกรองของ browser เพราะมักตัดเสียงที่ลากยาวโน้ตเดียว
          granted = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
              ...(deviceId ? { deviceId: { ideal: deviceId } } : {}),
            },
          });
        } catch (error) {
          throw fail(REASONS[error?.name] ?? 'unknown');
        }
        if (mine !== ticket) {
          granted.getTracks().forEach((t) => t.stop()); // มีคำขอใหม่กว่าแล้ว
          throw fail('unknown');
        }
        stream = granted;
        const track = stream.getAudioTracks()[0];
        track.onended = () => {
          close();
          onUnplugged?.();
        };

        // เครื่องที่ใช้ 96/192 kHz ลดความละเอียดลงให้คำนวณทัน (lowpass ด้านล่างกันเสียงพับแล้ว)
        step = Math.max(1, Math.floor(audio.sampleRate / 44100));
        rate = audio.sampleRate / step;
        const source = audio.createMediaStreamSource(stream);
        const highpass = new BiquadFilterNode(audio, { type: 'highpass', frequency: 60 });
        const lowpass = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 3500 });
        analyser = new AnalyserNode(audio, { fftSize: 2 ** Math.ceil(Math.log2(audio.sampleRate * 0.04)) });
        source.connect(highpass).connect(lowpass).connect(analyser);
        nodes = [source, highpass, lowpass, analyser];
        raw = new Float32Array(analyser.fftSize);
        out = new Float32Array(Math.floor(raw.length / step));
      },

      // คลื่นเสียงราว 40 ms ล่าสุด
      read() {
        if (!analyser) return null;
        analyser.getFloatTimeDomainData(raw);
        if (step === 1) return raw;
        for (let i = 0; i < out.length; i++) out[i] = raw[i * step];
        return out;
      },

      // ปิดรับเสียงระหว่างเปลี่ยนคน โดยไม่ต้องขอสิทธิ์ใหม่
      listen(on) {
        const track = stream?.getAudioTracks()[0];
        if (track) track.enabled = on;
      },

      async devices() {
        const list = (await navigator.mediaDevices?.enumerateDevices?.().catch(() => [])) ?? [];
        return list.filter((d) => d.kind === 'audioinput' && d.deviceId);
      },

      close,
    };
  };
})();
