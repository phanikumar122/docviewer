import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FilesComponent } from './files.component';
import { LibraryService } from '../../core/services/library.service';
import { UploadService } from '../../core/services/upload.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { FilePickerService } from '../../core/services/file-picker.service';
import { ToastService } from '../../core/services/toast.service';
import type { DocFile, DocFolder } from '../../core/models';

describe('file destinations and open activity', () => {
  const folders = signal<DocFolder[]>([]);
  const records = signal<DocFile[]>([]);
  const library = { folders, loaded: signal(true), move: vi.fn(), markOpened: vi.fn(), folderPath: (id: string) => {
    const folder = folders().find((f) => f.id === id)!;
    return folder.parentId ? [folders().find((f) => f.id === folder.parentId)!, folder] : [folder];
  }, filesInFolder: (id: string | null | undefined) => records().filter((f) => f.folderId === id), childFolders: () => [] };
  const toast = { error: vi.fn(), info: vi.fn() };
  const router = { navigate: vi.fn() };
  const folder = (id: string, name: string, parentId: string | null = null) => ({ id, name, parentId }) as DocFolder;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    records.set([]);
    folders.set([folder('one', 'Projects'), folder('two', 'Archive'), folder('three', 'Projects', 'two')]);
    TestBed.configureTestingModule({ providers: [
      { provide: LibraryService, useValue: library }, { provide: ToastService, useValue: toast },
      { provide: UploadService, useValue: {} }, { provide: ConfirmService, useValue: {} },
      { provide: FilePickerService, useValue: {} }, { provide: Router, useValue: router },
    ] }).overrideComponent(FilesComponent, { set: { template: '' } });
  });

  function component() {
    const ref = TestBed.createComponent(FilesComponent);
    const instance = ref.componentInstance as unknown as {
      selectedIds: ReturnType<typeof signal<Set<string>>>;
      files: () => DocFile[];
      moveSelected(): Promise<void>;
      open(file: DocFile): void;
    };
    return { fixture: ref, instance };
  }

  it('shows root files when the route binding supplies an undefined folder ID', () => {
    const rootFile = { id: 'root', folderId: null, trashed: false } as DocFile;
    records.set([rootFile]);
    const { fixture, instance } = component();
    fixture.componentRef.setInput('folderId', undefined);
    fixture.detectChanges();
    expect(instance.files()).toEqual([rootFile]);
  });

  it('rejects a misspelled folder without moving files or clearing selection', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue('Projecst');
    const { instance: files } = component();
    files.selectedIds.set(new Set(['file']));
    await files.moveSelected();
    expect(library.move).not.toHaveBeenCalled();
    expect(files.selectedIds().has('file')).toBe(true);
    expect(toast.error).toHaveBeenCalledWith('Folder not found', expect.any(String));
  });

  it('rejects an ambiguous name and accepts its full folder path', async () => {
    const prompt = vi.spyOn(window, 'prompt').mockReturnValueOnce('Projects').mockReturnValueOnce('Archive/Projects');
    const { instance: files } = component();
    files.selectedIds.set(new Set(['file']));
    await files.moveSelected();
    expect(library.move).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Ambiguous folder', expect.any(String));
    await files.moveSelected();
    expect(library.move).toHaveBeenCalledWith(['file'], 'three');
    expect(prompt).toHaveBeenCalledTimes(2);
  });

  it('lets the viewer own its open event', () => {
    component().instance.open({ id: 'pdf', kind: 'pdf' } as DocFile);
    expect(router.navigate).toHaveBeenCalledWith(['/viewer', 'pdf']);
    expect(library.markOpened).not.toHaveBeenCalled();
  });
});
