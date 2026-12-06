import { useSyncExternalStore } from 'react'

// a value written on every keystroke and read by a pane that follows it,
// without re-rendering the page around the editor
export class Watched<T> {
  private readonly listeners = new Set<() => void>()
  private value: T

  constructor(value: T) {
    this.value = value
  }

  get = () => this.value

  set(next: T) {
    if (next === this.value) return
    this.value = next
    this.listeners.forEach((one) => one())
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
}

export const useWatched = <T>(watched: Watched<T>) =>
  useSyncExternalStore(watched.subscribe, watched.get)
