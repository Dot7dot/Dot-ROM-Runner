import type { GbaButton } from '../../core/EmulatorCore';

export interface ButtonSink {
  press(b: GbaButton): void;
  release(b: GbaButton): void;
}

type Listener = (button: GbaButton, pressed: boolean) => void;

/**
 * 以「來源 + 按鍵」做參考計數：同一鍵可被多個來源（多指、鍵盤、手把）同時按住，
 * 全部放開後才送出 release。press 為 0→1 時送出。
 */
export class InputBus {
  private holders = new Map<GbaButton, Set<string>>();
  private listeners = new Set<Listener>();

  constructor(private sink: ButtonSink) {}

  setSink(sink: ButtonSink) {
    this.sink = sink;
  }

  /** 冪等：同一 source 對同一鍵重複 set(true) 不會增加計數。 */
  set(source: string, button: GbaButton, down: boolean) {
    let set = this.holders.get(button);
    if (down) {
      if (!set) this.holders.set(button, (set = new Set()));
      if (set.has(source)) return;
      set.add(source);
      if (set.size === 1) this.emit(button, true);
    } else {
      if (!set || !set.delete(source)) return;
      if (set.size === 0) {
        this.holders.delete(button);
        this.emit(button, false);
      }
    }
  }

  releaseSource(source: string) {
    for (const [button, set] of [...this.holders]) {
      if (set.has(source)) this.set(source, button, false);
    }
  }

  releaseAll() {
    for (const [button, set] of [...this.holders]) {
      for (const s of [...set]) this.set(s, button, false);
    }
  }

  isPressed(button: GbaButton) {
    return this.holders.has(button);
  }

  /** 訂閱「有效狀態」變化（0↔1），回傳取消訂閱。 */
  subscribe(l: Listener) {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  }

  private emit(button: GbaButton, pressed: boolean) {
    if (pressed) this.sink.press(button);
    else this.sink.release(button);
    this.listeners.forEach((l) => l(button, pressed));
  }
}
