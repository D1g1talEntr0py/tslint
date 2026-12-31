/**
 * Adds two numbers.
 * @param a The first number.
 * @param b The second number.
 * @returns The sum.
 */
export function add(a: number, b: number): number {
	return a + b;
}

/** A counter. */
export class Counter {
	#count = 0;

	/**
	 * Increments the counter.
	 * @returns The new count.
	 */
	increment(): number {
		return ++this.#count;
	}
}
