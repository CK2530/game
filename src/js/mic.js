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
    let ears = []; // ตัวอ่านคลื่นของช่องซ้ายและขวา
    let out = null;
    let step = 1;
    let rate = 48000;
    let ticket = 0;
    let nudged = 0;

    const close = () => {
      for (const node of nodes) node.disconnect();
      nodes = [];
      ears = [];
      stream?.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      stream = null;
    };

    return {
      get ready() {
        return ears.length > 0 && stream.getAudioTracks()[0]?.readyState === 'live';
      },
      get sampleRate() {
        return rate;
      },
      // ชื่อไมค์ที่ใช้อยู่จริง อาจไม่ใช่ตัวที่เลือกไว้ถ้าตัวนั้นไม่ได้เสียบ
      get label() {
        return stream?.getAudioTracks()[0]?.label ?? '';
      },

      // คืนเมื่อพร้อมใช้ ถ้าไม่ได้จะ throw Error ที่มี .reason: insecure | unsupported | denied | missing | busy | unknown
      async open(deviceId) {
        const fail = (reason) => Object.assign(new Error(`microphone: ${reason}`), { reason });
        const audio = MHD.audio();
        if (!navigator.mediaDevices?.getUserMedia || !audio) throw fail(globalThis.isSecureContext ? 'unsupported' : 'insecure');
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
        // ฟังแยกซ้ายขวา: ไมค์สเตอริโอที่สองช่องมาไม่พร้อมกัน ถ้ารวมกันบางโน้ตจะหักล้างจนได้ยินผิด
        const sides = new ChannelSplitterNode(audio, { numberOfOutputs: 2 });
        const fftSize = 2 ** Math.ceil(Math.log2(audio.sampleRate * 0.04));
        source.connect(highpass).connect(lowpass).connect(sides);
        ears = [0, 1].map((side) => {
          const node = new AnalyserNode(audio, { fftSize });
          sides.connect(node, side);
          return { node, raw: new Float32Array(fftSize) };
        });
        nodes = [source, highpass, lowpass, sides];
        out = new Float32Array(Math.floor(fftSize / step));
      },

      // คลื่นเสียงราว 40 ms ล่าสุดของช่องที่ดังกว่า หรือ null ถ้าระบบเสียงหยุดอยู่
      read() {
        if (!ears.length) return null;
        if (context.state !== 'running') {
          // มือถือพักระบบเสียงเองได้ เช่นหลังกล่องถามสิทธิ์หรือเมื่อมีสายเข้า
          if (performance.now() - nudged > 500) {
            nudged = performance.now();
            MHD.audio();
          }
          return null;
        }
        for (const { node, raw } of ears) node.getFloatTimeDomainData(raw);
        const [left, right] = ears;
        const { raw } = MHD.level(right.raw) > MHD.level(left.raw) ? right : left;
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
