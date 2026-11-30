import { describe, expect, it } from 'vitest';
import { skeletonVariantFor } from './Skeleton';

describe('skeletonVariantFor', () => {
  it.each([
    ['/', 'dashboard'],
    ['/results', 'table'],
    ['/auctioneers', 'chart'],
    ['/history', 'chart'],
    ['/data', 'sources'],
    ['/unknown', 'dashboard'],
  ])('%s → %s', (path, variant) => {
    expect(skeletonVariantFor(path)).toBe(variant);
  });
});
