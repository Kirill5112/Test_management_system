import { createEntityAdapter, EntityState } from '@ngrx/entity';
import { createFeature, createReducer, on } from '@ngrx/store';
import { ProjectMember } from '../../../core/models/project-member.model';
import { ProjectMemberActions } from './project-member.actions';

/**
 * Ключ составной (`projectId + userId`), поэтому используем `selectId`.
 */
export const pmAdapter = createEntityAdapter<ProjectMember>({
  selectId: (m) => `${m.projectId}:${m.userId}`,
});

export interface ProjectMemberState extends EntityState<ProjectMember> {
  totalElements: number;
  page: number;
  size: number;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: ProjectMemberState = pmAdapter.getInitialState({
  totalElements: 0,
  page: 0,
  size: 20,
  loading: false,
  saving: false,
  error: null,
});

export const projectMemberFeature = createFeature({
  name: 'projectMembers',
  reducer: createReducer(
    initialState,

    on(ProjectMemberActions.loadMany, (s, { page, size }) => ({
      ...s, loading: true, error: null, page, size,
    })),
    on(ProjectMemberActions.loadManySuccess, (s, { page }) =>
      pmAdapter.setAll(page.content, {
        ...s,
        totalElements: page.totalElements,
        page: page.page,
        size: page.size,
        loading: false,
      })),
    on(ProjectMemberActions.loadManyFailure, (s, { error }) => ({ ...s, loading: false, error })),

    on(ProjectMemberActions.create, ProjectMemberActions.updateRole, ProjectMemberActions.remove,
      (s) => ({ ...s, saving: true, error: null })),

    on(ProjectMemberActions.createSuccess, (s, { member }) =>
      pmAdapter.upsertOne(member, { ...s, saving: false })),
    on(ProjectMemberActions.updateRoleSuccess, (s, { member }) =>
      pmAdapter.upsertOne(member, { ...s, saving: false })),
    on(ProjectMemberActions.removeSuccess, (s, { projectId, userId }) =>
      pmAdapter.removeOne(`${projectId}:${userId}`, { ...s, saving: false })),

    on(ProjectMemberActions.createFailure, ProjectMemberActions.updateRoleFailure,
      ProjectMemberActions.removeFailure,
      (s, { error }) => ({ ...s, saving: false, error })),
  ),
});

export const {
  selectAll: selectAllProjectMembers,
  selectEntities: selectProjectMemberEntities,
  selectTotal: selectProjectMembersTotal,
} = pmAdapter.getSelectors(projectMemberFeature.selectProjectMembersState);

export const selectProjectMembersLoading = projectMemberFeature.selectLoading;
export const selectProjectMembersSaving = projectMemberFeature.selectSaving;
export const selectProjectMembersError = projectMemberFeature.selectError;
export const selectProjectMembersPage = projectMemberFeature.selectPage;
export const selectProjectMembersSize = projectMemberFeature.selectSize;
