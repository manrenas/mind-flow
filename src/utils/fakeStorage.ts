import { MemoryStorage } from './mapStore';

/** `localStorage` for the tests, with the size limit of the real one. */
export class FakeStorage extends MemoryStorage {
  /** Total characters allowed, counting keys and values */
  limit = Infinity;
  /** Called before each write */
  onWrite: (key: string) => void = () => {};

  constructor(initial: Record<string, string> = {}) {
    super();
    Object.entries(initial).forEach(([key, value]) => super.setItem(key, value));
  }

  get used() {
    return Object.entries(this.dump()).reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  }

  setItem(key: string, value: string) {
    this.onWrite(key);
    const old = this.getItem(key);
    const growth = old === null ? key.length + value.length : value.length - old.length;
    if (growth > 0 && this.used + growth > this.limit) {
      throw new DOMException('sem espaço', 'QuotaExceededError');
    }
    super.setItem(key, value);
  }

  /** A copy of everything, to compare before and after */
  dump(): Record<string, string> {
    return Object.fromEntries(
      Array.from({ length: this.length }, (_, i) => [this.key(i)!, this.getItem(this.key(i)!)!])
    );
  }
}
