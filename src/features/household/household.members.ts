import type { Dispatch, SetStateAction } from 'react';
import { validateHouseholdProfile } from '../../domain/household';
import { err, ok, type Result } from '../../domain/result';
import type { IdGen } from '../../domain/ports';
import type { HouseholdMember, HouseholdProfile, MemberRole } from '../../domain/types';
import type { Language } from '../../i18n';
import { canAddMember, createDefaultMember, mapValidationError } from './household.viewmodel';

export interface MemberActions {
  readonly addMember: (role?: MemberRole) => void;
  readonly removeMember: (memberId: string) => void;
  readonly updateMemberRole: (memberId: string, role: MemberRole) => void;
  readonly toggleRespiratoryCondition: (memberId: string) => void;
}

/** Adds a new member to an existing member list if capacity allows. */
export function addMemberToList(
  members: readonly HouseholdMember[],
  id: string,
  role: MemberRole,
): readonly HouseholdMember[] {
  if (!canAddMember(members.length)) return members;
  return [...members, createDefaultMember(id, role)];
}

/** Removes a member by identifier from the member list. */
export function removeMemberFromList(
  members: readonly HouseholdMember[],
  memberId: string,
): readonly HouseholdMember[] {
  return members.filter((m) => m.id !== memberId);
}

/** Updates demographic role for a targeted member in the list. */
export function updateMemberRoleInList(
  members: readonly HouseholdMember[],
  memberId: string,
  role: MemberRole,
): readonly HouseholdMember[] {
  return members.map((m) => (m.id === memberId ? { ...m, role } : m));
}

/** Toggles respiratory sensitivity status for a targeted member in the list. */
export function toggleRespiratoryInList(
  members: readonly HouseholdMember[],
  memberId: string,
): readonly HouseholdMember[] {
  return members.map((m) =>
    m.id === memberId ? { ...m, hasRespiratoryCondition: !m.hasRespiratoryCondition } : m,
  );
}

/** Validates and commits an updated household profile to the global store. */
export function performProfileSave(
  profile: HouseholdProfile,
  language: Language,
  setStoreProfile: (p: HouseholdProfile) => void,
): Result<HouseholdProfile, string> {
  const valResult = validateHouseholdProfile(profile);
  if (!valResult.ok) return err(mapValidationError(valResult.error, language));
  setStoreProfile(profile);
  return ok(profile);
}

/** Creates member manipulation callbacks bound to React state setters. */
export function createMemberActions(
  members: readonly HouseholdMember[],
  generator: IdGen,
  setMembers: Dispatch<SetStateAction<readonly HouseholdMember[]>>,
): MemberActions {
  return {
    addMember: (role = 'adult') => {
      if (canAddMember(members.length))
        setMembers((p) => addMemberToList(p, generator.nextId(), role));
    },
    removeMember: (id: string) => setMembers((prev) => removeMemberFromList(prev, id)),
    updateMemberRole: (id: string, role: MemberRole) =>
      setMembers((p) => updateMemberRoleInList(p, id, role)),
    toggleRespiratoryCondition: (id: string) => setMembers((p) => toggleRespiratoryInList(p, id)),
  };
}
