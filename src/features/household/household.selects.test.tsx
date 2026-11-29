import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CommuteMode, HouseholdMember } from '../../domain/types';
import { getCommuteLabelKey } from './household.viewmodel';
import { CommutePurifierCard, MemberItem } from './MemberItem';

const member: HouseholdMember = { id: 'm1', role: 'adult', hasRespiratoryCondition: false };

describe('MemberItem role select', () => {
  it('forwards a valid role selection', () => {
    const onRoleChange = vi.fn();
    render(
      <MemberItem
        member={member}
        index={0}
        language="en"
        onRoleChange={onRoleChange}
        onConditionToggle={vi.fn()}
        onRemove={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'elder' } });
    expect(onRoleChange).toHaveBeenCalledWith('m1', 'elder');
  });

  it('ignores a value that is not a known role', () => {
    const onRoleChange = vi.fn();
    render(
      <MemberItem
        member={member}
        index={0}
        language="en"
        onRoleChange={onRoleChange}
        onConditionToggle={vi.fn()}
        onRemove={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'robot' } });
    expect(onRoleChange).not.toHaveBeenCalled();
  });
});

describe('CommutePurifierCard commute select', () => {
  const modes: readonly CommuteMode[] = [
    'commute_two_wheeler',
    'commute_walk',
    'commute_public',
    'commute_car',
  ];

  it.each(modes)('forwards the %s selection and resolves its label key', (mode) => {
    const onCommuteChange = vi.fn();
    render(
      <CommutePurifierCard
        commuteMode="commute_two_wheeler"
        hasAirPurifier={false}
        language="en"
        onCommuteChange={onCommuteChange}
        onPurifierToggle={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByRole('combobox'), { target: { value: mode } });
    if (mode !== 'commute_two_wheeler') {
      expect(onCommuteChange).toHaveBeenCalledWith(mode);
    }
    expect(getCommuteLabelKey(mode)).toMatch(/^household\.commute\./);
  });

  it('ignores an unknown commute value', () => {
    const onCommuteChange = vi.fn();
    render(
      <CommutePurifierCard
        commuteMode="commute_walk"
        hasAirPurifier
        language="en"
        onCommuteChange={onCommuteChange}
        onPurifierToggle={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'jetpack' } });
    expect(onCommuteChange).not.toHaveBeenCalled();
  });
});
