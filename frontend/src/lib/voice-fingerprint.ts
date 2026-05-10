/**
 * Voice Fingerprint — Speaker change detection using Web Audio API.
 *
 * Captures spectral features (MFCC-like band energies + pitch estimate)
 * during an enrollment window, then continuously compares live audio
 * against the enrolled baseline. Returns a similarity score 0–1.
 */

const NUM_BANDS = 16;
const FFT_SIZE = 2048;
const ENROLLMENT_FRAMES = 60; // ~60 frames at ~10fps ≈ 6s of speech

export interface VoiceProfile {
  bandMeans: Float64Array;
  bandStdDevs: Float64Array;
  avgPitch: number;
  enrolled: boolean;
}

export class VoiceFingerprint {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> = new Uint8Array(0);

  // Enrollment accumulators
  private enrollFrames: number[][] = [];
  private enrollPitches: number[] = [];
  private profile: VoiceProfile = {
    bandMeans: new Float64Array(NUM_BANDS),
    bandStdDevs: new Float64Array(NUM_BANDS),
    avgPitch: 0,
    enrolled: false,
  };

  // Comparison state
  private recentScores: number[] = [];
  private onWarning: ((mismatch: boolean, score: number) => void) | null = null;
  private rafId = 0;
  private active = false;

  /** Minimum audio energy to consider a frame as speech (skip silence) */
  private readonly SILENCE_THRESHOLD = 8;
  /** Similarity below this triggers a warning */
  private readonly MISMATCH_THRESHOLD = 0.55;
  /** Number of consecutive low-score frames before warning */
  private readonly WARN_STREAK = 8;
  private lowScoreStreak = 0;

  start(stream: MediaStream, onWarning: (mismatch: boolean, score: number) => void) {
    this.stop();
    this.onWarning = onWarning;
    this.active = true;

    this.ctx = new AudioContext();
    this.source = this.ctx.createMediaStreamSource(stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = FFT_SIZE;
    this.analyser.smoothingTimeConstant = 0.3;
    this.source.connect(this.analyser);
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

    this.tick();
  }

  stop() {
    this.active = false;
    cancelAnimationFrame(this.rafId);
    this.source?.disconnect();
    this.ctx?.close();
    this.ctx = null;
    this.analyser = null;
    this.source = null;
    this.enrollFrames = [];
    this.enrollPitches = [];
    this.recentScores = [];
    this.lowScoreStreak = 0;
    this.profile = {
      bandMeans: new Float64Array(NUM_BANDS),
      bandStdDevs: new Float64Array(NUM_BANDS),
      avgPitch: 0,
      enrolled: false,
    };
  }

  isEnrolled() {
    return this.profile.enrolled;
  }

  private tick = () => {
    if (!this.active || !this.analyser) return;

    this.analyser.getByteFrequencyData(this.freqData);

    // Check if there's enough energy (skip silence)
    let totalEnergy = 0;
    for (let i = 0; i < this.freqData.length; i++) totalEnergy += this.freqData[i];
    const avgEnergy = totalEnergy / this.freqData.length;

    if (avgEnergy > this.SILENCE_THRESHOLD) {
      const bands = this.extractBands();
      const pitch = this.estimatePitch();

      if (!this.profile.enrolled) {
        this.enrollFrame(bands, pitch);
      } else {
        this.compareFrame(bands, pitch);
      }
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  /** Split frequency bins into NUM_BANDS mel-scale-ish bands and return normalized energies */
  private extractBands(): number[] {
    const binCount = this.freqData.length;
    const bands: number[] = [];

    for (let b = 0; b < NUM_BANDS; b++) {
      // Use exponential spacing to approximate mel scale
      const startBin = Math.floor(binCount * (Math.pow(2, b / NUM_BANDS) - 1));
      const endBin = Math.floor(binCount * (Math.pow(2, (b + 1) / NUM_BANDS) - 1));
      let sum = 0;
      let count = 0;
      for (let i = startBin; i < endBin && i < binCount; i++) {
        sum += this.freqData[i];
        count++;
      }
      bands.push(count > 0 ? sum / count : 0);
    }

    // Normalize bands to sum to 1 (spectral shape, not volume)
    const total = bands.reduce((a, b) => a + b, 0);
    if (total > 0) {
      for (let i = 0; i < bands.length; i++) bands[i] /= total;
    }

    return bands;
  }

  /** Simple pitch estimate using autocorrelation on frequency domain */
  private estimatePitch(): number {
    if (!this.analyser) return 0;
    const bufLen = this.analyser.frequencyBinCount;
    let maxVal = 0;
    let maxIdx = 0;
    // Look in speech range ~80Hz–600Hz
    const sampleRate = this.ctx?.sampleRate || 44100;
    const minBin = Math.floor((80 * FFT_SIZE) / sampleRate);
    const maxBin = Math.floor((600 * FFT_SIZE) / sampleRate);

    for (let i = minBin; i < maxBin && i < bufLen; i++) {
      if (this.freqData[i] > maxVal) {
        maxVal = this.freqData[i];
        maxIdx = i;
      }
    }

    return maxIdx > 0 ? (maxIdx * sampleRate) / FFT_SIZE : 0;
  }

  private enrollFrame(bands: number[], pitch: number) {
    this.enrollFrames.push(bands);
    if (pitch > 0) this.enrollPitches.push(pitch);

    if (this.enrollFrames.length >= ENROLLMENT_FRAMES) {
      this.finalizeEnrollment();
    }
  }

  private finalizeEnrollment() {
    const n = this.enrollFrames.length;
    const means = new Float64Array(NUM_BANDS);
    const stdDevs = new Float64Array(NUM_BANDS);

    // Calculate means
    for (const frame of this.enrollFrames) {
      for (let b = 0; b < NUM_BANDS; b++) means[b] += frame[b];
    }
    for (let b = 0; b < NUM_BANDS; b++) means[b] /= n;

    // Calculate std devs
    for (const frame of this.enrollFrames) {
      for (let b = 0; b < NUM_BANDS; b++) {
        stdDevs[b] += (frame[b] - means[b]) ** 2;
      }
    }
    for (let b = 0; b < NUM_BANDS; b++) {
      stdDevs[b] = Math.sqrt(stdDevs[b] / n);
    }

    // Average pitch
    const avgPitch =
      this.enrollPitches.length > 0
        ? this.enrollPitches.reduce((a, b) => a + b, 0) / this.enrollPitches.length
        : 0;

    this.profile = { bandMeans: means, bandStdDevs: stdDevs, avgPitch, enrolled: true };
  }

  private compareFrame(bands: number[], pitch: number) {
    const { bandMeans, bandStdDevs, avgPitch } = this.profile;

    // Cosine similarity of spectral shape
    let dotProduct = 0;
    let magA = 0;
    let magB = 0;
    for (let b = 0; b < NUM_BANDS; b++) {
      dotProduct += bandMeans[b] * bands[b];
      magA += bandMeans[b] ** 2;
      magB += bands[b] ** 2;
    }
    const cosineSim = magA > 0 && magB > 0 ? dotProduct / (Math.sqrt(magA) * Math.sqrt(magB)) : 0;

    // Pitch similarity (how close is current pitch to enrolled average)
    let pitchSim = 1;
    if (avgPitch > 0 && pitch > 0) {
      const ratio = pitch / avgPitch;
      // Allow ±30% variation as natural
      pitchSim = Math.max(0, 1 - Math.abs(ratio - 1) / 0.5);
    }

    // Combined score (spectral shape is more reliable than pitch)
    const score = cosineSim * 0.75 + pitchSim * 0.25;

    this.recentScores.push(score);
    if (this.recentScores.length > 30) this.recentScores.shift();

    if (score < this.MISMATCH_THRESHOLD) {
      this.lowScoreStreak++;
    } else {
      this.lowScoreStreak = Math.max(0, this.lowScoreStreak - 2);
    }

    const mismatch = this.lowScoreStreak >= this.WARN_STREAK;
    this.onWarning?.(mismatch, score);
  }
}
