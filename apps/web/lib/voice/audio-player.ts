/**
 * Streaming PCM audio player using Web Audio API.
 *
 * Piper emits raw signed 16-bit little-endian mono PCM.
 * We convert each chunk to Float32 and schedule it for gapless playback.
 */

export class StreamingAudioPlayer {
  private ctx: AudioContext | null = null;
  private nextStartTime = 0;
  private residual: Uint8Array = new Uint8Array(0);
  private abortController: AbortController | null = null;

  private getCtx(sampleRate: number): AudioContext {
    if (!this.ctx || this.ctx.state === "closed") {
      this.ctx = new AudioContext({ sampleRate });
      this.nextStartTime = this.ctx.currentTime;
    }
    return this.ctx;
  }

  /** Fetch /api/voice/speak and play the streaming PCM response. */
  async speak(text: string): Promise<void> {
    this.stop();
    this.abortController = new AbortController();

    const res = await fetch("/api/voice/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: this.abortController.signal,
    });

    if (!res.ok || !res.body) throw new Error("TTS request failed");

    const sampleRate = parseInt(res.headers.get("X-Sample-Rate") ?? "22050", 10);
    const ctx = this.getCtx(sampleRate);
    this.nextStartTime = ctx.currentTime + 0.1; // small buffer before first chunk plays

    const reader = res.body.getReader();
    this.residual = new Uint8Array(0);

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      this._scheduleChunk(ctx, value, sampleRate);
    }
  }

  private _scheduleChunk(ctx: AudioContext, incoming: Uint8Array, sampleRate: number): void {
    // Merge residual leftover byte (odd-length chunks) with new data
    let data: Uint8Array;
    if (this.residual.length > 0) {
      data = new Uint8Array(this.residual.length + incoming.length);
      data.set(this.residual);
      data.set(incoming, this.residual.length);
      this.residual = new Uint8Array(0);
    } else {
      data = incoming;
    }

    // Keep trailing odd byte for next chunk
    const samples = Math.floor(data.length / 2);
    if (data.length % 2 !== 0) {
      this.residual = data.slice(data.length - 1);
    }

    if (samples === 0) return;

    // Convert Int16 LE → Float32
    const int16 = new Int16Array(data.buffer, data.byteOffset, samples);
    const float32 = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      float32[i] = int16[i] / 32768;
    }

    const buffer = ctx.createBuffer(1, samples, sampleRate);
    buffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const startAt = Math.max(this.nextStartTime, ctx.currentTime + 0.02);
    source.start(startAt);
    this.nextStartTime = startAt + buffer.duration;
  }

  stop(): void {
    this.abortController?.abort();
    this.abortController = null;
    // Close and recreate on next speak() call
    if (this.ctx && this.ctx.state !== "closed") {
      this.ctx.close();
      this.ctx = null;
    }
    this.residual = new Uint8Array(0);
  }

  get isPlaying(): boolean {
    return !!this.ctx && this.ctx.state === "running";
  }
}
