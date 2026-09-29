/**
 * 消費税の計算。
 *
 * Windows 版の TaxCalculator.cs と同じ考え方。
 * 適格請求書等保存方式 (インボイス制度) では、1 つの請求書につき
 * 税率ごとに 1 回だけ端数処理を行う。明細ごとに端数処理して積み上げると
 * 税額がずれるため、税率単位でまとめてから丸める。端数は切り捨て。
 */

/**
 * 切り捨て (負の数でも 0 方向へ)。
 *
 * 0.1 や 1.1 は二進小数で正確に表せないため、割り算の結果が
 * 999.9999999999999 のようになることがある。そのまま切り捨てると 999 になり、
 * decimal で計算する Windows 版と 1 円ずれる。
 * 整数のすぐ手前・すぐ後ろにある値は、先に整数へ寄せてから切り捨てる。
 */
function truncate(value) {
  const nearest = Math.round(value);
  const snapped = Math.abs(value - nearest) < 1e-6 ? nearest : value;
  return snapped < 0 ? Math.ceil(snapped) : Math.floor(snapped);
}

function round(value, roundDown = true) {
  return roundDown ? truncate(value) : Math.round(value);
}

/**
 * 明細 (金額と税区分) から、税率ごとの税額を求める。
 * 非課税・不課税の明細は税額 0 として扱う。
 *
 * @param {{amount:number, tax:{taxRate:number,isNonTaxable:boolean}|null}[]} lines
 * @returns {{taxRate:number, taxableAmount:number, taxAmount:number}[]}
 */
export function calculate(lines, roundDown = true) {
  const groups = new Map();

  for (const line of lines) {
    const rate = !line.tax || line.tax.isNonTaxable ? 0 : Number(line.tax.taxRate) || 0;
    groups.set(rate, (groups.get(rate) ?? 0) + Number(line.amount ?? 0));
  }

  return [...groups.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([taxRate, taxableAmount]) => ({
      taxRate,
      taxableAmount,
      taxAmount: taxRate === 0 ? 0 : round(taxableAmount * taxRate, roundDown),
    }));
}

/** 単一の税率での税額。 */
export function taxOf(amount, taxRate, roundDown = true) {
  if (!taxRate || taxRate <= 0) return 0;
  return round(Number(amount ?? 0) * taxRate, roundDown);
}

/** 税込額から税抜額と税額を割り戻す。 */
export function reverse(grossAmount, taxRate, roundDown = true) {
  if (!taxRate || taxRate <= 0) return { net: grossAmount, tax: 0 };
  const net = round(grossAmount / (1 + taxRate), roundDown);
  return { net, tax: grossAmount - net };
}

/**
 * 請求の合計を組み立てる。
 *
 * 明細の金額 (数量 × 単価) を確定させ、税率ごとの税額を明細へ按分して持たせる。
 * 按分の合計は必ず税率単位の税額と一致させる (最後の明細で差額を吸収する)。
 *
 * @param {{quantity:number, unitPrice:number, amount:number, taxClassId:number|null}[]} lines
 * @param {{taxClassId:number, taxRate:number, isNonTaxable:boolean}[]} taxClasses
 */
export function fillTotals(lines, taxClasses) {
  const map = new Map(taxClasses.map((t) => [t.taxClassId, t]));

  for (const line of lines) {
    if (!line.amount) {
      line.amount = Math.round(Number(line.quantity ?? 1) * Number(line.unitPrice ?? 0));
    }
    line.taxAmount = 0;
  }

  const rateOf = (line) => {
    const tax = line.taxClassId ? map.get(line.taxClassId) : null;
    return !tax || tax.isNonTaxable ? 0 : Number(tax.taxRate) || 0;
  };

  const breakdown = calculate(
    lines.map((l) => ({ amount: l.amount, tax: l.taxClassId ? map.get(l.taxClassId) ?? null : null })));

  for (const group of breakdown) {
    const target = lines.filter((l) => rateOf(l) === group.taxRate);
    if (target.length === 0) continue;

    let remaining = group.taxAmount;
    target.forEach((line, i) => {
      if (i === target.length - 1) {
        line.taxAmount = remaining;
      } else {
        const share = group.taxableAmount === 0
          ? 0
          : truncate((group.taxAmount * line.amount) / group.taxableAmount);
        line.taxAmount = share;
        remaining -= share;
      }
    });
  }

  const subTotal = lines.reduce((sum, l) => sum + Number(l.amount ?? 0), 0);
  const taxAmount = breakdown.reduce((sum, b) => sum + b.taxAmount, 0);

  return { subTotal, taxAmount, totalAmount: subTotal + taxAmount, breakdown };
}
