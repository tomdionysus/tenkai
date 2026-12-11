// A fake DOM for the specs: a document, a window and XMLHttpRequest, enough for the classes that reach for them
Object.assign(globalThis, { document: {
  addEventListener: () => {},
  createElement: () => {
    return {
      onload: () => {},
      oncanplaythrough: () => {},
      appendChild: () => {},
      style: {},
      classList: {
        add: () => {}
      }
    }
  },
  getElementById: () => {
    return {
      ownerDocument: {
        addEventListener: () => {},
        hidden: false,
        parentWindow: global.window
      },
      getAttribute: () => {},
      parentNode: {
        replaceChild: () => {}
      }
    }
  }
} })
Object.assign(globalThis, { window: {
  addEventListener: () => {},
  requestAnimationFrame: () => {}
} })
Object.assign(globalThis, { XMLHttpRequest: {} })
