import { measureSound } from './music.mjs';

const captureLimit = 10 * 60 * 1000;

export class MusicalAudio {
  async activate() {
    if (!this.context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw Error('Звуковой движок недоступен.');
      this.context = new Audio();
    }
    await this.context.resume();
    return this.context;
  }

  play(context, hz, when, duration, level) {
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.frequency.value = hz;
    volume.gain.setValueAtTime(0.001, when);
    volume.gain.linearRampToValueAtTime(level, when + 0.01);
    volume.gain.exponentialRampToValueAtTime(0.001, when + duration);
    oscillator.connect(volume);
    volume.connect(context.destination);
    oscillator.start(when);
    oscillator.stop(when + duration);
    oscillator.onended = () => { oscillator.disconnect(); volume.disconnect(); };
    return oscillator;
  }

  async tone(hz) {
    const audio = await this.activate();
    this.play(audio, hz, audio.currentTime + 0.01, 0.7, 0.15);
  }

  async metronome(bpm, onBeat) {
    if (this.clock) return false;
    const clock = { voices: new Set(), timers: new Set() };
    this.clock = clock;
    try {
      const audio = await this.activate();
      if (this.clock !== clock) return false;
      let next = audio.currentTime + 0.04;
      let beat = 0;
      const period = 60 / bpm;
      const schedule = () => {
        if (next < audio.currentTime) {
          const skipped = Math.ceil((audio.currentTime - next) / period);
          next += skipped * period;
          beat = (beat + skipped) % 4;
        }
        while (next < audio.currentTime + 0.12) {
          const voice = this.play(audio, beat === 0 ? 1050 : 740, next, 0.055, 0.12);
          clock.voices.add(voice);
          voice.addEventListener('ended', () => clock.voices.delete(voice));
          const index = beat;
          const timer = setTimeout(() => {
            clock.timers.delete(timer);
            if (this.clock === clock) onBeat(index);
          }, Math.max(0, (next - audio.currentTime) * 1000));
          clock.timers.add(timer);
          next += period;
          beat = (beat + 1) % 4;
        }
      };
      clock.interval = setInterval(schedule, 25);
      schedule();
      return true;
    } catch (error) {
      if (this.clock === clock) this.stopMetronome();
      throw error;
    }
  }

  stopMetronome() {
    const clock = this.clock;
    this.clock = null;
    if (!clock) return;
    clearInterval(clock.interval);
    for (const timer of clock.timers) clearTimeout(timer);
    for (const voice of clock.voices) voice.stop();
  }

  async openMic(onEnded) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw Error('Микрофон недоступен. Проверьте разрешения и версию браузера или Android System WebView.');
    }
    const generation = Symbol();
    this.request = generation;
    const audio = await this.activate();
    if (this.request !== generation) return false;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, autoGainControl: false, echoCancellation: false, noiseSuppression: false }
    });
    if (this.request !== generation) {
      stream.getTracks().forEach(track => track.stop());
      return false;
    }
    this.stream = stream;
    try {
      this.source = audio.createMediaStreamSource(stream);
      this.analyser = audio.createAnalyser();
      this.analyser.fftSize = audio.sampleRate > 48000 ? 8192 : 4096;
      this.frame = new Float32Array(this.analyser.fftSize);
      this.source.connect(this.analyser);
      for (const track of stream.getAudioTracks()) track.addEventListener('ended', onEnded);
      return true;
    } catch (error) {
      await this.closeMic();
      throw error;
    }
  }

  measure() {
    if (!this.analyser) return null;
    this.analyser.getFloatTimeDomainData(this.frame);
    return { ...measureSound(this.frame, this.context.sampleRate), frame: this.frame };
  }

  record(onComplete, onError) {
    if (!this.stream || !window.MediaRecorder) throw Error('Запись звука в этой среде недоступна.');
    const recorder = new MediaRecorder(this.stream, { audioBitsPerSecond: 64000 });
    const chunks = [];
    const capture = { recorder, done: null };
    capture.done = new Promise(resolve => {
      let failed = false;
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => {
        failed = true;
        onError('Запись прервана. Микрофон можно включить повторно.');
      };
      recorder.onstop = () => {
        clearTimeout(capture.limit);
        if (this.capture === capture) this.capture = null;
        const blob = new Blob(chunks, { type: recorder.mimeType || (chunks[0] && chunks[0].type) });
        if (blob.size && !failed) onComplete(blob);
        resolve();
      };
    });
    recorder.start(1000);
    this.capture = capture;
    capture.limit = setTimeout(() => this.stopRecording(), captureLimit);
  }

  async stopRecording() {
    const capture = this.capture;
    if (!capture) return;
    if (capture.recorder.state !== 'inactive') capture.recorder.stop();
    await capture.done;
  }

  async closeMic() {
    this.request = null;
    await this.stopRecording();
    if (this.source) this.source.disconnect();
    if (this.stream) this.stream.getTracks().forEach(track => track.stop());
    this.analyser = this.source = this.stream = null;
  }
}
