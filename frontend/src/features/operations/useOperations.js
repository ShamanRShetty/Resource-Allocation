import { enqueue, pending, replay } from '@/offline/scopedQueue';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/services/api';
export function useRecords(entity, params, enabled) {
  return useQuery({
    queryKey: ['operations', entity, params],
    enabled,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      if (entity === 'users') {
        const { data } = await api.get('/auth/users?isActive=true', { signal });
        return data.users
          .filter((u) => u.role !== 'donor')
          .map((u) => ({ _id: u.id, name: u.name + ' · ' + u.role }));
      }
      return (await api.get('/operations/' + entity, { params, signal })).data;
    }
  });
}
export function useOperations(admin, selected, kind) {
  const client = useQueryClient();
  const contexts = useRecords('contexts', {}, true);
  const context = contexts.data?.find((c) => c._id === selected);
  const params = context ? { organization: context.organization._id, disaster: context.disaster._id } : {};
  const disasters = useRecords('disasters', {}, admin);
  const organizations = useRecords('organizations', {}, admin);
  const users = useRecords('users', {}, admin && kind === 'memberships');
  const memberships = useRecords('memberships', {}, admin && kind === 'memberships');
  const camps = useRecords('camps', params, !!context && kind === 'camps');
  const managers = useRecords(
    'managers',
    params,
    !!context?.permissions.read.includes('warehouses') && kind === 'warehouses'
  );
  const warehouses = useRecords(
    'warehouses',
    params,
    !!context?.permissions.read.includes('warehouses') && kind === 'warehouses'
  );
  const records = { disasters, organizations, memberships, camps, warehouses }[kind];
  const queued = useQuery({
    queryKey: ['operations', 'queue', selected],
    enabled: !!context,
    networkMode: 'always',
    gcTime: 0,
    queryFn: async () => (await pending(context)).length
  });
  const retry = useMutation({
    mutationFn: () => replay(context),
    onSuccess: () => client.invalidateQueries({ queryKey: ['operations'] })
  });
  const save = useMutation({
    networkMode: 'always',
    mutationFn: ({ id, data }) =>
      !navigator.onLine && context && ['camps', 'warehouses'].includes(kind) && !id
        ? enqueue(context, kind, data)
        : api.request({
            url: '/operations/' + kind + (id ? '/' + id : ''),
            method: !data ? 'delete' : id ? 'patch' : 'post',
            data,
            params
          }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['operations'] })
  });
  return {
    queued,
    retry,
    contexts,
    context,
    records,
    save,
    options: {
      organization: organizations.data,
      disaster: disasters.data,
      user: users.data,
      manager: managers.data
    },
    error: [
      queued,
      retry,
      contexts,
      records,
      managers,
      ...(kind === 'memberships' ? [organizations, disasters, users] : [])
    ].find((q) => q.isError)?.error
  };
}
