import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PageResponse } from '../models/page-response.model';
import {
  ProjectMember, ProjectMemberCreateInput, ProjectMemberUpdateRequest,
} from '../models/project-member.model';
import { toHttpParams } from './http-params.util';

export interface ProjectMemberListQuery {
  projectId?: string;
  userId?: string;
  page?: number;
  size?: number;
  sort?: string;
}

/** `/project-members` отдаёт `PageResponse` (page-стиль). Ключ сущности составной. */
@Injectable({ providedIn: 'root' })
export class ProjectMemberService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/repository/project-members`;

  list(query: ProjectMemberListQuery = {}): Observable<PageResponse<ProjectMember>> {
    return this.http.get<PageResponse<ProjectMember>>(this.base, {
      params: toHttpParams(query),
    });
  }

  get(projectId: string, userId: string): Observable<ProjectMember> {
    return this.http.get<ProjectMember>(`${this.base}/${projectId}/${userId}`);
  }

  /** `projectId` — из контекста маршрута, подставляется здесь, а не в форме. */
  create(projectId: string, input: ProjectMemberCreateInput): Observable<ProjectMember> {
    return this.http.post<ProjectMember>(this.base, { ...input, projectId });
  }

  updateRole(
    projectId: string,
    userId: string,
    body: ProjectMemberUpdateRequest,
  ): Observable<ProjectMember> {
    return this.http.put<ProjectMember>(`${this.base}/${projectId}/${userId}`, body);
  }

  remove(projectId: string, userId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${projectId}/${userId}`);
  }
}
