import { createEntityAdapter, EntityState } from '@ngrx/entity';
import { createFeature, createReducer, on } from '@ngrx/store';
import { BugReport, BugSeverity, BugStatus } from '../../../core/models/bug-report.model';
import { BugReportActions } from './bug-report.actions';

/** Фильтры и сортировка текущей страницы списка. Источник истины — query params URL. */
export interface BugListContext {
  status: BugStatus | null;
  severity: BugSeverity | null;
  assigneeId: string | null;
  reporterId: string | null;
  sort: string;
}

export interface BugReportsState extends EntityState<BugReport> {
  projectId: string | null;
  filters: BugListContext;
  page: number;
  size: number;
  totalElements: number;
  loading: boolean;
  saving: boolean;
  error: string | null;
  selectedId: string | null;
}

/** Порядок задаёт сервер (`sort` из запроса) — локально сущности не пересортировываются. */
const adapter = createEntityAdapter<BugReport>();

const NO_FILTERS: BugListContext = {
  status: null, severity: null, assigneeId: null, reporterId: null,
  sort: 'createdAt,desc',
};

const initialState: BugReportsState = adapter.getInitialState({
  projectId: null,
  filters: NO_FILTERS,
  page: 0,
  size: 20,
  totalElements: 0,
  loading: false,
  saving: false,
  error: null,
  selectedId: null,
});

export const bugReportFeature = createFeature({
  name: 'bugReports',
  reducer: createReducer(
    initialState,

    on(BugReportActions.loadMany, (s, a) => ({
      ...s,
      projectId: a.projectId,
      filters: {
        status: a.status ?? null,
        severity: a.severity ?? null,
        assigneeId: a.assigneeId ?? null,
        reporterId: a.reporterId ?? null,
        sort: a.sort ?? NO_FILTERS.sort,
      },
      page: a.page,
      size: a.size,
      loading: true,
      error: null,
    })),
    on(BugReportActions.loadManySuccess, (s, { page }) =>
      adapter.setAll(page.content, {
        ...s,
        totalElements: page.totalElements,
        page: page.page,
        size: page.size,
        loading: false,
      })),
    on(BugReportActions.loadManyFailure, (s, { error }) => ({
      ...s, loading: false, error,
    })),

    // На время загрузки детали предыдущий выбранный баг сбрасывается: иначе
    // страница деталей на секунду показала бы прошлый баг под новым id.
    on(BugReportActions.loadOne, (s) => ({ ...s, loading: true, error: null, selectedId: null })),
    on(BugReportActions.loadOneSuccess, (s, { bugReport }) =>
      adapter.upsertOne(bugReport, { ...s, loading: false, selectedId: bugReport.id })),
    on(BugReportActions.loadOneFailure, (s, { error }) => ({
      ...s, loading: false, error,
    })),

    on(BugReportActions.create, BugReportActions.update, BugReportActions.remove,
      (s) => ({ ...s, saving: true, error: null })),

    on(BugReportActions.createSuccess, (s, { bugReport }) =>
      adapter.upsertOne(bugReport, {
        ...s,
        saving: false,
        totalElements: s.entities[bugReport.id] ? s.totalElements : s.totalElements + 1,
      })),
    on(BugReportActions.updateSuccess, (s, { bugReport }) =>
      adapter.upsertOne(bugReport, { ...s, saving: false })),
    on(BugReportActions.removeSuccess, (s, { id }) =>
      adapter.removeOne(id, {
        ...s,
        saving: false,
        totalElements: s.entities[id] ? s.totalElements - 1 : s.totalElements,
      })),

    on(BugReportActions.createFailure, BugReportActions.updateFailure,
      BugReportActions.removeFailure,
      (s, { error }) => ({ ...s, saving: false, error })),
  ),
});

export const {
  selectAll: selectAllBugReports,
  selectEntities: selectBugReportEntities,
} = adapter.getSelectors(bugReportFeature.selectBugReportsState);
