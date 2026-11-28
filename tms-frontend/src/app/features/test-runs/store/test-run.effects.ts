import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, map, of, switchMap, concatMap } from 'rxjs';
import { TestRunActions } from './test-run.actions';
import {TestRunService} from '../../../core/api/test-run.service';

const toError = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

@Injectable()
export class TestRunEffects {
  private readonly actions$ = inject(Actions);
  private readonly service = inject(TestRunService);

  loadMany$ = createEffect(() => this.actions$.pipe(
    ofType(TestRunActions.loadMany),
    switchMap(({ projectId, status, page, size, sort }) =>
      this.service.list({ projectId, status, page, size, sort }).pipe(
        map(page => TestRunActions.loadManySuccess({ page })),
        catchError(e => of(TestRunActions.loadManyFailure({ error: toError(e) }))),
      )),
  ));

  loadOne$ = createEffect(() => this.actions$.pipe(
    ofType(TestRunActions.loadOne),
    switchMap(({ id }) =>
      this.service.getById(id).pipe(
        map(run => TestRunActions.loadOneSuccess({ run })),
        catchError(e => of(TestRunActions.loadOneFailure({ error: toError(e) }))),
      )),
  ));

  // Мутации — concatMap, чтобы быстрые клики не гонялись.
  create$ = createEffect(() => this.actions$.pipe(
    ofType(TestRunActions.create),
    concatMap(({ projectId, request }) =>
      this.service.create(projectId, request).pipe(
        map(run => TestRunActions.createSuccess({ run })),
        catchError(e => of(TestRunActions.createFailure({ error: toError(e) }))),
      )),
  ));

  update$ = createEffect(() => this.actions$.pipe(
    ofType(TestRunActions.update),
    concatMap(({ id, request }) =>
      this.service.update(id, request).pipe(
        map(run => TestRunActions.updateSuccess({ run })),
        catchError(e => of(TestRunActions.updateFailure({ error: toError(e) }))),
      )),
  ));

  start$ = createEffect(() => this.actions$.pipe(
    ofType(TestRunActions.start),
    concatMap(({ id }) =>
      this.service.start(id).pipe(
        map(run => TestRunActions.startSuccess({ run })),
        catchError(e => of(TestRunActions.startFailure({ error: toError(e) }))),
      )),
  ));

  complete$ = createEffect(() => this.actions$.pipe(
    ofType(TestRunActions.complete),
    concatMap(({ id }) =>
      this.service.complete(id).pipe(
        map(run => TestRunActions.completeSuccess({ run })),
        catchError(e => of(TestRunActions.completeFailure({ error: toError(e) }))),
      )),
  ));

  abort$ = createEffect(() => this.actions$.pipe(
    ofType(TestRunActions.abort),
    concatMap(({ id }) =>
      this.service.abort(id).pipe(
        map(run => TestRunActions.abortSuccess({ run })),
        catchError(e => of(TestRunActions.abortFailure({ error: toError(e) }))),
      )),
  ));

  delete$ = createEffect(() => this.actions$.pipe(
    ofType(TestRunActions.delete),
    concatMap(({ id }) =>
      this.service.delete(id).pipe(
        map(() => TestRunActions.deleteSuccess({ id })),
        catchError(e => of(TestRunActions.deleteFailure({ error: toError(e) }))),
      )),
  ));
}
