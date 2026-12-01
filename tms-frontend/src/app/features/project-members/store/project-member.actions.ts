import { createActionGroup, props } from '@ngrx/store';
import { PageResponse } from '../../../core/models/page-response.model';
import { ProjectMember, ProjectMemberCreateInput, ProjectMemberUpdateRequest } from '../../../core/models/project-member.model';

export const ProjectMemberActions = createActionGroup({
  source: 'ProjectMember',
  events: {
    'Load Many': props<{ projectId: string; page: number; size: number; sort?: string }>(),
    'Load Many Success': props<{ page: PageResponse<ProjectMember> }>(),
    'Load Many Failure': props<{ error: string }>(),

    'Create': props<{ projectId: string; request: ProjectMemberCreateInput }>(),
    'Create Success': props<{ member: ProjectMember }>(),
    'Create Failure': props<{ error: string }>(),

    'Update Role': props<{ projectId: string; userId: string; request: ProjectMemberUpdateRequest }>(),
    'Update Role Success': props<{ member: ProjectMember }>(),
    'Update Role Failure': props<{ error: string }>(),

    'Remove': props<{ projectId: string; userId: string }>(),
    'Remove Success': props<{ projectId: string; userId: string }>(),
    'Remove Failure': props<{ error: string }>(),
  },
});
