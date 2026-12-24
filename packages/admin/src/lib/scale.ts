/** The top of an axis for whole numbers: a round value whose half is a whole number too. */
export function axisTop(max: number): number {
  let unit = 1;
  while (max > unit * 10) {
    unit *= 10;
  }
  return [2, 4, 6, 8, 10].map((step) => step * unit).find((top) => top >= max) ?? unit * 10;
}
