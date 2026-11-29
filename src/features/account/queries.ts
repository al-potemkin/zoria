import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  fetchProfile,
  updateAddress,
  updateProfile,
  type AddressRequest,
} from '@/features/account/api'
import {
  toCabinetView,
  toProfileRequest,
  type AddressView,
  type CabinetView,
  type ProfileView,
} from '@/features/account/mappers'

/**
 * Server state of the cabinet (AGENTS.md §5: TanStack Query owns it, nothing is copied into a
 * store). One key, because one endpoint answers both cards: `GET /api/users/me` carries the
 * address inside the profile, so fetching them separately would ask twice.
 */
export const accountKeys = {
  all: ['account'] as const,
  profile: () => [...accountKeys.all, 'profile'] as const,
}

/**
 * The profile is the customer's own data and changes only through this screen, so the global
 * 30 s `staleTime` is fine — no focus refetch behind a half-typed form. Checkout prefills from
 * the same entry, which is why the options are exported rather than hidden in the hook.
 */
export function cabinetOptions() {
  return queryOptions({
    queryKey: accountKeys.profile(),
    queryFn: ({ signal }) => fetchProfile(signal).then(toCabinetView),
  })
}

export function useCabinet() {
  return useQuery(cabinetOptions())
}

/**
 * `PUT /api/users/me` with the complete object: the fresh profile merged with what the customer
 * just typed, address included, so a name change cannot drop the address (AGENTS.md §7). The
 * response is the new state of the profile, so it replaces the cache.
 */
export function useSaveProfile() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: { profile: ProfileView; address: AddressView }): Promise<CabinetView> =>
      updateProfile(toProfileRequest(input.profile, input.address)).then(toCabinetView),
    onSuccess: (cabinet) => {
      queryClient.setQueryData(accountKeys.profile(), cabinet)
    },
  })
}

/**
 * `PUT /api/users/me/address`. Deliberately **not** optimistic and deliberately followed by a
 * re-read: clearing sends an empty request whose meaning only the backend knows (question Q21),
 * so the cabinet shows what the server says the address is, never what we hoped it would be.
 */
export function useSaveAddress() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (address: AddressRequest): Promise<void> => updateAddress(address),
    onSuccess: () => {
      void queryClient.refetchQueries({ queryKey: accountKeys.profile() })
    },
  })
}
