import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { take } from 'rxjs';
import { FlatTreeControl } from '@angular/cdk/tree';
import { MatTreeFlatDataSource, MatTreeFlattener, MatTreeModule } from '@angular/material/tree';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { TestSuite } from '../../../core/models/test-suite.model';
import { ProjectContextStore } from '../../projects/project-shell/project-context.store';
import { CaseListComponent } from '../../test-cases/pages/case-list.component';
import { TestSuiteActions } from '../store/test-suite.actions';
import {
  SuiteNode,
  selectAllTestSuites,
  selectSuiteTree,
  selectTestSuitesLoading,
} from '../store/test-suite.selectors';
import {
  SuiteFormDialogComponent,
  SuiteFormDialogData,
} from './suite-form-dialog.component';
import { ConfirmService } from '../../../shared/confirm/confirm.service';
import { EmptyStateComponent } from '../../../shared/empty-state/empty-state.component';
import { ListSkeletonComponent } from '../../../shared/skeleton/list-skeleton.component';

interface FlatSuiteNode {
  suite: TestSuite;
  level: number;
  expandable: boolean;
}

/**
 * Дерево наборов проекта + панель кейсов выбранного набора.
 * Выбранный узел приходит из URL (`:suiteId`), поэтому deep link работает после F5.
 */
@Component({
  selector: 'app-suite-tree',
  standalone: true,
  imports: [
    MatTreeModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule,
    MatDialogModule, RouterLink, CaseListComponent, EmptyStateComponent, ListSkeletonComponent,
  ],
  template: `
    <div class="page-header">
      <h1 class="page-title">Test suites</h1>
      @if (canEdit()) {
        <button mat-flat-button color="primary" (click)="createRoot()">
          <mat-icon>add</mat-icon>
          New root suite
        </button>
      }
    </div>

    @if (!canWrite()) {
      <p class="notice">
        Project is <strong>ARCHIVED</strong> — suites are read-only.
      </p>
    }

    <div class="layout">
      <aside class="tree-panel">
        @if (loading()) {
          <app-list-skeleton [rows]="8" />
        }

        @if (!loading() && suites().length === 0) {
          <app-empty-state
            icon="account_tree"
            title="No test suites yet"
            hint="Create a root suite to group your test cases, then add child suites below it.">
            @if (canEdit()) {
              <button mat-stroked-button color="primary" (click)="createRoot()">
                <mat-icon>create_new_folder</mat-icon> New suite
              </button>
            }
          </app-empty-state>
        }

        <mat-tree [dataSource]="dataSource" [treeControl]="treeControl" class="tree">
          <mat-tree-node
            *matTreeNodeDef="let node"
            matTreeNodePadding
            [class.selected]="node.suite.id === selectedSuiteId()">
            <span class="toggle-placeholder"></span>
            <a class="node-label" [routerLink]="['/projects', projectId(), 'suites', node.suite.id]">
              {{ node.suite.name }}
            </a>
            @if (canEdit()) {
              <span class="node-actions">
                <button mat-icon-button title="Add child suite" (click)="createChild(node.suite)">
                  <mat-icon>add</mat-icon>
                </button>
                <button mat-icon-button title="Edit" (click)="edit(node.suite)">
                  <mat-icon>edit</mat-icon>
                </button>
                <button mat-icon-button title="Delete" (click)="remove(node.suite)">
                  <mat-icon>delete</mat-icon>
                </button>
              </span>
            }
          </mat-tree-node>

          <mat-tree-node
            *matTreeNodeDef="let node; when: hasChild"
            matTreeNodePadding
            [class.selected]="node.suite.id === selectedSuiteId()">
            <button mat-icon-button matTreeNodeToggle [attr.aria-label]="'Toggle ' + node.suite.name">
              <mat-icon>{{ treeControl.isExpanded(node) ? 'expand_more' : 'chevron_right' }}</mat-icon>
            </button>
            <a class="node-label" [routerLink]="['/projects', projectId(), 'suites', node.suite.id]">
              {{ node.suite.name }}
            </a>
            @if (canEdit()) {
              <span class="node-actions">
                <button mat-icon-button title="Add child suite" (click)="createChild(node.suite)">
                  <mat-icon>add</mat-icon>
                </button>
                <button mat-icon-button title="Edit" (click)="edit(node.suite)">
                  <mat-icon>edit</mat-icon>
                </button>
                <button mat-icon-button title="Delete" (click)="remove(node.suite)">
                  <mat-icon>delete</mat-icon>
                </button>
              </span>
            }
          </mat-tree-node>
        </mat-tree>
      </aside>

      <section class="cases-panel">
        @if (selectedSuiteId(); as suiteId) {
          <app-case-list [suiteId]="suiteId" />
        } @else {
          <p class="muted">Select a suite to see its test cases.</p>
        }
      </section>
    </div>
  `,
  styles: [`
    .notice {
      padding: 8px 12px;
      border-radius: 4px;
      background: rgba(255, 193, 7, 0.16);
    }

    .layout {
      display: flex;
      gap: 24px;
      align-items: flex-start;
    }

    .tree-panel {
      flex: 0 0 320px;
      border: 1px solid rgba(0, 0, 0, 0.12);
      border-radius: 4px;
      padding: 8px;
    }

    .cases-panel {
      flex: 1 1 auto;
      min-width: 0;
    }

    .tree {
      background: transparent;
    }

    .toggle-placeholder {
      display: inline-block;
      width: 40px;
    }

    .node-label {
      flex: 1 1 auto;
      text-decoration: none;
      color: inherit;
      padding: 4px 0;
    }

    .node-actions {
      display: none;
    }

    mat-tree-node.selected {
      background: rgba(63, 81, 181, 0.12);
    }

    mat-tree-node:hover .node-actions {
      display: inline-flex;
    }

    .empty {
      margin: 8px;
    }
  `],
})
export class SuiteTreeComponent implements OnInit {
  private readonly store = inject(Store);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly confirmService = inject(ConfirmService);
  private readonly actions$ = inject(Actions);
  private readonly destroyRef = inject(DestroyRef);
  private readonly context = inject(ProjectContextStore);

  readonly projectId = this.context.projectId;
  readonly canWrite = this.context.canWrite;
  readonly canEdit = computed(
    () => this.context.canManageRepository() && this.context.canWrite(),
  );

  private readonly treeNodes = toSignal(this.store.select(selectSuiteTree), {
    initialValue: [] as SuiteNode[],
  });
  private readonly allSuites = toSignal(this.store.select(selectAllTestSuites), {
    initialValue: [] as TestSuite[],
  });
  readonly loading = toSignal(this.store.select(selectTestSuitesLoading), {
    initialValue: false,
  });

  readonly selectedSuiteId = signal<string | null>(null);
  /** Плоский список для проверки пустоты панели. */
  readonly suites = this.allSuites;

  readonly treeControl = new FlatTreeControl<FlatSuiteNode>(
    node => node.level,
    node => node.expandable,
  );

  private readonly treeFlattener = new MatTreeFlattener<SuiteNode, FlatSuiteNode>(
    (node, level) => ({ suite: node.suite, level, expandable: node.children.length > 0 }),
    node => node.level,
    node => node.expandable,
    node => node.children,
  );

  readonly dataSource = new MatTreeFlatDataSource(this.treeControl, this.treeFlattener);

  readonly hasChild = (_: number, node: FlatSuiteNode): boolean => node.expandable;

  constructor() {
    // Данные дерева + раскрытие предков выбранного набора (deep link после F5).
    effect(() => {
      this.dataSource.data = this.treeNodes();
      const selected = this.selectedSuiteId();
      if (!selected) return;

      const byId = new Map(this.allSuites().map(s => [s.id, s]));
      const flatById = new Map(
        (this.treeControl.dataNodes ?? []).map(n => [n.suite.id, n]),
      );

      let cursor = byId.get(selected)?.parentSuiteId ?? null;
      while (cursor) {
        const node = flatById.get(cursor);
        if (node) this.treeControl.expand(node);
        cursor = byId.get(cursor)?.parentSuiteId ?? null;
      }
    });
  }

  ngOnInit(): void {
    const projectId = this.context.projectId();
    if (projectId) {
      this.load(projectId);
    }

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        this.selectedSuiteId.set(params.get('suiteId'));
      });
  }

  createRoot(): void {
    this.openDialog({ projectId: this.requireProjectId(), suites: this.allSuites() });
  }

  createChild(parent: TestSuite): void {
    this.openDialog({
      projectId: this.requireProjectId(),
      suites: this.allSuites(),
      parentSuiteId: parent.id,
    });
  }

  edit(suite: TestSuite): void {
    this.openDialog({
      projectId: this.requireProjectId(),
      suites: this.allSuites(),
      suite,
    });
  }

  remove(suite: TestSuite): void {
    const projectId = this.requireProjectId();
    const subtreeIds = this.subtreeIds(suite.id);
    const nestedCount = subtreeIds.length - 1;

    const message = nestedCount > 0
      ? `Delete suite "${suite.name}"? ${nestedCount} nested suite(s) and all their test cases will be permanently deleted.`
      : `Delete suite "${suite.name}" and all its test cases?`;

    this.confirmService
      .confirm({
        title: 'Delete suite',
        message,
        confirmLabel: 'Delete',
        danger: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((accepted) => {
        if (!accepted) return;

        this.actions$
          .pipe(
            ofType(TestSuiteActions.removeSuccess, TestSuiteActions.removeFailure),
            take(1),
            takeUntilDestroyed(this.destroyRef),
          )
          .subscribe(action => {
            if (action.type !== TestSuiteActions.removeSuccess.type) return;
            const selected = this.selectedSuiteId();
            if (selected && subtreeIds.includes(selected)) {
              void this.router.navigate(['/projects', projectId, 'suites']);
            }
          });

        this.store.dispatch(TestSuiteActions.remove({ id: suite.id }));
      });
  }

  private load(projectId: string): void {
    // Дерево грузится одним запросом — до пагинации дерева (Б-12).
    this.store.dispatch(TestSuiteActions.loadMany({ projectId, size: 200 }));
  }

  private requireProjectId(): string {
    const projectId = this.context.projectId();
    if (!projectId) throw new Error('Project context is not loaded');
    return projectId;
  }

  private openDialog(data: SuiteFormDialogData): void {
    this.dialog
      .open<SuiteFormDialogComponent, SuiteFormDialogData, boolean>(
        SuiteFormDialogComponent,
        { width: '520px', maxWidth: '90vw', data },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(changed => {
        if (changed) {
          this.load(data.projectId);
        }
      });
  }

  private subtreeIds(suiteId: string): string[] {
    const childrenByParent = new Map<string, string[]>();
    for (const s of this.allSuites()) {
      if (!s.parentSuiteId) continue;
      const list = childrenByParent.get(s.parentSuiteId) ?? [];
      list.push(s.id);
      childrenByParent.set(s.parentSuiteId, list);
    }

    const result: string[] = [];
    const stack = [suiteId];
    while (stack.length) {
      const current = stack.pop()!;
      result.push(current);
      stack.push(...(childrenByParent.get(current) ?? []));
    }
    return result;
  }
}
