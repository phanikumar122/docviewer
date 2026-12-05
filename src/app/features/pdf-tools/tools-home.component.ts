import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeaderComponent } from '../../shared/components/page-header.component';
import { IconComponent } from '../../shared/components/icon.component';
import { CATEGORY_LABELS, TOOLS, type ToolCategory, type ToolDef } from './tools.catalog';

@Component({
  selector: 'app-tools-home', changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, PageHeaderComponent, IconComponent],
  template: `
    <div class="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <app-page-header title="PDF Tools" subtitle="Find a focused tool for the task at hand. Optional local-engine requirements are shown before you start." icon="wrench" />
      <section class="tool-controls mb-6" aria-label="Find and filter tools">
        <label class="tool-search"><app-icon name="search" [size]="17" /><input aria-label="Search tools" type="search" placeholder="Search tools…" [value]="query()" (input)="query.set($any($event.target).value)" /></label>
        <div class="tool-tabs" aria-label="Filter tool category">
          <button type="button" [attr.aria-pressed]="selectedCategory() === 'all'" [class.selected]="selectedCategory() === 'all'" (click)="selectedCategory.set('all')">All tools</button>
          @for (category of categories; track category.id) {
            <button type="button" [attr.aria-pressed]="selectedCategory() === category.id" [class.selected]="selectedCategory() === category.id" (click)="selectedCategory.set(category.id)">{{ category.label }}</button>
          }
        </div>
      </section>
      @for (group of groups(); track group.id) {
        @if (group.tools.length) {
          <section class="mb-8">
            <h2 class="mb-3 text-sm font-semibold uppercase tracking-wider text-subtle">{{ group.label }}</h2>
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              @for (tool of group.tools; track tool.id) {
                @if (tool.implemented) {
                  <a [routerLink]="tool.route" class="tool-card group card flex items-start gap-3 p-4 transition-all hover:-translate-y-0.5">
                    <div class="grid size-10 shrink-0 place-items-center rounded-[--radius-md] text-accent-soft-fg" style="background: var(--accent-soft)"><app-icon [name]="tool.icon" [size]="20" /></div>
                    <div class="min-w-0 flex-1"><div class="flex items-center gap-1.5 font-medium">{{ tool.title }}<app-icon name="arrow-right" [size]="15" class="translate-x-0 text-subtle opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" /></div><p class="mt-0.5 text-sm text-muted">{{ tool.description }}</p>@if (tool.note) { <span class="chip mt-2 inline-flex text-[10px]">Optional local engine</span> }</div>
                  </a>
                } @else {
                  <div class="card flex items-start gap-3 p-4 opacity-70" [title]="tool.note"><div class="grid size-10 shrink-0 place-items-center rounded-[--radius-md] bg-surface-2 text-subtle"><app-icon [name]="tool.icon" [size]="20" /></div><div class="min-w-0"><div class="flex items-center gap-2 font-medium">{{ tool.title }}<span class="chip text-[10px]">Not available yet</span></div><p class="mt-0.5 text-sm text-muted">{{ tool.description }}</p></div></div>
                }
              }
            </div>
          </section>
        }
      }
      @if (!hasResults()) { <p class="rounded-[--radius-md] border border-line bg-surface p-6 text-sm text-muted" role="status">No tools match your search. Try another name or category.</p> }
    </div>
  `,
  styles: `
    .tool-controls { display: grid; gap: .8rem; }
    .tool-search { display: flex; height: 2.7rem; align-items: center; gap: .6rem; border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--surface); padding: 0 .8rem; color: var(--fg-subtle); }
    .tool-search:focus-within { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
    .tool-search input { width: 100%; min-width: 0; background: transparent; color: var(--fg); outline: none; }
    .tool-tabs { display: flex; flex-wrap: wrap; gap: .4rem; }
    .tool-tabs button { min-height: 2.25rem; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); padding: .4rem .8rem; color: var(--fg-muted); font-size: .82rem; }
    .tool-tabs button.selected { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-soft-fg); font-weight: 650; }
    .tool-card:hover { border-color: color-mix(in oklab, var(--accent) 40%, var(--line)); box-shadow: var(--shadow-card); }
    @media (min-width: 768px) { .tool-controls { grid-template-columns: minmax(14rem, 20rem) 1fr; align-items: center; } }
  `,
})
export class ToolsHomeComponent {
  protected readonly query = signal('');
  protected readonly selectedCategory = signal<'all' | ToolCategory>('all');
  protected readonly categories = (Object.keys(CATEGORY_LABELS) as ToolCategory[]).map((id) => ({ id, label: CATEGORY_LABELS[id] }));
  protected readonly groups = computed(() => {
    const q = this.query().trim().toLocaleLowerCase();
    return this.categories
      .filter((category) => this.selectedCategory() === 'all' || category.id === this.selectedCategory())
      .map((category) => ({
        ...category,
        tools: TOOLS.filter((tool: ToolDef) => tool.category === category.id && (!q || `${tool.title} ${tool.description}`.toLocaleLowerCase().includes(q))),
      }));
  });
  protected readonly hasResults = computed(() => this.groups().some((group) => group.tools.length > 0));
}