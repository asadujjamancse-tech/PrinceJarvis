/**
 * Push-to-talk MediaRecorder wrapper.
 * Records audio until stop() is called, then returns the full Blob.
 */

const PREFERRED_MIME = "audio/webm;codecs=opus";

export class AudioRecorder {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];

  get isRecording(): boolean {
    return this.recorder?.state === "recording";
  }

  async start(): Promise<void> {
    if (this.isRecording) return;

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    this.chunks = [];

    const mime = MediaRecorder.isTypeSupported(PREFERRED_MIME) ? PREFERRED_MIME : "audio/webm";
    this.recorder = new MediaRecorder(this.stream, { mimeType: mime });

    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };

    // Request a data chunk every 250 ms so stop() gets data quickly
    this.recorder.start(250);
  }

  stop(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      if (!this.recorder) {
        resolve(new Blob([]));
        return;
      }

      this.recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.recorder!.mimeType });
        this._cleanup();
        resolve(blob);
      };

      this.recorder.onerror = (e) => {
        this._cleanup();
        reject(e);
      };

      this.recorder.stop();
    });
  }

  cancel(): void {
    if (this.recorder?.state !== "inactive") {
      this.recorder?.stop();
    }
    this._cleanup();
  }

  private _cleanup(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.recorder = null;
    this.chunks = [];
  }
}
