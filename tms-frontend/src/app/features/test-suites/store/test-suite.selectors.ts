import { createSelector } from '@ngrx/store';
import { TestSuite } from '../../../core/models/test-suite.model';
import { selectAllTestSuites, testSuiteFeature } from './test-suite.reducer';

export { selectAllTestSuites };

export const selectTestSuitesLoading = testSuiteFeature.selectLoading;
export const selectTestSuitesSaving = testSuiteFeature.selectSaving;
export const selectTestSuitesError = testSuiteFeature.selectError;
export const selectTestSuitesProjectId = testSuiteFeature.selectProjectId;
export const selectTestSuitesTotal = testSuiteFeature.selectTotalElements;

/** Узел дерева: набор + его потомки (уже отсортированные). */
export interface SuiteNode {
  suite: TestSuite;
  children: SuiteNode[];
}

const bySort = (a: TestSuite, b: TestSuite): number =>
  (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name);

/**
 * Дерево строится из одного списка наборов проекта (`size: 200`) —
 * без запросов по `parentSuiteId` на каждый уровень.
 */
export const selectSuiteTree = createSelector(selectAllTestSuites, (suites): SuiteNode[] => {
  const nodes = new Map<string, SuiteNode>();
  for (const suite of suites) {
    nodes.set(suite.id, { suite, children: [] });
  }

  const roots: SuiteNode[] = [];
  for (const suite of suites) {
    const node = nodes.get(suite.id)!;
    const parent = suite.parentSuiteId ? nodes.get(suite.parentSuiteId) : undefined;
    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortRec = (list: SuiteNode[]): void => {
    list.sort((a, b) => bySort(a.suite, b.suite));
    list.forEach(n => sortRec(n.children));
  };
  sortRec(roots);
  return roots;
});
