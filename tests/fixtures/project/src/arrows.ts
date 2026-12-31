export const undocumented = (value: number): number => value * 2;

/**
 * Doubles a value.
 * @param value The value to double.
 */
export const documented = (value: number): number => value * 2;

export const doubled = [ 1, 2 ].map((value) => documented(value));
