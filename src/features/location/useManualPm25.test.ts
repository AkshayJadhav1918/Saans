import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useManualPm25 } from './useManualPm25';

describe('useManualPm25', () => {
  it('rejects invalid input, exposing the error without updating air data', () => {
    const setAirData = vi.fn();
    const { result } = renderHook(() => useManualPm25(setAirData));

    act(() => result.current.setManualInput('not-a-number'));
    let accepted = true;
    act(() => {
      accepted = result.current.submitManualPm25();
    });

    expect(accepted).toBe(false);
    expect(result.current.manualError).not.toBeNull();
    expect(setAirData).not.toHaveBeenCalled();
  });

  it('applies a valid value and clears any previous error', () => {
    const setAirData = vi.fn();
    const { result } = renderHook(() => useManualPm25(setAirData));

    act(() => result.current.setManualInput('abc'));
    act(() => {
      result.current.submitManualPm25();
    });
    expect(result.current.manualError).not.toBeNull();

    act(() => result.current.setManualInput('180'));
    let accepted = false;
    act(() => {
      accepted = result.current.submitManualPm25();
    });

    expect(accepted).toBe(true);
    expect(result.current.manualError).toBeNull();
    expect(setAirData).toHaveBeenCalledTimes(1);
    expect(setAirData.mock.calls[0]?.[0]).toMatchObject({ currentPm25: 180 });
  });

  it('toggles the manual section open state', () => {
    const { result } = renderHook(() => useManualPm25(vi.fn()));
    expect(result.current.isManualOpen).toBe(false);
    act(() => result.current.setIsManualOpen(true));
    expect(result.current.isManualOpen).toBe(true);
  });
});
