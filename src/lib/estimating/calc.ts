/**
 * DPG deterministic financial engine.
 *
 * Single source of truth for every dollar in the system: bid development,
 * estimate summaries, proposal pricing, project budgets, change orders and
 * financial reporting all call these functions. No financial formula may be
 * duplicated inside a UI component.
 *
 * Two rules underpin everything here:
 *  1. Responsibility affects COST only. Operational quantities are always
 *     preserved, even when a subcontractor or the customer supplies the item.
 *  2. Nothing is rounded until presentation. Money is rounded to cents at the
 *     boundary of each named total so displayed figures always reconcile.
 */
import type {
  CostLineInput,
  EstimateInput,
  FactorInput,
  LineType,
  ScopeInput,
  TargetEconomics,
} from "./types";
import { LINE_TYPES } from "./types";

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export type FactorStep = {
  name: string;
  detail: string;
  amount: number;
  runningTotal: number;
};

export type FactorResult = { amount: number; factorAmount: number; steps: FactorStep[] };

/**
 * Applies a factor set to a base amount.
 * Additive percentages are summed and applied once (base × (1 + Σ)).
 * Compound percentages are applied sequentially (× (1 + f) each).
 * Flat factors add a fixed amount; unit-based factors multiply by quantity.
 */
export function applyFactors(base: number, factors: FactorInput[], quantity = 0): FactorResult {
  const steps: FactorStep[] = [];
  let running = base;

  const additivePct = factors.filter(
    (f) => f.factorType === "PERCENTAGE" && f.calculationMode === "ADDITIVE",
  );
  const compoundPct = factors.filter(
    (f) => f.factorType === "PERCENTAGE" && f.calculationMode === "COMPOUND",
  );
  const flats = factors.filter((f) => f.factorType === "FLAT");
  const unitBased = factors.filter((f) => f.factorType === "UNIT_BASED");

  if (additivePct.length) {
    const sum = additivePct.reduce((total, f) => total + f.value, 0);
    const amount = base * (sum / 100);
    running += amount;
    steps.push({
      name: additivePct.map((f) => f.name).join(" + "),
      detail: `${additivePct.map((f) => `${f.value}%`).join(" + ")} additive on ${fmt(base)}`,
      amount,
      runningTotal: running,
    });
  }

  for (const f of compoundPct) {
    const amount = running * (f.value / 100);
    running += amount;
    steps.push({
      name: f.name,
      detail: `${f.value}% compound on ${fmt(running - amount)}`,
      amount,
      runningTotal: running,
    });
  }

  for (const f of flats) {
    running += f.value;
    steps.push({
      name: f.name,
      detail: `flat ${fmt(f.value)}`,
      amount: f.value,
      runningTotal: running,
    });
  }

  for (const f of unitBased) {
    const amount = f.value * quantity;
    running += amount;
    steps.push({
      name: f.name,
      detail: `${fmt(f.value)} × ${quantity} ${"units"}`,
      amount,
      runningTotal: running,
    });
  }

  return { amount: running, factorAmount: running - base, steps };
}

function fmt(value: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

export type LineResult = {
  line: CostLineInput;
  /** Quantity after waste — the operational requirement, regardless of who pays. */
  adjustedQuantity: number;
  baseAmount: number;
  factorAmount: number;
  totalAmount: number;
  /** Amount entering DPG direct cost. Zero unless DPG is responsible. */
  dpgCost: number;
  steps: FactorStep[];
  formula: string;
};

export function calcLine(line: CostLineInput): LineResult {
  let adjustedQuantity = line.quantity;
  let baseAmount = 0;
  let formula = "";

  switch (line.lineType) {
    case "MATERIAL": {
      adjustedQuantity = line.quantity * (1 + line.wasteFactor);
      baseAmount = adjustedQuantity * line.unitCost;
      formula = `${num(line.quantity)} × (1 + ${pct(line.wasteFactor)}) = ${num(adjustedQuantity)} ${line.unitCode} × ${fmt(line.unitCost)}`;
      break;
    }
    case "LABOR": {
      const units = line.crewSize * line.duration;
      adjustedQuantity = units;
      const raw = units * line.unitCost;
      baseAmount = raw * (1 + line.burdenFactor);
      formula = `${num(line.crewSize)} × ${num(line.duration)} ${line.unitCode} × ${fmt(line.unitCost)} × (1 + ${pct(line.burdenFactor)} burden)`;
      break;
    }
    case "ALLOWANCE": {
      adjustedQuantity = 0;
      baseAmount = line.allowanceAmount;
      formula = `Allowance ${fmt(line.allowanceAmount)}`;
      break;
    }
    case "SUBCONTRACT": {
      adjustedQuantity = line.quantity;
      baseAmount = line.unitCost * line.quantity;
      formula =
        line.quantity && line.quantity !== 1
          ? `${num(line.quantity)} ${line.unitCode} × ${fmt(line.unitCost)}`
          : `Quote ${fmt(line.unitCost)}`;
      break;
    }
    default: {
      adjustedQuantity = line.quantity;
      baseAmount = line.quantity * line.unitCost;
      formula = `${num(line.quantity)} ${line.unitCode} × ${fmt(line.unitCost)}`;
    }
  }

  const { amount, factorAmount, steps } = applyFactors(baseAmount, line.factors, adjustedQuantity);
  const dpgCost = line.responsibility === "DPG" ? amount : 0;

  return {
    line,
    adjustedQuantity,
    baseAmount: round2(baseAmount),
    factorAmount: round2(factorAmount),
    totalAmount: round2(amount),
    dpgCost: round2(dpgCost),
    steps,
    formula,
  };
}

export type CategoryTotals = Record<LineType, number>;

function emptyTotals(): CategoryTotals {
  return LINE_TYPES.reduce((acc, t) => ({ ...acc, [t]: 0 }), {} as CategoryTotals);
}

export type ScopeResult = {
  scope: ScopeInput;
  lines: LineResult[];
  /** Cost by category, DPG-responsible only. */
  dpgByCategory: CategoryTotals;
  /** Cost by category including non-DPG responsibility — for scope documentation. */
  allByCategory: CategoryTotals;
  dpgCostBeforeScopeFactors: number;
  scopeFactorAmount: number;
  dpgCost: number;
  nonDpgCost: number;
  scopeSteps: FactorStep[];
};

export function calcScope(scope: ScopeInput): ScopeResult {
  const lines = scope.lines.map(calcLine);
  const dpgByCategory = emptyTotals();
  const allByCategory = emptyTotals();

  for (const result of lines) {
    dpgByCategory[result.line.lineType] += result.dpgCost;
    allByCategory[result.line.lineType] += result.totalAmount;
  }
  for (const key of LINE_TYPES) {
    dpgByCategory[key] = round2(dpgByCategory[key]);
    allByCategory[key] = round2(allByCategory[key]);
  }

  const dpgCostBeforeScopeFactors = round2(lines.reduce((total, r) => total + r.dpgCost, 0));
  const applied = applyFactors(dpgCostBeforeScopeFactors, scope.factors, scope.quantity);
  const nonDpgCost = round2(lines.reduce((total, r) => total + (r.totalAmount - r.dpgCost), 0));

  return {
    scope,
    lines,
    dpgByCategory,
    allByCategory,
    dpgCostBeforeScopeFactors,
    scopeFactorAmount: round2(applied.factorAmount),
    dpgCost: round2(applied.amount),
    nonDpgCost,
    scopeSteps: applied.steps,
  };
}

export type EstimateResult = {
  scopes: ScopeResult[];
  byCategory: CategoryTotals;
  baseScopeCost: number;
  optionalScopeCost: number;
  alternateScopeCost: number;
  excludedScopeCost: number;
  /** Cost of everything priced into the current scenario, before project factors. */
  directCost: number;
  /** Scope adjustments for priced scopes, separate from the line categories. */
  scopeFactorAmount: number;
  projectFactorAmount: number;
  projectSteps: FactorStep[];
  projectedCost: number;
  sellingPrice: number;
  projectedProfit: number;
  marginPercent: number;
  markupPercent: number;
};

/** A scope is priced when it is BASE, or an OPTIONAL/ALTERNATE the user has selected in. */
export function isScopePriced(scope: ScopeInput, includedIds: string[]): boolean {
  if (scope.commercialClass === "BASE") return true;
  if (scope.commercialClass === "EXCLUDED") return false;
  return includedIds.includes(scope.id);
}

export function calcEstimate(input: EstimateInput): EstimateResult {
  const included = input.includedOptionalScopeIds ?? [];
  const scopes = input.scopes.map(calcScope);

  const byCategory = emptyTotals();
  let baseScopeCost = 0;
  let optionalScopeCost = 0;
  let alternateScopeCost = 0;
  let excludedScopeCost = 0;
  let directCost = 0;
  let scopeFactorAmount = 0;

  for (const result of scopes) {
    const klass = result.scope.commercialClass;
    if (klass === "BASE") baseScopeCost += result.dpgCost;
    else if (klass === "OPTIONAL") optionalScopeCost += result.dpgCost;
    else if (klass === "ALTERNATE") alternateScopeCost += result.dpgCost;
    else excludedScopeCost += result.dpgCost;

    if (isScopePriced(result.scope, included)) {
      directCost += result.dpgCost;
      scopeFactorAmount += result.scopeFactorAmount;
      for (const key of LINE_TYPES) byCategory[key] += result.dpgByCategory[key];
    }
  }
  for (const key of LINE_TYPES) byCategory[key] = round2(byCategory[key]);

  directCost = round2(directCost);
  const applied = applyFactors(directCost, input.projectFactors);
  const projectedCost = round2(applied.amount);
  const sellingPrice = round2(input.sellingPrice);
  const projectedProfit = round2(sellingPrice - projectedCost);
  const marginPercent = sellingPrice > 0 ? round2((projectedProfit / sellingPrice) * 100) : 0;
  const markupPercent = projectedCost > 0 ? round2((projectedProfit / projectedCost) * 100) : 0;

  return {
    scopes,
    byCategory,
    baseScopeCost: round2(baseScopeCost),
    optionalScopeCost: round2(optionalScopeCost),
    alternateScopeCost: round2(alternateScopeCost),
    excludedScopeCost: round2(excludedScopeCost),
    directCost,
    scopeFactorAmount: round2(scopeFactorAmount),
    projectFactorAmount: round2(applied.factorAmount),
    projectSteps: applied.steps,
    projectedCost,
    sellingPrice,
    projectedProfit,
    marginPercent,
    markupPercent,
  };
}

export type TargetComparison = {
  key: "materials" | "labor" | "profit";
  label: string;
  target: number;
  current: number;
  variance: number;
  amount: number;
};

/**
 * Target economics are benchmarks, not constraints. Percentages are of selling
 * price. Everything outside materials/labor/profit is reported separately and
 * never folded in to force a 100% total.
 */
export function compareTargets(result: EstimateResult, targets: TargetEconomics) {
  const price = result.sellingPrice;
  const pctOf = (amount: number) => (price > 0 ? round2((amount / price) * 100) : 0);

  const rows: TargetComparison[] = [
    {
      key: "materials",
      label: "Materials",
      target: targets.materials,
      current: pctOf(result.byCategory.MATERIAL),
      variance: round2(pctOf(result.byCategory.MATERIAL) - targets.materials),
      amount: result.byCategory.MATERIAL,
    },
    {
      key: "labor",
      label: "Labor",
      target: targets.labor,
      current: pctOf(result.byCategory.LABOR),
      variance: round2(pctOf(result.byCategory.LABOR) - targets.labor),
      amount: result.byCategory.LABOR,
    },
    {
      key: "profit",
      label: "Profit",
      target: targets.profit,
      current: result.marginPercent,
      variance: round2(result.marginPercent - targets.profit),
      amount: result.projectedProfit,
    },
  ];

  const otherAmount = round2(
    result.byCategory.EQUIPMENT +
      result.byCategory.OTHER +
      result.byCategory.SUBCONTRACT +
      result.byCategory.ALLOWANCE +
      result.scopeFactorAmount +
      result.projectFactorAmount,
  );

  return { rows, otherAmount, otherPercent: pctOf(otherAmount) };
}

/** Selling price implied by a markup percentage on cost. */
export function priceFromMarkup(cost: number, markupPercent: number): number {
  return round2(cost * (1 + markupPercent / 100));
}

/** Selling price implied by a desired margin percentage. */
export function priceFromMargin(cost: number, marginPercent: number): number {
  if (marginPercent >= 100) return 0;
  return round2(cost / (1 - marginPercent / 100));
}

function num(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}
function pct(value: number): string {
  return `${round2(value * 100)}%`;
}

export type ProjectBudgetRow = { id: string; contract_value: number; estimated_cost: number };
export type ChangeOrderImpact = {
  project_id: string;
  status: string;
  amount: number;
  cost_impact: number | null;
};
export type ProjectExpense = { project_id: string | null; amount: number };

/** Approved changes amend the current plan; the accepted baseline is untouched.
 * A missing historical cost is unknown, so profit must not imply a zero cost. */
export function calcProjectBudget(
  project: ProjectBudgetRow,
  changes: readonly ChangeOrderImpact[],
  recordedCost = 0,
) {
  const approved = changes.filter((c) => c.project_id === project.id && c.status === "APPROVED");
  const approvedContractChange = round2(approved.reduce((sum, c) => sum + Number(c.amount), 0));
  const approvedKnownCostChange = round2(
    approved.reduce((sum, c) => sum + Number(c.cost_impact ?? 0), 0),
  );
  const missingCostCount = approved.filter((c) => c.cost_impact === null).length;
  const currentContract = round2(Number(project.contract_value) + approvedContractChange);
  const knownCostBudget = round2(Number(project.estimated_cost) + approvedKnownCostChange);
  const currentCostBudget = missingCostCount ? null : knownCostBudget;
  const forecastCost =
    currentCostBudget === null ? null : round2(Math.max(currentCostBudget, recordedCost));
  const projectedProfit = forecastCost === null ? null : round2(currentContract - forecastCost);
  return {
    approvedContractChange,
    approvedKnownCostChange,
    missingCostCount,
    currentContract,
    knownCostBudget,
    currentCostBudget,
    forecastCost,
    projectedProfit,
    marginPercent:
      projectedProfit === null
        ? null
        : currentContract > 0
          ? round2((projectedProfit / currentContract) * 100)
          : 0,
  };
}

/** Evaluate overruns per project before summing. Company expenses remain costs;
 * a project under budget must never offset another project's recorded overrun. */
export function calcProjectPortfolio(
  projects: readonly ProjectBudgetRow[],
  changes: readonly ChangeOrderImpact[],
  expenses: readonly ProjectExpense[],
) {
  const projectIds = new Set(projects.map((p) => p.id));
  const rows = projects.map((p) => {
    const recordedCost = round2(
      expenses.filter((e) => e.project_id === p.id).reduce((sum, e) => sum + Number(e.amount), 0),
    );
    return { projectId: p.id, recordedCost, ...calcProjectBudget(p, changes, recordedCost) };
  });
  const companyCosts = expenses
    .filter((e) => !e.project_id || !projectIds.has(e.project_id))
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const missingCostCount = rows.reduce((sum, p) => sum + p.missingCostCount, 0);
  return {
    rows,
    missingCostCount,
    contracted: round2(rows.reduce((sum, p) => sum + p.currentContract, 0)),
    recordedCost: round2(expenses.reduce((sum, e) => sum + Number(e.amount), 0)),
    projectedProfit: missingCostCount
      ? null
      : round2(rows.reduce((sum, p) => sum + (p.projectedProfit ?? 0), 0) - companyCosts),
  };
}
