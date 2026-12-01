import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SpringPage } from '../models/page.model';
import {
  ChangePasswordRequest, User, UserCreateRequest, UserUpdateRequest,
} from '../models/user.model';
import { toHttpParams } from './http-params.util';

export interface UserListQuery {
  page?: number;
  size?: number;
  sort?: string;
}

/**
 * `/users` отдаёт сырой Spring `Page<T>` (number-стиль) — гэп Б-9.
 * Фильтров (`search`/`role`/`active`) на сервере нет — гэп Б-2.
 */
@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/repository/users`;

  list(query: UserListQuery = {}): Observable<SpringPage<User>> {
    return this.http.get<SpringPage<User>>(this.base, { params: toHttpParams(query) });
  }

  getById(id: string): Observable<User> {
    return this.http.get<User>(`${this.base}/${id}`);
  }

  create(body: UserCreateRequest): Observable<User> {
    return this.http.post<User>(this.base, body);
  }

  update(id: string, body: UserUpdateRequest): Observable<User> {
    return this.http.put<User>(`${this.base}/${id}`, body);
  }

  changePassword(id: string, body: ChangePasswordRequest): Observable<void> {
    return this.http.patch<void>(`${this.base}/${id}/password`, body);
  }

  /** `DELETE /users/{id}` — деактивация (`active = false`), не удаление строки. */
  deactivate(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
