// Plays MP3 pieces one after another through one AudioContext.
// stop() cuts the sound at once (used when the learner starts talking)
export class AudioQueue {
  private ctx: AudioContext;
  private nextTime = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private chain: Promise<void> = Promise.resolve();
  // Changes on stop(), so pieces that were still being decoded are dropped
  private generation = 0;
  private waiting = 0;

  onIdle?: () => void;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
  }

  // Something is audible right now
  get isSounding(): boolean {
    return this.sources.size > 0;
  }

  // Something is audible or still being decoded
  get active(): boolean {
    return this.sources.size > 0 || this.waiting > 0;
  }

  enqueue(data: ArrayBuffer, onStart?: () => void): void {
    const generation = this.generation;
    this.waiting++;
    this.chain = this.chain.then(async () => {
      try {
        const buffer = await this.ctx.decodeAudioData(data);
        if (generation !== this.generation) return;

        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(this.ctx.destination);
        const startAt = Math.max(this.ctx.currentTime + 0.02, this.nextTime);
        this.nextTime = startAt + buffer.duration;
        this.sources.add(source);
        source.onended = () => {
          this.sources.delete(source);
          this.notifyIfIdle();
        };
        source.start(startAt);
        if (onStart) {
          setTimeout(onStart, Math.max(0, (startAt - this.ctx.currentTime) * 1000));
        }
      } catch (e) {
        console.error("audio decode failed", e);
      } finally {
        this.waiting--;
        this.notifyIfIdle();
      }
    });
  }

  stop(): void {
    this.generation++;
    for (const source of this.sources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // already stopped
      }
    }
    this.sources.clear();
    this.nextTime = 0;
  }

  private notifyIfIdle(): void {
    if (!this.active) this.onIdle?.();
  }
}
