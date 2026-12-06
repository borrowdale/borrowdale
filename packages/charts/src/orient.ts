// Which side of a line a point lies on, decided exactly. A port of `orient2d` from robust-predicates
// 3.0.3 (Vladimir Agafonkin's port of Jonathan Shewchuk's predicates, released into the public
// domain; see THIRD_PARTY_NOTICES.md). A double cannot hold the cross product of nearly collinear
// points, so where the plain sum is too close to 0 to trust, the exact value is built as a sum of
// doubles. Each step is + − × of doubles, which every JavaScript engine rounds alike, so the answer is
// the same everywhere.

const EPSILON = 1.1102230246251565e-16;
/** 2^27 + 1: splits a double into two halves whose products are exact. */
const SPLITTER = 134217729;
const RESULT_ERROR_BOUND = (3 + 8 * EPSILON) * EPSILON;
const ERROR_BOUND_A = (3 + 16 * EPSILON) * EPSILON;
const ERROR_BOUND_B = (2 + 12 * EPSILON) * EPSILON;
const ERROR_BOUND_C = (9 + 64 * EPSILON) * EPSILON * EPSILON;

/**
 * Twice the signed area of the triangle `a`, `b`, `c`: positive when they run counter-clockwise on a
 * screen, where y grows downwards, negative when clockwise, and 0 exactly when they are collinear.
 */
export function orient2d(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const detLeft = (ay - cy) * (bx - cx);
  const detRight = (ax - cx) * (by - cy);
  const det = detLeft - detRight;
  const detSum = Math.abs(detLeft + detRight);
  if (Math.abs(det) >= ERROR_BOUND_A * detSum) return det;
  return -adapt(ax, ay, bx, by, cx, cy, detSum);
}

const B = new Float64Array(4);
const C1 = new Float64Array(8);
const C2 = new Float64Array(12);
const D = new Float64Array(16);
const U = new Float64Array(4);

/** The exact determinant, refined in stages until a stage's error bound settles its sign. */
function adapt(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, detSum: number): number {
  const acx = ax - cx;
  const bcx = bx - cx;
  const acy = ay - cy;
  const bcy = by - cy;

  crossTerms(acx, bcy, acy, bcx, B);
  let det = estimate(4, B);
  let errorBound = ERROR_BOUND_B * detSum;
  if (det >= errorBound || -det >= errorBound) return det;

  let virtual = ax - acx;
  const acxTail = ax - (acx + virtual) + (virtual - cx);
  virtual = bx - bcx;
  const bcxTail = bx - (bcx + virtual) + (virtual - cx);
  virtual = ay - acy;
  const acyTail = ay - (acy + virtual) + (virtual - cy);
  virtual = by - bcy;
  const bcyTail = by - (bcy + virtual) + (virtual - cy);
  if (acxTail === 0 && acyTail === 0 && bcxTail === 0 && bcyTail === 0) return det;

  errorBound = ERROR_BOUND_C * detSum + RESULT_ERROR_BOUND * Math.abs(det);
  det += acx * bcyTail + bcy * acxTail - (acy * bcxTail + bcx * acyTail);
  if (det >= errorBound || -det >= errorBound) return det;

  crossTerms(acxTail, bcy, acyTail, bcx, U);
  const c1Length = sum(4, B, 4, U, C1);
  crossTerms(acx, bcyTail, acy, bcxTail, U);
  const c2Length = sum(c1Length, C1, 4, U, C2);
  crossTerms(acxTail, bcyTail, acyTail, bcxTail, U);
  const dLength = sum(c2Length, C2, 4, U, D);
  return D[dLength - 1]!;
}

/** `a × b − c × d` exactly, as four doubles in `out`, smallest first (Shewchuk's Two_Two_Diff). */
function crossTerms(a: number, b: number, c: number, d: number, out: Float64Array): void {
  const s1 = a * b;
  const s0 = productTail(a, b, s1);
  const t1 = c * d;
  const t0 = productTail(c, d, t1);
  let i = s0 - t0;
  let virtual = s0 - i;
  out[0] = s0 - (i + virtual) + (virtual - t0);
  const j = s1 + i;
  virtual = j - s1;
  const zero = s1 - (j - virtual) + (i - virtual);
  i = zero - t1;
  virtual = zero - i;
  out[1] = zero - (i + virtual) + (virtual - t1);
  const u3 = j + i;
  virtual = u3 - j;
  out[2] = j - (u3 - virtual) + (i - virtual);
  out[3] = u3;
}

/** The rounding error of `product`, the double nearest `a × b`, exactly (Shewchuk's Two_Product). */
function productTail(a: number, b: number, product: number): number {
  let c = SPLITTER * a;
  const aHigh = c - (c - a);
  const aLow = a - aHigh;
  c = SPLITTER * b;
  const bHigh = c - (c - b);
  const bLow = b - bHigh;
  return aLow * bLow - (product - aHigh * bHigh - aLow * bHigh - aHigh * bLow);
}

/** The sum of two expansions `e` and `f` into `h`, zeros left out; its length (fast_expansion_sum_zeroelim). */
function sum(eLength: number, e: Float64Array, fLength: number, f: Float64Array, h: Float64Array): number {
  let q: number;
  let qNew: number;
  let hh: number;
  let virtual: number;
  let eNow = e[0]!;
  let fNow = f[0]!;
  let eIndex = 0;
  let fIndex = 0;
  if (fNow > eNow === fNow > -eNow) {
    q = eNow;
    eNow = e[++eIndex]!;
  } else {
    q = fNow;
    fNow = f[++fIndex]!;
  }
  let hIndex = 0;
  if (eIndex < eLength && fIndex < fLength) {
    if (fNow > eNow === fNow > -eNow) {
      qNew = eNow + q;
      hh = q - (qNew - eNow);
      eNow = e[++eIndex]!;
    } else {
      qNew = fNow + q;
      hh = q - (qNew - fNow);
      fNow = f[++fIndex]!;
    }
    q = qNew;
    if (hh !== 0) h[hIndex++] = hh;
    while (eIndex < eLength && fIndex < fLength) {
      if (fNow > eNow === fNow > -eNow) {
        qNew = q + eNow;
        virtual = qNew - q;
        hh = q - (qNew - virtual) + (eNow - virtual);
        eNow = e[++eIndex]!;
      } else {
        qNew = q + fNow;
        virtual = qNew - q;
        hh = q - (qNew - virtual) + (fNow - virtual);
        fNow = f[++fIndex]!;
      }
      q = qNew;
      if (hh !== 0) h[hIndex++] = hh;
    }
  }
  while (eIndex < eLength) {
    qNew = q + eNow;
    virtual = qNew - q;
    hh = q - (qNew - virtual) + (eNow - virtual);
    eNow = e[++eIndex]!;
    q = qNew;
    if (hh !== 0) h[hIndex++] = hh;
  }
  while (fIndex < fLength) {
    qNew = q + fNow;
    virtual = qNew - q;
    hh = q - (qNew - virtual) + (fNow - virtual);
    fNow = f[++fIndex]!;
    q = qNew;
    if (hh !== 0) h[hIndex++] = hh;
  }
  if (q !== 0 || hIndex === 0) h[hIndex++] = q;
  return hIndex;
}

/** The sum of an expansion's first `length` terms, rounded. */
function estimate(length: number, e: Float64Array): number {
  let q = e[0]!;
  for (let i = 1; i < length; i++) q += e[i]!;
  return q;
}
