import type { RgiDiagramModel, RgiDiagramStepNode, RgiDivergingBranch } from './rgi-diagram-model';

export interface SvgStepNodeBox {
  id: string;
  kind: 'step';
  x: number;
  y: number;
  width: number;
  height: number;
  step: RgiDiagramStepNode;
}

export interface SvgTerminalNodeBox {
  id: string;
  kind: 'terminal';
  x: number;
  y: number;
  width: number;
  height: number;
  winningCode: string;
  winningProbabilityPct?: number;
}

export interface SvgBranchNodeBox {
  id: string;
  kind: 'branch';
  x: number;
  y: number;
  width: number;
  height: number;
  parentStepIndex: number;
  branch: RgiDivergingBranch;
}

export interface SvgEdgePath {
  id: string;
  d: string;
  isWinningPath: boolean;
}

export interface RgiSvgGraphLayout {
  width: number;
  height: number;
  stepNodes: SvgStepNodeBox[];
  terminalNode: SvgTerminalNodeBox;
  branchNodes: SvgBranchNodeBox[];
  edges: SvgEdgePath[];
}

const PAD_X = 20;
const TOP_Y = 20;
const STEP_W = 166;
const STEP_H = 68;
const TERMINAL_W = 188;
const GAP_X = 44;
const BRANCH_W = 152;
const BRANCH_H = 48;
const BRANCH_START_Y = TOP_Y + STEP_H + 34;
const BRANCH_GAP_Y = 12;
const BRANCH_INDENT_X = 14;
const PAD_BOTTOM = 20;

export function truncateSvgText(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > maxChars ? `${clean.slice(0, maxChars - 1)}…` : clean;
}

/**
 * Computes pure SVG node coordinates and cubic Bézier connector paths for the
 * horizontal illuminated RGI decision tree and its diverging branches.
 */
export function buildRgiSvgLayout(
  model: RgiDiagramModel,
  maxBranchesPerStep: number,
): RgiSvgGraphLayout {
  const stepNodes: SvgStepNodeBox[] = [];
  const branchNodes: SvgBranchNodeBox[] = [];
  const edges: SvgEdgePath[] = [];

  let cursorX = PAD_X;
  let maxBottomY = TOP_Y + STEP_H;

  for (const step of model.steps) {
    const x = cursorX;
    const y = TOP_Y;
    stepNodes.push({
      id: `step-${step.index}`,
      kind: 'step',
      x,
      y,
      width: STEP_W,
      height: STEP_H,
      step,
    });

    if (step.index > 0) {
      const prev = stepNodes[step.index - 1]!;
      const x1 = prev.x + prev.width;
      const y1 = prev.y + prev.height / 2;
      const x2 = x;
      const y2 = y + STEP_H / 2;
      const midX = (x1 + x2) / 2;
      edges.push({
        id: `win-${step.index - 1}-${step.index}`,
        d: `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`,
        isWinningPath: true,
      });
    }

    const branches = step.divergingBranches.slice(0, maxBranchesPerStep);
    branches.forEach((branch, bIdx) => {
      const bx = x + BRANCH_INDENT_X;
      const by = BRANCH_START_Y + bIdx * (BRANCH_H + BRANCH_GAP_Y);
      branchNodes.push({
        id: `branch-${step.index}-${branch.hsCode}`,
        kind: 'branch',
        x: bx,
        y: by,
        width: BRANCH_W,
        height: BRANCH_H,
        parentStepIndex: step.index,
        branch,
      });

      const startX = x + 22;
      const startY = y + STEP_H;
      const endX = bx;
      const endY = by + BRANCH_H / 2;
      const ctrlY = Math.max(startY + 14, endY);
      edges.push({
        id: `div-${step.index}-${bIdx}`,
        d: `M ${startX} ${startY} C ${startX} ${ctrlY}, ${startX} ${endY}, ${endX} ${endY}`,
        isWinningPath: false,
      });

      maxBottomY = Math.max(maxBottomY, by + BRANCH_H);
    });

    cursorX += STEP_W + GAP_X;
  }

  const terminalNode: SvgTerminalNodeBox = {
    id: 'terminal-winning',
    kind: 'terminal',
    x: cursorX,
    y: TOP_Y,
    width: TERMINAL_W,
    height: STEP_H,
    winningCode: model.winningCode,
    winningProbabilityPct: model.winningProbabilityPct,
  };

  if (stepNodes.length > 0) {
    const lastStep = stepNodes[stepNodes.length - 1]!;
    const x1 = lastStep.x + lastStep.width;
    const y1 = lastStep.y + lastStep.height / 2;
    const x2 = terminalNode.x;
    const y2 = terminalNode.y + terminalNode.height / 2;
    const midX = (x1 + x2) / 2;
    edges.push({
      id: 'win-terminal',
      d: `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`,
      isWinningPath: true,
    });
  }

  return {
    width: terminalNode.x + terminalNode.width + PAD_X,
    height: maxBottomY + PAD_BOTTOM,
    stepNodes,
    terminalNode,
    branchNodes,
    edges,
  };
}
