import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PdfSourceComponent } from './pdf-source.component';
import { LibraryService, MAX_FILE_SIZE } from '../../core/services/library.service';
import { FilePickerService } from '../../core/services/file-picker.service';
import { ToastService } from '../../core/services/toast.service';

describe('processing source memory limits', () => {
  const toast = { error: vi.fn() };
  const picker = { pick: vi.fn() };
  const library = { getArrayBuffer: vi.fn(), getBlob: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({ providers: [
      { provide: ToastService, useValue: toast },
      { provide: FilePickerService, useValue: picker },
      { provide: LibraryService, useValue: library },
    ] }).overrideComponent(PdfSourceComponent, { set: { template: '' } });
  });

  function file(name: string, size: number) {
    return { name, type: 'application/pdf', size, arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(1)) } as unknown as File;
  }

  it('rejects oversized files before allocating their bytes', async () => {
    const component = TestBed.createComponent(PdfSourceComponent).componentInstance;
    const oversized = file('large.pdf', MAX_FILE_SIZE + 1);
    await component.addFiles([oversized]);
    expect(oversized.arrayBuffer).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('File too large', expect.stringContaining('large.pdf'));
  });

  it('bounds the entire retained batch across successive selections', async () => {
    const fixture = TestBed.createComponent(PdfSourceComponent);
    fixture.componentRef.setInput('multiple', true);
    const files = [file('a.pdf', MAX_FILE_SIZE), file('b.pdf', MAX_FILE_SIZE), file('c.pdf', 1)];
    await fixture.componentInstance.addFiles(files.slice(0, 2));
    await fixture.componentInstance.addFiles(files.slice(2));
    expect(files[0].arrayBuffer).toHaveBeenCalledOnce();
    expect(files[1].arrayBuffer).toHaveBeenCalledOnce();
    expect(files[2].arrayBuffer).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Source limit reached', expect.any(String));
  });

  it('does not read discarded files for a single-source tool', async () => {
    const component = TestBed.createComponent(PdfSourceComponent).componentInstance;
    const files = [file('discarded.pdf', 10), file('selected.pdf', 10)];
    await component.addFiles(files);
    expect(files[0].arrayBuffer).not.toHaveBeenCalled();
    expect(files[1].arrayBuffer).toHaveBeenCalledOnce();
  });

  it('applies the same limit before reading a library source', async () => {
    picker.pick.mockResolvedValue([{ id: 'large', name: 'large.pdf', kind: 'pdf', size: MAX_FILE_SIZE + 1 }]);
    const component = TestBed.createComponent(PdfSourceComponent).componentInstance;
    await component.addFromLibrary();
    expect(library.getArrayBuffer).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('File too large', expect.stringContaining('large.pdf'));
  });

  it('includes concurrent selections in the aggregate limit', async () => {
    const fixture = TestBed.createComponent(PdfSourceComponent);
    fixture.componentRef.setInput('multiple', true);
    const files = [file('a.pdf', MAX_FILE_SIZE), file('b.pdf', MAX_FILE_SIZE), file('c.pdf', 1)];
    await Promise.all([
      fixture.componentInstance.addFiles(files.slice(0, 2)),
      fixture.componentInstance.addFiles(files.slice(2)),
    ]);
    expect(files[2].arrayBuffer).not.toHaveBeenCalled();
  });

  it('checks the actual library blob size before reading even if metadata is stale', async () => {
    const arrayBuffer = vi.fn();
    picker.pick.mockResolvedValue([{ id: 'large', name: 'large.pdf', kind: 'pdf', size: 1 }]);
    library.getBlob.mockResolvedValue({ size: MAX_FILE_SIZE + 1, arrayBuffer });
    await TestBed.createComponent(PdfSourceComponent).componentInstance.addFromLibrary();
    expect(arrayBuffer).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('File too large', expect.stringContaining('large.pdf'));
  });
});
