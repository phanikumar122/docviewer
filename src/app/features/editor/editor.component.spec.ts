import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorComponent } from './editor.component';
import { routes } from '../../app.routes';
import { LibraryService } from '../../core/services/library.service';
import { ToastService } from '../../core/services/toast.service';
import type { DocFile } from '../../core/models';

vi.mock('mammoth', () => ({ convertToHtml: vi.fn().mockResolvedValue({ value: '<p>Original Word content</p>' }) }));

@Component({ template: 'Files' })
class FilesStub {}

describe('editor persistence', () => {
  const files = signal<DocFile[]>([]);
  const loaded = signal(true);
  const toast = { error: vi.fn(), info: vi.fn(), success: vi.fn() };
  const library = {
    loaded, fileById: (id: string) => files().find((f) => f.id === id),
    getBlob: vi.fn(), getDraft: vi.fn(), saveDraft: vi.fn(), deleteDraft: vi.fn(), updateContent: vi.fn(), markOpened: vi.fn(),
  };
  const doc = (id: string, kind: DocFile['kind'] = 'text') => ({ id, name: `${id}.${kind === 'word' ? 'docx' : 'txt'}`, kind, mime: 'text/plain' }) as DocFile;

  beforeEach(() => {
    vi.clearAllMocks();
    files.set([doc('a'), doc('b'), doc('word', 'word')]);
    loaded.set(true);
    library.getBlob.mockResolvedValue({ text: async () => 'Original text', arrayBuffer: async () => new ArrayBuffer(0) });
    library.getDraft.mockResolvedValue(undefined);
    library.saveDraft.mockResolvedValue(undefined);
    library.deleteDraft.mockResolvedValue(undefined);
    library.updateContent.mockResolvedValue(undefined);
    TestBed.configureTestingModule({ providers: [
      provideRouter([
        ...routes[1].children!.filter((r) => r.path === 'editor' || r.path === 'editor/:id'),
        { path: 'files', component: FilesStub },
      ], withComponentInputBinding()),
      { provide: LibraryService, useValue: library }, { provide: ToastService, useValue: toast },
    ] });
  });

  async function open(url = '/editor/a') {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, EditorComponent);
    await harness.fixture.whenStable();
    harness.detectChanges();
    return harness;
  }

  it('persists a last keystroke when navigation precedes the debounce', async () => {
    const harness = await open();
    const area = harness.routeNativeElement!.querySelector('textarea')!;
    area.value = 'Last keystroke';
    area.dispatchEvent(new Event('input'));
    await harness.navigateByUrl('/files');
    expect(library.updateContent).toHaveBeenCalledWith('a', expect.any(Blob));
    expect(await library.updateContent.mock.calls[0][1].text()).toBe('Last keystroke');
  });

  it('restores and sanitizes a saved rich draft instead of importing Word again', async () => {
    library.getDraft.mockResolvedValue({ content: '<p>Recovered draft</p><img src=x onerror="alert(1)"><script>alert(1)</script>', updatedAt: 1 });
    const harness = await open('/editor/word');
    const rich = harness.routeNativeElement!.querySelector('[contenteditable]')!;
    expect(rich.innerHTML).toContain('Recovered draft');
    expect(rich.innerHTML).not.toContain('onerror');
    expect(rich.innerHTML).not.toContain('<script');
  });

  it('waits for library initialization before treating a source as missing', async () => {
    loaded.set(false);
    files.set([]);
    const harness = await open();
    files.set([doc('a')]);
    loaded.set(true);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('textarea')?.value).toBe('Original text');
  });

  it('keeps the editor open and reports a failed save without a success toast', async () => {
    library.updateContent.mockRejectedValue(new Error('Storage is full'));
    const harness = await open();
    const area = harness.routeNativeElement!.querySelector('textarea')!;
    area.value = 'Keep me';
    area.dispatchEvent(new Event('input'));
    await harness.navigateByUrl('/files');
    expect(harness.routeNativeElement!.querySelector('textarea')?.value).toBe('Keep me');
    expect(toast.error).toHaveBeenCalledWith('Could not save changes', expect.stringContaining('Storage is full'));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('ignores a slow previous document load after changing routes', async () => {
    let finish!: (blob: { text: () => Promise<string> }) => void;
    library.getBlob.mockImplementation((id: string) => id === 'a'
      ? new Promise((resolve) => { finish = resolve; })
      : Promise.resolve({ text: async () => 'Current document' }));
    const harness = await open();
    await harness.navigateByUrl('/editor/b');
    finish({ text: async () => 'Stale document' });
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('textarea')?.value).toBe('Current document');
  });

  it('keeps separate new drafts recoverable by URL', async () => {
    const drafts = new Map<string, { content: string; updatedAt: number; name: string }>();
    library.getDraft.mockImplementation(async (key: string) => drafts.get(key));
    library.saveDraft.mockImplementation(async (key: string, content: string, _format: string, name: string) => {
      drafts.set(key, { content, updatedAt: Date.now(), name });
    });
    const harness = await open('/editor');
    const router = TestBed.inject(Router);
    const firstUrl = router.url;
    const rich = harness.routeNativeElement!.querySelector('[contenteditable]')!;
    rich.innerHTML = '<p>First draft</p>';
    rich.dispatchEvent(new Event('input'));
    await harness.navigateByUrl('/files');
    await harness.navigateByUrl('/editor');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(router.url).not.toBe(firstUrl);
    expect(harness.routeNativeElement!.textContent).not.toContain('First draft');
    await harness.navigateByUrl(firstUrl);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('[contenteditable]')!.textContent).toBe('First draft');
  });

  it('finishes a newer edit made while an earlier write is in progress', async () => {
    let finish!: () => void;
    library.updateContent.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    const harness = await open();
    const area = harness.routeNativeElement!.querySelector('textarea')!;
    area.value = 'First edit';
    area.dispatchEvent(new Event('input'));
    const editor = harness.routeDebugElement!.componentInstance as EditorComponent;
    const saving = editor.flushPendingSave();
    area.value = 'Latest edit';
    area.dispatchEvent(new Event('input'));
    const navigating = harness.navigateByUrl('/files');
    finish();
    await saving;
    await navigating;
    expect(library.updateContent).toHaveBeenCalledTimes(2);
    expect(await library.updateContent.mock.calls[1][1].text()).toBe('Latest edit');
  });

  it('saves before changing document IDs on the reused editor route', async () => {
    const harness = await open();
    const area = harness.routeNativeElement!.querySelector('textarea')!;
    area.value = 'Saved to the previous file';
    area.dispatchEvent(new Event('input'));
    await harness.navigateByUrl('/editor/b');
    await harness.fixture.whenStable();
    expect(library.updateContent).toHaveBeenCalledWith('a', expect.any(Blob));
    expect(await library.updateContent.mock.calls[0][1].text()).toBe('Saved to the previous file');
  });

  it('persists a rich draft title changed after its content was saved', async () => {
    const harness = await open('/editor?draft=title');
    const rich = harness.routeNativeElement!.querySelector('[contenteditable]')!;
    rich.innerHTML = '<p>Draft body</p>';
    rich.dispatchEvent(new Event('input'));
    const editor = harness.routeDebugElement!.componentInstance as EditorComponent;
    await editor.flushPendingSave();
    const name = harness.routeNativeElement!.querySelector('input[aria-label="Document name"]') as HTMLInputElement;
    name.value = 'Recovered title';
    name.dispatchEvent(new Event('input'));
    await harness.navigateByUrl('/files');
    expect(library.saveDraft).toHaveBeenLastCalledWith('new_title', '<p>Draft body</p>', 'html', 'Recovered title');
  });

  it('recovers the legacy shared new-document draft once without reusing it for another document', async () => {
    let legacy: { content: string; updatedAt: number } | undefined = { content: '<p>Legacy draft</p>', updatedAt: 1 };
    library.getDraft.mockImplementation(async (key: string) => key === 'new' ? legacy : undefined);
    library.deleteDraft.mockImplementation(async () => { legacy = undefined; });
    const harness = await open('/editor?draft=recovered');
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(harness.routeNativeElement!.querySelector('[contenteditable]')?.textContent).toBe('Legacy draft');
    });
    expect(library.saveDraft).toHaveBeenCalledWith('new_recovered', '<p>Legacy draft</p>', 'html', undefined);
    expect(library.deleteDraft).toHaveBeenCalledWith('new');
    expect(library.saveDraft.mock.invocationCallOrder[0]).toBeLessThan(library.deleteDraft.mock.invocationCallOrder[0]);
    await harness.navigateByUrl('/editor?draft=another');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('[contenteditable]')!.textContent).not.toContain('Legacy draft');
  });
});
