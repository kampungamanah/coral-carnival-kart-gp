// Keyboard + touch/mouse input. Held state is polled each physics step;
// item/pause/mute are edge-triggered callbacks wired by main.js.

export class Input {
  constructor() {
    this.left = false; this.right = false;
    this.gas = false; this.brake = false; this.drift = false;
    this.onItem = null; this.onPause = null; this.onMute = null; this.onAny = null;
    this._keys = new Set();
    window.addEventListener('keydown', (e) => this._key(e, true));
    window.addEventListener('keyup', (e) => this._key(e, false));
    window.addEventListener('blur', () => { this._keys.clear(); this._sync(); });
  }

  _key(e, down) {
    const code = e.code;
    const gameKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];
    if (gameKeys.includes(code)) e.preventDefault();
    if (down && !e.repeat) {
      if (this.onAny) this.onAny();
      if (code === 'Space' || code === 'KeyE' || code === 'Enter') { if (this.onItem) this.onItem(); }
      if (code === 'KeyP' || code === 'Escape') { if (this.onPause) this.onPause(); }
      if (code === 'KeyM') { if (this.onMute) this.onMute(); }
    }
    if (down) this._keys.add(code); else this._keys.delete(code);
    this._sync();
  }

  _sync() {
    const k = this._keys;
    this.left = k.has('ArrowLeft') || k.has('KeyA') || !!this.touchLeft;
    this.right = k.has('ArrowRight') || k.has('KeyD') || !!this.touchRight;
    this.gas = k.has('ArrowUp') || k.has('KeyW') || !!this.touchGas;
    this.brake = k.has('ArrowDown') || k.has('KeyS') || !!this.touchBrake;
    this.drift = k.has('ShiftLeft') || k.has('ShiftRight');
  }

  // Bind a hold-to-press button (touch + mouse) to a named touch flag.
  bindHold(el, flag) {
    const set = (v) => (e) => {
      e.preventDefault();
      this[flag] = v;
      el.classList.toggle('held', v);
      if (v && this.onAny) this.onAny();
      this._sync();
    };
    el.addEventListener('pointerdown', set(true));
    el.addEventListener('pointerup', set(false));
    el.addEventListener('pointercancel', set(false));
    el.addEventListener('pointerleave', set(false));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  bindTap(el, fn) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.classList.add('held');
      if (this.onAny) this.onAny();
      fn();
    });
    const clear = () => el.classList.remove('held');
    el.addEventListener('pointerup', clear);
    el.addEventListener('pointercancel', clear);
    el.addEventListener('pointerleave', clear);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  steer() { return (this.right ? 1 : 0) - (this.left ? 1 : 0); }
}
