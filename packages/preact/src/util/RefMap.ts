import { guid } from "./misc"

/*
TODO: make API where createRefMap() called
*/
export class RefMap<K, V> {
  public rev: string = ''
  public current = new Map<K, V>()
  private callbacks = new Map<K, (val: V | null) => void>

  constructor(
    public masterCallback?: (val: V, key: K, priorVal: V | null) => void,
    private ignoreDeletes = false
  ) {
  }

  /*
  Returns the same callback for a key for as long as that key's element is mounted, so the
  framework doesn't see a changed ref on every render. React's StrictMode calls a ref with the
  element, then null, then the element again with the same callback, so a value restores the
  callback's cache entry.
  */
  createRef(key: K) {
    let { callbacks } = this
    let refCallback = callbacks.get(key)

    if (!refCallback) {
      refCallback = (val: V | null) => {
        if (val === null) {
          callbacks.delete(key)
        } else {
          callbacks.set(key, refCallback)
        }

        this.handleValue(val, key)
      }
      callbacks.set(key, refCallback)
    }

    return refCallback
  }

  handleValue = (val: V, key: K) => { // bind in case users want to pass it around
    let { current } = this
    let priorExists = current.has(key)
    let priorVal = priorExists ? current.get(key) : null
    let anyChange = false

    // null signals deletion
    if (val === null) {
      if (priorExists && !this.ignoreDeletes) {
        current.delete(key)
        anyChange = true
      }
    } else {
      anyChange = priorVal !== val
      current.set(key, val)
    }

    if (anyChange) {
      this.rev = guid()

      if (this.masterCallback) {
        this.masterCallback(val, key, priorVal)
      }
    }
  }
}
