import {Anchor, Button, NativeSelect, TextInput} from '@mantine/core';
import {useForm} from '@mantine/form';
import {useState} from 'react';
import {Link} from 'react-router';
import {ApiError, apiPost} from '../api';
import {useAuth} from '../auth/useAuth';
import {Callout} from '../components/ui/Callout';
import {Crumbs} from '../components/ui/Crumbs';
import {Empty} from '../components/ui/Empty';
import classes from '../components/ui/FormFields.module.css';
import {Notice} from '../components/ui/Notice';
import {PageTitle} from '../components/ui/PageTitle';
import {Panel} from '../components/ui/Panel';
import {SkeletonRows} from '../components/ui/SkeletonRows';
import {useApi} from '../lib/useApi';
import type {Store, User} from '../types';

interface StoreValues {
  name: string;
  address: string;
  ownerId: string;
}

const required = (label: string) => (value: string) =>
  value.trim() === '' ? `${label} is required` : null;

function NewStoreForm({owners}: {owners: User[]}) {
  const [error, setError] = useState<string | null>(null);
  const [createdStore, setCreatedStore] = useState<Store | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useForm<StoreValues>({
    initialValues: {name: '', address: '', ownerId: ''},
    validate: {
      name: required('Name'),
      address: required('Address'),
      ownerId: required('Owner'),
    },
    onValuesChange: () => setError(null),
  });

  async function handleSubmit(values: StoreValues) {
    setBusy(true);
    setError(null);
    setCreatedStore(null);
    try {
      const store = await apiPost<Store>('/api/stores', {
        name: values.name.trim(),
        address: values.address.trim(),
        ownerId: values.ownerId,
      });
      setCreatedStore(store);
      form.reset();
    } catch (err) {
      if (err instanceof ApiError && err.fields) {
        form.setErrors(err.fields);
      } else {
        setError(err instanceof ApiError ? err.message : 'Could not save');
      }
    }
    setBusy(false);
  }

  return (
    <>
      {createdStore && (
        <Notice tone="ok" title={`Store added: ${createdStore.name}`}>
          <Anchor component={Link} to={`/stores/${createdStore.id}`} fz="sm">
            Open store
          </Anchor>
        </Notice>
      )}
      <form onSubmit={form.onSubmit(handleSubmit)} noValidate>
        <Panel title="Store">
          <div className={classes.fields}>
            <TextInput
              label="Name"
              withAsterisk
              autoComplete="off"
              disabled={busy}
              {...form.getInputProps('name')}
            />
            <TextInput
              label="Address"
              description="Street, city, state and ZIP"
              withAsterisk
              autoComplete="off"
              disabled={busy}
              {...form.getInputProps('address')}
            />
          </div>
        </Panel>
        <Panel
          title="Owner"
          sub="The owner sees this store's inspections and fixes its findings."
        >
          <div className={classes.fields}>
            <NativeSelect
              label="Owner"
              size="md"
              withAsterisk
              disabled={busy}
              data={[
                {value: '', label: 'Choose an owner'},
                ...owners.map((owner) => ({
                  value: owner.id,
                  label: `${owner.firstName} ${owner.lastName} (${owner.email})`,
                })),
              ]}
              {...form.getInputProps('ownerId')}
            />
            <Anchor component={Link} to="/owners/new" className={classes.link}>
              Owner not listed? Add an owner
            </Anchor>
          </div>
        </Panel>
        {error && (
          <div className={classes.error}>
            <Callout tone="bad">{error}</Callout>
          </div>
        )}
        <div className={classes.actions}>
          <Button type="submit" loading={busy}>
            Add store
          </Button>
        </div>
      </form>
    </>
  );
}

function OwnerChoice() {
  const owners = useApi<User[]>('/api/users/store-owners');

  if (owners.status === 'loading') {
    return (
      <Panel>
        <SkeletonRows rows={3} />
      </Panel>
    );
  }
  if (owners.status === 'error') {
    return <Notice tone="bad" title={owners.error.message} />;
  }
  if (owners.data.length === 0) {
    return (
      <Empty
        title="No store owner accounts yet"
        action={
          <Button component={Link} to="/owners/new" variant="default">
            Add an owner
          </Button>
        }
      >
        A store needs its owner's account first. Add the owner, then come back
        to add the store.
      </Empty>
    );
  }
  return <NewStoreForm owners={owners.data} />;
}

/**
 * An inspector adds a store and chooses its owner (story 23). The rules
 * match the server's, so an empty field is marked before anything is sent;
 * the server checks everything again.
 */
export function NewStorePage() {
  const {user} = useAuth();

  // The server refuses store owners too (AC 23.6); this just says so.
  if (user?.role !== 'inspector') {
    return <Notice tone="bad" title="Access denied" />;
  }

  return (
    <div data-width="form">
      <Crumbs
        items={[{label: 'Stores', to: '/stores'}, {label: 'Add store'}]}
      />
      <PageTitle title="Add store" />
      <OwnerChoice />
    </div>
  );
}
