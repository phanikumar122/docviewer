import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { gsap } from 'gsap';
import { IconComponent, type IconName } from '../../shared/components/icon.component';
import { UploadService } from '../../core/services/upload.service';
import { CATEGORY_LABELS, TOOLS, type ToolCategory } from '../pdf-tools/tools.catalog';

interface Feature { icon: IconName; title: string; body: string; }

@Component({
  selector: 'app-landing', changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent], templateUrl: './landing.component.html', styleUrl: './landing.component.css',
  host: { class: 'block min-h-dvh bg-bg text-fg' },
})
export class LandingComponent {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly upload = inject(UploadService);
  private readonly router = inject(Router);
  private motionContext?: gsap.Context;
  private workflowTimeline?: gsap.core.Timeline;
  protected readonly mobileOpen = signal(false);
  protected readonly year = new Date().getFullYear();
  protected readonly importState = signal<'idle' | 'importing' | 'success' | 'error'>('idle');
  protected readonly importMessage = signal('');
  protected readonly dragging = signal(false);
  protected readonly activeCategory = signal<ToolCategory>('convert');
  protected readonly workflowStep = signal(0);
  protected readonly categories = (Object.keys(CATEGORY_LABELS) as ToolCategory[]).map((id) => ({ id, label: CATEGORY_LABELS[id] }));
  protected readonly visibleTools = computed(() => TOOLS.filter((tool) => tool.category === this.activeCategory() && tool.implemented).slice(0, 5));
  protected readonly formats = ['PDF', 'Word', 'Excel', 'PowerPoint', 'Images', 'Markdown', 'CSV', 'JSON', 'Text'];
  protected readonly workflow = [
    { title: 'Bring a file in', body: 'Choose a document from your device and keep it in your browser library.', icon: 'upload' as IconName },
    { title: 'Make your changes', body: 'Open, organize, annotate or convert with the tools you need.', icon: 'square-pen' as IconName },
    { title: 'Keep the result', body: 'Save it to your local library or download a copy when you are ready.', icon: 'download' as IconName },
  ];
  protected readonly features: Feature[] = [
    { icon: 'files', title: 'A useful library', body: 'Find recent and starred documents, organize folders and pick up where you left off.' },
    { icon: 'book-open', title: 'Read and work in one place', body: 'Open PDFs, Office files, images, markdown and structured text in the workspace.' },
    { icon: 'wrench', title: 'Tools for real document tasks', body: 'Merge, split, rotate, annotate, convert and more through focused workflows.' },
  ];

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      this.motionContext = gsap.context(() => {
        gsap.timeline().from('.hero-reveal', { y: 18, opacity: 0, duration: 0.58, ease: 'power2.out', stagger: 0.09, clearProps: 'all' });
        this.workflowTimeline = gsap.timeline({ paused: true }).fromTo('.workflow-document',
          { y: 12, scale: 0.97, opacity: 0.78 },
          { y: 0, scale: 1, opacity: 1, duration: 0.32, ease: 'power2.out', immediateRender: false },
        );
      }, this.host.nativeElement);
    });
    destroyRef.onDestroy(() => this.motionContext?.revert());
  }

  protected toggleMobile(): void { this.mobileOpen.update((value) => !value); }
  protected closeMobile(): void { this.mobileOpen.set(false); }
  protected onFileInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) void this.importFiles(Array.from(input.files));
    input.value = '';
  }
  protected onDragOver(event: DragEvent): void { event.preventDefault(); this.dragging.set(true); }
  protected onDragLeave(event: DragEvent): void { event.preventDefault(); this.dragging.set(false); }
  protected onDrop(event: DragEvent): void {
    event.preventDefault(); this.dragging.set(false);
    const files = event.dataTransfer?.files;
    if (files?.length) void this.importFiles(Array.from(files));
  }
  protected nextWorkflowStep(): void { this.workflowStep.update((step) => (step + 1) % this.workflow.length); this.animateWorkflow(); }
  protected replayWorkflow(): void { this.workflowStep.set(0); this.animateWorkflow(); }
  private animateWorkflow(): void {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) this.workflowTimeline?.restart();
  }
  private async importFiles(files: File[]): Promise<void> {
    if (!files.length) return;
    this.importState.set('importing');
    this.importMessage.set(`Adding ${files.length} file${files.length === 1 ? '' : 's'} to your local library…`);
    try {
      const imported = await this.upload.importAll(files, null);
      const failed = this.upload.items().find((item) => item.error)?.error;
      if (!imported.length) {
        this.importState.set('error');
        this.importMessage.set(failed ?? 'The selected files could not be added. Please try again.');
        return;
      }
      this.importState.set(failed ? 'error' : 'success');
      this.importMessage.set(failed ? `Added ${imported.length} file${imported.length === 1 ? '' : 's'}; one or more files could not be imported. ${failed}` : `Added ${imported.length} file${imported.length === 1 ? '' : 's'} to your local library. Opening your workspace…`);
      await new Promise((resolve) => setTimeout(resolve, 650));
      await this.router.navigate(['/files']);
    } catch (error) {
      this.importState.set('error');
      this.importMessage.set(error instanceof Error ? error.message : 'The selected files could not be added. Please try again.');
    }
  }
}