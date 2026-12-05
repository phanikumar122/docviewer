import { inject } from '@angular/core';
import { Router, type CanActivateFn, type CanDeactivateFn } from '@angular/router';
import { uid } from '../../shared/util/format';
import type { EditorComponent } from './editor.component';

/** Each new document has a stable URL so reload/back recovers that draft. */
export const identifyNewDraft: CanActivateFn = (route) => {
  if (route.queryParamMap.get('draft')) return true;
  return inject(Router).createUrlTree(['/editor'], {
    queryParams: { ...route.queryParams, draft: uid('doc') },
  });
};

export const saveBeforeLeavingEditor: CanDeactivateFn<EditorComponent> = (editor) => editor.flushPendingSave();
