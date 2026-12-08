export const MAX_QUEUE_CAPACITY = 65_536

export type QueueTake<T> = { ok: true; value: T } | { ok: false }

export class TaskQueue<T> {
  private readonly slots: Array<{ value: T } | undefined>
  private head = 0
  private tail = 0
  private count = 0
  readonly capacity: number

  constructor(capacity: number) {
    if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > MAX_QUEUE_CAPACITY) {
      throw new RangeError('Invalid task queue capacity')
    }
    this.capacity = capacity
    this.slots = new Array(capacity)
  }

  get size(): number {
    return this.count
  }

  get isFull(): boolean {
    return this.count === this.capacity
  }

  tryPush(value: T): boolean {
    if (this.isFull) {
      return false
    }
    this.slots[this.tail] = { value }
    this.tail = (this.tail + 1) % this.capacity
    this.count++
    return true
  }

  take(): QueueTake<T> {
    if (this.count === 0) {
      return { ok: false }
    }
    const slot = this.slots[this.head]!
    this.slots[this.head] = undefined
    this.head = (this.head + 1) % this.capacity
    this.count--
    return {
      ok: true,
      value: slot.value
    }
  }
}
