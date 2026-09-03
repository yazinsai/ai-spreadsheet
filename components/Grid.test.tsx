// @vitest-environment jsdom

import 'fake-indexeddb/auto';
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sheet } from '@/lib/types';
import { useStore } from '@/lib/store';
import Grid from './Grid';

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal('ResizeObserver', ResizeObserverMock);
vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
  callback(0);
  return 0;
});
vi.stubGlobal('cancelAnimationFrame', () => {});
HTMLElement.prototype.scrollIntoView = vi.fn();

const sheet: Sheet = {
  id: 'sheet-1',
  name: 'Outreach',
  columns: [
    { id: 'status', name: 'Status', kind: 'text' },
    { id: 'website', name: 'Website', kind: 'text' },
    { id: 'outreach', name: 'Outreach', kind: 'ai', formula: '=AI("Hi")' },
  ],
  rows: [
    {
      id: 'row-1',
      values: {
        status: 'Not contacted',
        website: 'https://example.com/profile',
        outreach: 'Generated message',
      },
    },
  ],
  createdAt: 1,
  updatedAt: 1,
  version: 1,
};

function getCell(value: string) {
  const content = screen.getByText(value);
  const cell = content.closest('[role="gridcell"]');

  if (!(cell instanceof HTMLElement)) {
    throw new Error(`Could not find grid cell for "${value}"`);
  }

  return cell;
}

describe('Grid cell interactions', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(500);
    useStore.setState({
      currentSheet: structuredClone(sheet),
      selectedCell: null,
      isComputing: false,
      computeProgress: {},
      abortController: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('copies the selected cell value as plain text', () => {
    render(<Grid />);
    const cell = getCell('Not contacted');
    const setData = vi.fn();

    fireEvent.mouseDown(cell);
    fireEvent.copy(screen.getByRole('grid'), {
      clipboardData: { setData },
    });

    expect(setData).toHaveBeenCalledWith('text/plain', 'Not contacted');
  });

  it('renders a complete HTTP URL as a safe new-tab link', () => {
    render(<Grid />);

    const link = screen.getByRole('link', {
      name: 'https://example.com/profile',
    });

    expect(link.getAttribute('href')).toBe('https://example.com/profile');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('edits and commits a non-AI cell with Enter', async () => {
    render(<Grid />);

    fireEvent.doubleClick(getCell('Not contacted'));
    const editor = screen.getByRole('textbox');
    fireEvent.change(editor, { target: { value: 'Contacted' } });
    fireEvent.keyDown(editor, { key: 'Enter' });

    await waitFor(() => {
      expect(
        useStore
          .getState()
          .currentSheet?.rows[0].values.status,
      ).toBe('Contacted');
    });
  });

  it('commits a non-AI cell when the editor loses focus', async () => {
    render(<Grid />);

    fireEvent.doubleClick(getCell('Not contacted'));
    const editor = screen.getByRole('textbox');
    fireEvent.change(editor, { target: { value: 'Contacted' } });
    fireEvent.blur(editor);

    await waitFor(() => {
      expect(
        useStore
          .getState()
          .currentSheet?.rows[0].values.status,
      ).toBe('Contacted');
    });
  });

  it('cancels a non-AI cell edit with Escape', () => {
    render(<Grid />);

    fireEvent.doubleClick(getCell('Not contacted'));
    const editor = screen.getByRole('textbox');
    fireEvent.change(editor, { target: { value: 'Contacted' } });
    fireEvent.keyDown(editor, { key: 'Escape' });

    expect(
      useStore
        .getState()
        .currentSheet?.rows[0].values.status,
    ).toBe('Not contacted');
  });

  it('keeps AI result cells read-only', () => {
    render(<Grid />);

    fireEvent.doubleClick(getCell('Generated message'));

    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
