import { Routes } from '@angular/router';
import { provideState } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { projectMemberFeature } from './store/project-member.reducer';
import { projectMemberEffects } from './store/project-member.effects';

/**
 * Подмаршрут `/members` проекта. Монтируется в `projects.routes.ts` как child
 * у `:projectId`.
 */
export const PROJECT_MEMBERS_ROUTES: Routes = [
  {
    path: '',
    title: 'Members',
    providers: [
      provideState({ name: projectMemberFeature.name, reducer: projectMemberFeature.reducer }),
      provideEffects(projectMemberEffects),
    ],
    loadComponent: () =>
      import('./pages/project-members.component').then(m => m.ProjectMembersComponent),
  },
];
