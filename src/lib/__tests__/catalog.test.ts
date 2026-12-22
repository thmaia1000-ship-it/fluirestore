import { describe, expect, test } from 'bun:test';
import { calculateProductMargin } from '../catalog';

describe('Catálogo FluireStore (Produtos e Serviços)', () => {
  test('calcula lucro e margem percentual corretamente', () => {
    const res = calculateProductMargin(50, 20);
    expect(res.profit).toBe(30);
    expect(res.marginPercent).toBe(60);

    const zeroCost = calculateProductMargin(40, 0);
    expect(zeroCost.profit).toBe(40);
    expect(zeroCost.marginPercent).toBe(100);

    const zeroPrice = calculateProductMargin(0, 10);
    expect(zeroPrice.profit).toBe(-10);
    expect(zeroPrice.marginPercent).toBeNull();

    const negSafe = calculateProductMargin(-5, -10);
    expect(negSafe.profit).toBe(0);
    expect(negSafe.marginPercent).toBeNull();
  });
});
