export const BASIS_POINTS = 10000;
export const toMoney = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;
