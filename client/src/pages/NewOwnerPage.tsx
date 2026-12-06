import {Button, PasswordInput, TextInput} from '@mantine/core';
import {useForm} from '@mantine/form';
import {useState} from 'react';
import {ApiError, apiPost} from '../api';
import {useAuth} from '../auth/useAuth';
import {Callout} from '../components/ui/Callout';
import {Crumbs} from '../components/ui/Crumbs';
import classes from '../components/ui/FormFields.module.css';
import {Notice} from '../components/ui/Notice';
import {PageTitle} from '../components/ui/PageTitle';
import {Panel} from '../components/ui/Panel';
import type {User} from '../types';

const MIN_PASSWORD = 8;

interface OwnerValues {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

const required = (label: string) => (value: string) =>
  value.trim() === '' ? `${label} is required` : null;

/**
 * An inspector creates a store owner account with a temporary password
 * (story 22). The rules match the server's, so most mistakes are marked
 * before anything is sent; the server checks everything again.
 */
export function NewOwnerPage() {
  const {user} = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [createdOwner, setCreatedOwner] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useForm<OwnerValues>({
    initialValues: {firstName: '', lastName: '', email: '', password: ''},
    validate: {
      firstName: required('First name'),
      lastName: required('Last name'),
      email: (value) => {
        if (value.trim() === '') return 'Email is required';
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
          ? null
          : 'Enter a valid email';
      },
      password: (value) =>
        value.length < MIN_PASSWORD
          ? `Password must be at least ${MIN_PASSWORD} characters`
          : null,
    },
    onValuesChange: () => setError(null),
  });

  // The server refuses store owners too (AC 22.5); this just says so.
  if (user?.role !== 'inspector') {
    return <Notice tone="bad" title="Access denied" />;
  }

  async function handleSubmit(values: OwnerValues) {
    setBusy(true);
    setError(null);
    setCreatedOwner(null);
    try {
      const owner = await apiPost<User>('/api/users/store-owners', {
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      setCreatedOwner(owner);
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
    <div data-width="form">
      <Crumbs
        items={[{label: 'Stores', to: '/stores'}, {label: 'Add owner'}]}
      />
      <PageTitle title="Add owner" />
      {createdOwner && (
        <Notice
          tone="ok"
          title={`Account created for ${createdOwner.firstName} ${createdOwner.lastName}`}
        >
          They can log in with {createdOwner.email} and the temporary password.
        </Notice>
      )}
      <form onSubmit={form.onSubmit(handleSubmit)} noValidate>
        <Panel title="Name">
          <div className={classes.fields} data-two>
            <TextInput
              label="First name"
              withAsterisk
              autoComplete="off"
              {...form.getInputProps('firstName')}
            />
            <TextInput
              label="Last name"
              withAsterisk
              autoComplete="off"
              {...form.getInputProps('lastName')}
            />
          </div>
        </Panel>
        <Panel
          title="Sign-in"
          sub="The owner logs in with these, then sees their stores' inspections and findings."
        >
          <div className={classes.fields}>
            <TextInput
              label="Email"
              type="email"
              withAsterisk
              autoComplete="off"
              {...form.getInputProps('email')}
            />
            <PasswordInput
              label="Temporary password"
              description={`At least ${MIN_PASSWORD} characters. Give it to the owner privately.`}
              withAsterisk
              autoComplete="new-password"
              {...form.getInputProps('password')}
            />
          </div>
        </Panel>
        {error && (
          <div className={classes.error}>
            <Callout tone="bad">{error}</Callout>
          </div>
        )}
        <div className={classes.actions}>
          <Button type="submit" loading={busy}>
            Create account
          </Button>
        </div>
      </form>
    </div>
  );
}
