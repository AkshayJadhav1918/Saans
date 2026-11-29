import { useEffect, useRef, useState } from 'react';
import { DEFAULT_COMMUTE_MODE } from '../../config/schedule-constants';
import type { Result } from '../../domain/result';
import { createCounterIdGen, type IdGen } from '../../domain/ports';
import type { CommuteMode, HouseholdMember, HouseholdProfile } from '../../domain/types';
import { translate } from '../../i18n';
import { useAppStore } from '../../state/store';
import {
  assessHouseholdSensitivity,
  buildCandidateProfile,
  canAddMember,
} from './household.viewmodel';
import { createMemberActions, performProfileSave, type MemberActions } from './household.members';

export interface UseHouseholdOptions {
  readonly idGen?: IdGen | undefined;
}

export interface UseHouseholdReturn extends MemberActions {
  readonly name: string;
  readonly setName: (name: string) => void;
  readonly members: readonly HouseholdMember[];
  readonly commuteMode: CommuteMode;
  readonly setCommuteMode: (mode: CommuteMode) => void;
  readonly hasAirPurifier: boolean;
  readonly setHasAirPurifier: (has: boolean) => void;
  readonly notice: string | null;
  readonly error: string | null;
  readonly canAdd: boolean;
  readonly hasVulnerable: boolean;
  readonly save: () => Result<HouseholdProfile, string>;
  readonly reset: () => void;
}

function useDraftProfile(storeProfile: HouseholdProfile) {
  const [name, setName] = useState<string>(storeProfile.name);
  const [members, setMembers] = useState<readonly HouseholdMember[]>(storeProfile.members);
  const [commuteMode, setCommuteMode] = useState<CommuteMode>(
    storeProfile.commuteMode ?? DEFAULT_COMMUTE_MODE,
  );
  const [hasAirPurifier, setHasAirPurifier] = useState<boolean>(
    Boolean(storeProfile.hasAirPurifier),
  );

  const sync = () => {
    setName(storeProfile.name);
    setMembers(storeProfile.members);
    setCommuteMode(storeProfile.commuteMode ?? DEFAULT_COMMUTE_MODE);
    setHasAirPurifier(Boolean(storeProfile.hasAirPurifier));
  };

  useEffect(sync, [storeProfile]);

  return {
    name,
    setName,
    members,
    setMembers,
    commuteMode,
    setCommuteMode,
    hasAirPurifier,
    setHasAirPurifier,
    sync,
  };
}

/** React view-model hook managing household profile editing, members, commute mode, and purifier state. */
export function useHousehold(options?: UseHouseholdOptions): UseHouseholdReturn {
  const storeProfile = useAppStore((state) => state.profile);
  const setStoreProfile = useAppStore((state) => state.setProfile);
  const language = useAppStore((state) => state.language);
  const draft = useDraftProfile(storeProfile);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const genRef = useRef<IdGen | null>(null);
  if (!genRef.current) genRef.current = options?.idGen ?? createCounterIdGen('m');
  const generator = options?.idGen ?? genRef.current;

  const save = (): Result<HouseholdProfile, string> => {
    const candidate = buildCandidateProfile({
      id: storeProfile.id,
      name: draft.name,
      city: storeProfile.city,
      members: draft.members,
      commuteMode: draft.commuteMode,
      hasAirPurifier: draft.hasAirPurifier,
    });
    const res = performProfileSave(candidate, language, setStoreProfile);
    setError(res.ok ? null : res.error);
    setNotice(res.ok ? translate(language, 'household.saved') : null);
    return res;
  };

  return {
    name: draft.name,
    setName: draft.setName,
    members: draft.members,
    commuteMode: draft.commuteMode,
    setCommuteMode: draft.setCommuteMode,
    hasAirPurifier: draft.hasAirPurifier,
    setHasAirPurifier: draft.setHasAirPurifier,
    notice,
    error,
    canAdd: canAddMember(draft.members.length),
    hasVulnerable: assessHouseholdSensitivity(draft.members).hasVulnerable,
    ...createMemberActions(draft.members, generator, draft.setMembers),
    save,
    reset: () => {
      draft.sync();
      setError(null);
      setNotice(null);
    },
  };
}
