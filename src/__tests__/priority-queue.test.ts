import { describe, it, expect, beforeEach } from 'vitest';
import { PriorityQueue } from '../core/priority-queue.js';

describe('PriorityQueue', () => {
  let queue: PriorityQueue<string>;

  beforeEach(() => {
    queue = new PriorityQueue<string>();
  });

  it('should start empty', () => {
    expect(queue.isEmpty()).toBe(true);
    expect(queue.size()).toBe(0);
  });

  it('should enqueue items', () => {
    queue.enqueue('item1', 10);
    expect(queue.isEmpty()).toBe(false);
    expect(queue.size()).toBe(1);
  });

  it('should dequeue highest priority first', () => {
    queue.enqueue('low', 1);
    queue.enqueue('high', 100);
    queue.enqueue('medium', 50);

    expect(queue.dequeue()).toBe('high');
    expect(queue.dequeue()).toBe('medium');
    expect(queue.dequeue()).toBe('low');
  });

  it('should peek without removing', () => {
    queue.enqueue('item1', 10);
    queue.enqueue('item2', 20);

    expect(queue.peek()).toBe('item2');
    expect(queue.size()).toBe(2);
    expect(queue.peek()).toBe('item2');
  });

  it('should return undefined when dequeue from empty', () => {
    expect(queue.dequeue()).toBeUndefined();
  });

  it('should clear all items', () => {
    queue.enqueue('item1', 10);
    queue.enqueue('item2', 20);
    queue.clear();

    expect(queue.isEmpty()).toBe(true);
    expect(queue.size()).toBe(0);
  });

  it('should return items array', () => {
    queue.enqueue('a', 1);
    queue.enqueue('b', 2);
    queue.enqueue('c', 3);

    const items = queue.getItems();
    expect(items).toContain('a');
    expect(items).toContain('b');
    expect(items).toContain('c');
  });

  it('should handle items with same priority', () => {
    queue.enqueue('first', 10);
    queue.enqueue('second', 10);
    queue.enqueue('third', 10);

    expect(queue.size()).toBe(3);
    queue.dequeue();
    queue.dequeue();
    queue.dequeue();
    expect(queue.isEmpty()).toBe(true);
  });

  it('should return sorted array with toArray', () => {
    queue.enqueue('low', 1);
    queue.enqueue('high', 100);
    queue.enqueue('medium', 50);

    const sorted = queue.toArray();
    expect(sorted[0].priority).toBe(100);
    expect(sorted[1].priority).toBe(50);
    expect(sorted[2].priority).toBe(1);
  });
});
